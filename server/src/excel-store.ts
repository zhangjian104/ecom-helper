import { existsSync } from 'node:fs';
import { mkdir, rename, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';

import type {
  ExcelStats,
  Order1688ExcelRow,
  StoredExcelRow,
  UpsertExcelResult,
} from './types.ts';

const DETAIL_SHEET_NAME = '1688订单明细';
const SUMMARY_SHEET_NAME = '同步汇总';

interface ColumnSpec {
  key: keyof StoredExcelRow;
  header: string;
  width: number;
  numFmt?: string;
  isNumber?: boolean;
}

// Excel 列定义：所有长数字 ID、时间、货号强制按文本 '@' 写入，防止科学计数法与精度丢失
const COLUMNS: ColumnSpec[] = [
  { key: 'rowKey', header: '主键(订单_子单)', width: 30, numFmt: '@' },
  { key: 'orderId', header: '1688订单号', width: 23, numFmt: '@' },
  { key: 'entryId', header: '子订单号', width: 23, numFmt: '@' },
  { key: 'statusLabel', header: '订单状态', width: 12, numFmt: '@' },
  { key: 'status', header: '状态码', width: 18, numFmt: '@' },
  { key: 'entryStatusLabel', header: '子单状态', width: 12, numFmt: '@' },
  { key: 'gmtCreate', header: '下单时间', width: 21, numFmt: '@' },
  { key: 'gmtPayment', header: '付款时间', width: 21, numFmt: '@' },
  { key: 'sellerCompany', header: '供应商名称', width: 28, numFmt: '@' },
  { key: 'sellerLoginId', header: '供应商账号', width: 22, numFmt: '@' },
  { key: 'buyerLoginId', header: '采购账号', width: 16, numFmt: '@' },
  { key: 'sourceId', header: '商品ID(offerId)', width: 18, numFmt: '@' },
  { key: 'skuId', header: 'SKU ID', width: 18, numFmt: '@' },
  { key: 'specId', header: '规格ID(specId)', width: 35, numFmt: '@' },
  { key: 'productName', header: '商品标题', width: 42, numFmt: '@' },
  { key: 'productNumber', header: '商家货号', width: 18, numFmt: '@' },
  { key: 'specText', header: '规格属性', width: 28, numFmt: '@' },
  { key: 'quantity', header: '采购数量', width: 11, numFmt: '0', isNumber: true },
  {
    key: 'unitPriceYuan',
    header: '实付单价(元)',
    width: 14,
    numFmt: '0.00',
    isNumber: true,
  },
  {
    key: 'entryAmountYuan',
    header: '子单金额(元)',
    width: 14,
    numFmt: '0.00',
    isNumber: true,
  },
  {
    key: 'orderSumPaymentYuan',
    header: '订单实付总额(元)',
    width: 17,
    numFmt: '0.00',
    isNumber: true,
  },
  {
    key: 'orderCarriageYuan',
    header: '订单运费(元)',
    width: 14,
    numFmt: '0.00',
    isNumber: true,
  },
  { key: 'mainImageUrl', header: '商品主图URL', width: 42, numFmt: '@' },
  { key: 'orderDetailUrl', header: '订单详情链接', width: 42, numFmt: '@' },
  { key: 'firstSyncedAt', header: '首次抓取时间', width: 21, numFmt: '@' },
  { key: 'lastSyncedAt', header: '最后更新时间', width: 21, numFmt: '@' },
];

// 串行写锁队列：防止并发同步写入导致同一 Excel 文件互相覆盖
let writeQueue: Promise<unknown> = Promise.resolve();

function withWriteLock<T>(task: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(task, task);
  writeQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function formatLocalDateTime(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (value instanceof Date) return formatLocalDateTime(value);
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text;
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text).join('');
    }
    if ('result' in value && value.result !== undefined) {
      return String(value.result);
    }
  }
  return String(value);
}

function cellToNumber(value: ExcelJS.CellValue): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Number(cellToString(value));
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * 读取现有 Excel 工作簿中的所有订单明细行（按 rowKey 索引）
 */
