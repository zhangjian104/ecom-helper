import { mkdir, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ExcelJS from 'exceljs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_MAPPING_PATH =
  process.env.SKU_MAPPING_SOURCE ??
  '/Users/zhangjian/Desktop/Komono Box1688与店小秘sku对应.xlsx';
const DEFAULT_ORDERS_PATH = path.resolve(
  process.env.EXCEL_PATH ?? path.join(__dirname, '../data/1688-orders.xlsx'),
);
const DEFAULT_OUTPUT_PATH = path.resolve(
  process.env.SKU_MAPPING_OUTPUT ??
    path.join(__dirname, '../data/1688-dxm-sku-mapping.xlsx'),
);

interface MatchedSkuRow {
  dxmSku: string;
  aliSku: string;
  imageUrl: string;
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return String(value);
  }
  if (typeof value === 'object') {
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((item) => item.text).join('');
    }
    if ('text' in value && typeof value.text === 'string') {
      return value.text;
    }
    if ('result' in value && value.result !== undefined) {
      return String(value.result);
    }
  }
  return String(value);
}

/**
 * 构建表头名 -> 列索引映射，避免硬编码列号受表头微调影响
 */
function buildHeaderIndexMap(sheet: ExcelJS.Worksheet): Map<string, number> {
  const map = new Map<string, number>();
  const headerRow = sheet.getRow(1);
  headerRow.eachCell((cell, colNumber) => {
    const title = cellToString(cell.value).trim();
    if (title) {
      map.set(title, colNumber);
    }
  });
  return map;
}

/**
 * 从 1688 订单 Excel 读取 SKU ID -> 商品主图URL 索引
 */