async function readExistingRows(
  excelPath: string,
): Promise<Map<string, StoredExcelRow>> {
  const rowMap = new Map<string, StoredExcelRow>();
  if (!existsSync(excelPath)) {
    return rowMap;
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(excelPath);
  const sheet =
    workbook.getWorksheet(DETAIL_SHEET_NAME) ?? workbook.worksheets[0];
  if (!sheet) {
    return rowMap;
  }

  // 通过首行表头建立 列名 -> 列号 映射，兼容未来列顺序调整
  const headerRow = sheet.getRow(1);
  const headerToColIndex = new Map<string, number>();
  headerRow.eachCell((cell, colNumber) => {
    const title = cellToString(cell.value).trim();
    if (title) {
      headerToColIndex.set(title, colNumber);
    }
  });

  for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber++) {
    const row = sheet.getRow(rowNumber);
    const record = {} as Record<keyof StoredExcelRow, string | number>;

    for (const col of COLUMNS) {
      const colIndex = headerToColIndex.get(col.header);
      const rawValue = colIndex ? row.getCell(colIndex).value : undefined;
      record[col.key] = col.isNumber
        ? cellToNumber(rawValue)
        : cellToString(rawValue);
    }

    const typed = record as unknown as StoredExcelRow;
    const key =
      typed.rowKey ||
      (typed.orderId && typed.entryId ? `${typed.orderId}_${typed.entryId}` : '');
    if (key) {
      typed.rowKey = key;
      rowMap.set(key, typed);
    }
  }

  return rowMap;
}

function normalizeIncomingRow(
  raw: Order1688ExcelRow,
  firstSyncedAt: string,
  lastSyncedAt: string,
): StoredExcelRow {
  const orderId = String(raw.orderId ?? '');
  const entryId = String(raw.entryId ?? '');
  const rowKey = raw.rowKey ? String(raw.rowKey) : `${orderId}_${entryId}`;

  return {
    rowKey,
    orderId,
    entryId,
    sourceId: String(raw.sourceId ?? ''),
    skuId: String(raw.skuId ?? ''),
    specId: String(raw.specId ?? ''),
    status: String(raw.status ?? ''),
    statusLabel: String(raw.statusLabel ?? ''),
    entryStatus: String(raw.entryStatus ?? ''),
    entryStatusLabel: String(raw.entryStatusLabel ?? ''),
    gmtCreate: String(raw.gmtCreate ?? ''),
    gmtPayment: String(raw.gmtPayment ?? ''),
    sellerCompany: String(raw.sellerCompany ?? ''),
    sellerLoginId: String(raw.sellerLoginId ?? ''),
    buyerLoginId: String(raw.buyerLoginId ?? ''),
    productName: String(raw.productName ?? ''),
    productNumber: String(raw.productNumber ?? ''),
    specText: String(raw.specText ?? ''),
    quantity: Number.isFinite(Number(raw.quantity)) ? Number(raw.quantity) : 0,
    unitPriceYuan: Number.isFinite(Number(raw.unitPriceYuan))
      ? Number(raw.unitPriceYuan)
      : 0,
    entryAmountYuan: Number.isFinite(Number(raw.entryAmountYuan))
      ? Number(raw.entryAmountYuan)
      : 0,
    orderSumPaymentYuan: Number.isFinite(Number(raw.orderSumPaymentYuan))
      ? Number(raw.orderSumPaymentYuan)
      : 0,
    orderCarriageYuan: Number.isFinite(Number(raw.orderCarriageYuan))
      ? Number(raw.orderCarriageYuan)
      : 0,
    mainImageUrl: String(raw.mainImageUrl ?? ''),
    orderDetailUrl: String(raw.orderDetailUrl ?? ''),
    firstSyncedAt,
    lastSyncedAt,
  };
}

function countStatusAndOrders(rows: StoredExcelRow[]): {
  uniqueOrders: number;
  statusCounts: Record<string, number>;
} {
  const orderStatusMap = new Map<string, string>();
  for (const row of rows) {
    if (row.orderId) {
      orderStatusMap.set(row.orderId, row.statusLabel || row.status || '未知');
    }
  }

  const statusCounts: Record<string, number> = {};
  for (const statusLabel of orderStatusMap.values()) {
    statusCounts[statusLabel] = (statusCounts[statusLabel] ?? 0) + 1;
  }

  return {
    uniqueOrders: orderStatusMap.size,
    statusCounts,
  };
}