async function load1688OrderSkuImageMap(
  ordersExcelPath: string,
): Promise<Map<string, string>> {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(ordersExcelPath);
  const sheet =
    workbook.getWorksheet('1688订单明细') ?? workbook.worksheets[0];
  if (!sheet) {
    throw new Error(`未在订单文件中找到工作表: ${ordersExcelPath}`);
  }

  const headers = buildHeaderIndexMap(sheet);
  const skuCol = headers.get('SKU ID') ?? 13;
  const imgCol = headers.get('商品主图URL') ?? 23;

  const skuImageMap = new Map<string, string>();
  for (let rowNum = 2; rowNum <= sheet.rowCount; rowNum++) {
    const row = sheet.getRow(rowNum);
    const skuId = cellToString(row.getCell(skuCol).value)
      .replace(/^'/, '')
      .trim();
    const imgUrl = cellToString(row.getCell(imgCol).value).trim();

    if (!skuId) continue;
    // 同一 1688 SKU 取首个非空主图
    if (!skuImageMap.has(skuId) || (!skuImageMap.get(skuId) && imgUrl)) {
      skuImageMap.set(skuId, imgUrl);
    }
  }

  return skuImageMap;
}

/**
 * 读取人工整理的映射表并与 1688 订单表匹配，输出三列独立 Excel
 */
export async function exportMatchedSkuMappingExcel(options?: {
  mappingSourcePath?: string;
  ordersExcelPath?: string;
  outputExcelPath?: string;
}): Promise<{
  outputPath: string;
  matchedCount: number;
  uniqueDxmSkuCount: number;
  unique1688SkuCount: number;
}> {
  const mappingSourcePath = options?.mappingSourcePath ?? DEFAULT_MAPPING_PATH;
  const ordersExcelPath = options?.ordersExcelPath ?? DEFAULT_ORDERS_PATH;
  const outputExcelPath = options?.outputExcelPath ?? DEFAULT_OUTPUT_PATH;

  const orderSkuImageMap = await load1688OrderSkuImageMap(ordersExcelPath);

  const mappingWb = new ExcelJS.Workbook();
  await mappingWb.xlsx.readFile(mappingSourcePath);
  const mappingSheet =
    mappingWb.getWorksheet('映射关系表') ?? mappingWb.worksheets[0];
  if (!mappingSheet) {
    throw new Error(`未在映射表文件中找到工作表: ${mappingSourcePath}`);
  }

  const headers = buildHeaderIndexMap(mappingSheet);
  const dxmSkuCol = headers.get('SKU') ?? 3;
  const aliSkuCol = headers.get('1688SKU') ?? 5;

  const matchedRows: MatchedSkuRow[] = [];
  const seenPairs = new Set<string>();
  const uniqueDxm = new Set<string>();
  const uniqueAli = new Set<string>();

  for (let rowNum = 2; rowNum <= mappingSheet.rowCount; rowNum++) {
    const row = mappingSheet.getRow(rowNum);
    const dxmSku = cellToString(row.getCell(dxmSkuCol).value)
      .replace(/^'/, '')
      .trim();
    const rawAliValue = cellToString(row.getCell(aliSkuCol).value).trim();

    if (!dxmSku || !rawAliValue) continue;

    // 兼容单单元格内逗号/换行分隔多个 1688 SKU 及前导单引号、RichText
    const aliCandidates = rawAliValue
      .split(/[,，;\s\r\n]+/)
      .map((item) => item.replace(/^'/, '').trim())
      .filter(Boolean);

    for (const aliSku of aliCandidates) {
      if (!orderSkuImageMap.has(aliSku)) continue;

      const pairKey = `${dxmSku}_${aliSku}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      uniqueDxm.add(dxmSku);
      uniqueAli.add(aliSku);

      matchedRows.push({
        dxmSku,
        aliSku,
        imageUrl: orderSkuImageMap.get(aliSku) ?? '',
      });
    }
  }

  // 生成三列独立 Excel（文本 '@' 格式防止长 SKU 被科学计数法截断）
  await mkdir(path.dirname(outputExcelPath), { recursive: true });
  const outWb = new ExcelJS.Workbook();
  outWb.creator = '熊大电商助手 (XiongEcomHelper)';
  outWb.created = new Date();

  const outSheet = outWb.addWorksheet('SKU映射关系', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  outSheet.columns = [
    { header: '店小秘SKU', key: 'dxmSku', width: 20, style: { numFmt: '@' } },
    { header: '1688SKU', key: 'aliSku', width: 20, style: { numFmt: '@' } },
    {
      header: '1688商品主图',
      key: 'imageUrl',
      width: 72,
      style: { numFmt: '@' },
    },
  ];

  const headerRow = outSheet.getRow(1);
  headerRow.height = 24;
  headerRow.font = { bold: true, color: { argb: 'FF1F2937' }, size: 11 };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFFEF3C7' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };

  for (const item of matchedRows) {
    const added = outSheet.addRow(item);
    added.alignment = { vertical: 'middle' };
    for (let col = 1; col <= 3; col++) {
      const cell = added.getCell(col);
      cell.numFmt = '@';
      cell.value = String(cell.value ?? '');
    }
  }

  outSheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: Math.max(1, matchedRows.length + 1), column: 3 },
  };

  const dir = path.dirname(outputExcelPath);
  const base = path.basename(outputExcelPath, '.xlsx');
  const tmpPath = path.join(dir, `.${base}.${process.pid}.${Date.now()}.tmp.xlsx`);

  try {
    await outWb.xlsx.writeFile(tmpPath);
    await rename(tmpPath, outputExcelPath);
  } catch (err) {
    await unlink(tmpPath).catch(() => undefined);
    throw err;
  }

  return {
    outputPath: outputExcelPath,
    matchedCount: matchedRows.length,
    uniqueDxmSkuCount: uniqueDxm.size,
    unique1688SkuCount: uniqueAli.size,
  };
}

// 作为独立 CLI 脚本直接执行
const result = await exportMatchedSkuMappingExcel();
console.log(
  `[sku-mapping] 已生成独立映射表: ${result.outputPath} | 匹配行=${result.matchedCount} | 唯一店小秘SKU=${result.uniqueDxmSkuCount} | 唯一1688SKU=${result.unique1688SkuCount}`,
);