async function writeWorkbookAtomically(
  excelPath: string,
  rows: StoredExcelRow[],
  syncedAt: string,
): Promise<{ uniqueOrders: number }> {
  await mkdir(path.dirname(excelPath), { recursive: true });

  // 按下单时间倒序排列，最新订单置于工作表顶部
  const sortedRows = [...rows].sort((a, b) => {
    const timeCmp = b.gmtCreate.localeCompare(a.gmtCreate);
    if (timeCmp !== 0) return timeCmp;
    return b.orderId.localeCompare(a.orderId);
  });

  const workbook = new ExcelJS.Workbook();
  workbook.creator = '熊大电商助手 (XiongEcomHelper)';
  workbook.created = new Date();
  workbook.modified = new Date();

  const detailSheet = workbook.addWorksheet(DETAIL_SHEET_NAME, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  detailSheet.columns = COLUMNS.map((col) => ({
    header: col.header,
    key: col.key,
    width: col.width,
    style: col.numFmt ? { numFmt: col.numFmt } : undefined,
  }));

  // 样式化表头
  const headerRow = detailSheet.getRow(1);
  headerRow.height = 24;
  headerRow.font = { bold: true, color: { argb: 'FF1F2937' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFEF3C7' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };

  for (const row of sortedRows) {
    const added = detailSheet.addRow(row);
    added.alignment = { vertical: 'middle' };

    // 显式逐格设定文本/数字格式，确保 19 位订单号不被 Excel 转为科学计数法
    COLUMNS.forEach((col, idx) => {
      const cell = added.getCell(idx + 1);
      if (col.numFmt) {
        cell.numFmt = col.numFmt;
      }
      if (!col.isNumber) {
        cell.value = String(row[col.key] ?? '');
      }
    });
  }

  detailSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, sortedRows.length + 1), column: COLUMNS.length },
  };

  // 同步汇总 Sheet
  const { uniqueOrders, statusCounts } = countStatusAndOrders(sortedRows);
  const summarySheet = workbook.addWorksheet(SUMMARY_SHEET_NAME);
  summarySheet.columns = [
    { header: '统计项', key: 'metric', width: 26 },
    { header: '数值', key: 'value', width: 32 },
  ];
  const summaryHeader = summarySheet.getRow(1);
  summaryHeader.font = { bold: true };
  summaryHeader.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFEF3C7' },
  };

  summarySheet.addRow({ metric: '最后同步时间', value: syncedAt });
  summarySheet.addRow({ metric: 'SKU 明细总行数', value: sortedRows.length });
  summarySheet.addRow({ metric: '唯一订单总数', value: uniqueOrders });
  for (const [statusLabel, count] of Object.entries(statusCounts)) {
    summarySheet.addRow({
      metric: `订单状态 · ${statusLabel}`,
      value: count,
    });
  }

  const dir = path.dirname(excelPath);
  const base = path.basename(excelPath, '.xlsx');
  const tmpPath = path.join(dir, `.${base}.${process.pid}.${Date.now()}.tmp.xlsx`);

  try {
    await workbook.xlsx.writeFile(tmpPath);
    await rename(tmpPath, excelPath);
  } catch (err) {
    await unlink(tmpPath).catch(() => undefined);
    throw err;
  }

  return { uniqueOrders };
}

/**
 * 增量 Upsert 写入本地 Excel 文件（并发串行安全 + 原子替换）
 */
export function upsertOrdersToExcel(
  excelPath: string,
  incomingRows: Order1688ExcelRow[],
  syncedAtInput?: string,
): Promise<UpsertExcelResult> {
  return withWriteLock(async () => {
    const syncedAt = syncedAtInput
      ? formatLocalDateTime(new Date(syncedAtInput))
      : formatLocalDateTime();
    const existingMap = await readExistingRows(excelPath);

    let insertedCount = 0;
    let updatedCount = 0;

    for (const raw of incomingRows) {
      const key = raw.rowKey || `${raw.orderId}_${raw.entryId}`;
      if (!key || key === '_') continue;

      const prev = existingMap.get(key);
      if (prev) {
        existingMap.set(
          key,
          normalizeIncomingRow(raw, prev.firstSyncedAt || syncedAt, syncedAt),
        );
        updatedCount++;
      } else {
        existingMap.set(key, normalizeIncomingRow(raw, syncedAt, syncedAt));
        insertedCount++;
      }
    }

    const allRows = Array.from(existingMap.values());
    const { uniqueOrders } = await writeWorkbookAtomically(
      excelPath,
      allRows,
      syncedAt,
    );

    return {
      excelPath,
      receivedCount: incomingRows.length,
      insertedCount,
      updatedCount,
      totalRows: allRows.length,
      uniqueOrders,
      syncedAt,
    };
  });
}

/**
 * 查询当前 Excel 文件统计概览
 */
export async function getExcelStats(excelPath: string): Promise<ExcelStats> {
  if (!existsSync(excelPath)) {
    return {
      excelPath,
      exists: false,
      totalRows: 0,
      uniqueOrders: 0,
      statusCounts: {},
    };
  }

  const rowMap = await readExistingRows(excelPath);
  const rows = Array.from(rowMap.values());
  const { uniqueOrders, statusCounts } = countStatusAndOrders(rows);
  const fileStat = await stat(excelPath);

  return {
    excelPath,
    exists: true,
    totalRows: rows.length,
    uniqueOrders,
    statusCounts,
    updatedAt: formatLocalDateTime(fileStat.mtime),
  };
}
