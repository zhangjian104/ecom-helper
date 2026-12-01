import type {
  LocalServerHealth,
  Order1688ExcelRow,
  OrderSyncMode,
  OrderSyncPayload,
  OrderSyncResponse,
  Sync1688State,
} from '@/shared/contracts/order-sync';
import { getSetting, setSetting } from '@/shared/storage/extension-storage';

// 1688 订单定时拉取与本地 Hono 落库服务（仅运行在 Background，不依赖 DOM）

const ORDER_LIST_PAGE_URL =
  'https://air.1688.com/app/ctf-page/trade-order-list/buyer-order-list.html';
const PAGE_SIZE = 20;
const PAGE_DELAY_MS = 450;

interface Raw1688SpecItem {
  specName?: string;
  specValue?: string;
}

interface Raw1688OrderEntry {
  entryId?: string | number;
  sourceId?: string | number;
  skuId?: string | number;
  specId?: string;
  entryStatus?: string;
  entryStatusLabel?: string;
  productName?: string;
  productNumber?: string;
  mainSummImageUrl?: string;
  actualUnitPrice?: string | number;
  price?: string | number;
  amount?: string | number;
  quantity?: {
    realAmount?: number | string;
    calAmount?: string;
  };
  specInfo?: {
    specItems?: Raw1688SpecItem[];
  };
}

interface Raw1688Order {
  id?: string | number;
  idStr?: string;
  status?: string;
  statusLabel?: string;
  gmtCreate?: string;
  gmtPayment?: number | string;
  sumPayment?: string | number;
  carriage?: string | number;
  sellerInfo?: {
    companyName?: string;
    loginId?: string;
  };
  buyerInfo?: {
    loginId?: string;
  };
  orderEntries?: Raw1688OrderEntry[];
}

interface MtopEnvelope {
  ret?: string[];
  data?: {
    data?: {
      result?: string | {
        success?: boolean;
        errorMsg?: string;
        data?: {
          total?: number;
          data?: Raw1688Order[];
        };
      };
    };
  };
}

let inFlightSync: Promise<Sync1688State> | null = null;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function formatLocalDateTime(input: Date | number | string | undefined): string {
  if (input === undefined || input === null || input === '') return '';
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2}/.test(input)) {
    return input;
  }
  const date = input instanceof Date ? input : new Date(Number(input) || input);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

function fenToYuan(raw: string | number | undefined): number {
  if (raw === undefined || raw === null || raw === '') return 0;
  const num = Number(raw);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num) / 100;
}

function normalizeImageUrl(raw: string | undefined): string {
  if (!raw) return '';
  if (raw.startsWith('//')) return `https:${raw}`;
  return raw;
}

/**
 * 检查目标标签页主世界是否已就绪 window.lib.mtop.request
 */
async function isMtopReadyInTab(tabId: number): Promise<boolean> {
  try {
    const res = await browser.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        const win = window as unknown as {
          lib?: { mtop?: { request?: unknown } };
        };
        return typeof win.lib?.mtop?.request === 'function';
      },
    });
    return Boolean(res[0]?.result);
  } catch {
    return false;
  }
}

/**
 * 查找可用的 air.1688.com 标签页；若当前未打开，则静默新建后台标签页并在任务结束后自动关闭
 * 注：通过页面主世界 window.lib.mtop.request 携带完整 bx-ua / bx-umidtoken 风控签名，规避 RGV587 拦截
 */
async function acquire1688MtopTab(): Promise<{
  tabId: number;
  createdTempTab: boolean;
}> {
  const existingTabs = await browser.tabs.query({ url: '*://air.1688.com/*' });
  for (const tab of existingTabs) {
    if (tab.id && (await isMtopReadyInTab(tab.id))) {
      return { tabId: tab.id, createdTempTab: false };
    }
  }

  const created = await browser.tabs.create({
    url: ORDER_LIST_PAGE_URL,
    active: false,
  });
  if (!created.id) {
    throw new Error('无法创建 1688 后台同步标签页');
  }

  const tabId = created.id;
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const current = await browser.tabs.get(tabId).catch(() => null);
    if (!current) {
      throw new Error('1688 后台同步标签页被意外关闭');
    }
    if (current.url && !current.url.includes('1688.com')) {
      throw new Error('1688 登录态已跳转离开订单页，请重新登录 1688');
    }
    if (current.status === 'complete' && (await isMtopReadyInTab(tabId))) {
      return { tabId, createdTempTab: true };
    }
    await sleep(400);
  }

  await browser.tabs.remove(tabId).catch(() => undefined);
  throw new Error('等待 1688 订单页初始化超时，请先手动打开并登录 1688 订单页');
}

/**
 * 在 air.1688.com 页面主世界调用原生 lib.mtop.request 拉取单页订单数据
 */
async function fetch1688OrderPage(
  tabId: number,
  page: number,
  pageSize: number,
  tradeStatus?: string,
): Promise<{ total: number; list: Raw1688Order[] }> {
  const injected = await browser.scripting.executeScript({
    target: { tabId },
    world: 'MAIN',
    args: [page, pageSize, tradeStatus ?? ''],
    func: (p: number, ps: number, ts: string) => {
      return new Promise<unknown>((resolve) => {
        const win = window as unknown as {
          lib?: {
            mtop?: {
              request: (
                opts: Record<string, unknown>,
                onSuccess: (res: unknown) => void,
                onError: (err: unknown) => void,
              ) => void;
            };
          };
        };

        if (typeof win.lib?.mtop?.request !== 'function') {
          resolve({ ret: ['CLIENT_ERROR::lib.mtop.request 不可用'] });
          return;
        }

        const paramObj: Record<string, unknown> = { page: p, pageSize: ps };
        if (ts) {
          paramObj.tradeStatus = ts;
        }

        const timer = setTimeout(() => {
          resolve({ ret: ['CLIENT_TIMEOUT::1688 接口请求超时'] });
        }, 15_000);

        win.lib.mtop.request(
          {
            api: 'mtop.1688.trading.dataline.service',
            v: '1.0',
            data: {
              serviceId: 'OrderListDataLineService.buyerOrderList',
              param: JSON.stringify(paramObj),
            },
            ecode: 1,
            type: 'POST',
            dataType: 'json',
          },
          (res) => {
            clearTimeout(timer);
            resolve(res);
          },
          (err) => {
            clearTimeout(timer);
            resolve(err);
          },
        );
      });
    },
  });

  const json = (injected[0]?.result ?? {}) as MtopEnvelope;
  const retList = Array.isArray(json.ret) ? json.ret : [];
  const retMsg = retList[0] ?? '';
  const retJoined = retList.join(' | ');

  if (!retMsg.startsWith('SUCCESS::')) {
    if (retJoined.includes('RGV587_ERROR')) {
      throw new Error('触发 1688 安全校验（滑块），请先打开 1688 订单页完成验证');
    }
    if (
      retJoined.includes('SESSION_EXPIRED') ||
      retJoined.includes('NOT_LOGIN') ||
      retJoined.includes('FAIL_SYS_USER_VALIDATE')
    ) {
      throw new Error('1688 登录态已失效，请先在浏览器中登录 1688 账号');
    }
    throw new Error(`1688 接口调用失败: ${retJoined || '未知响应'}`);
  }

  const rawResult = json.data?.data?.result;
  const parsedResult =
    typeof rawResult === 'string'
      ? (JSON.parse(rawResult) as {
          success?: boolean;
          errorMsg?: string;
          data?: { total?: number; data?: Raw1688Order[] };
        })
      : rawResult;

  if (parsedResult?.success === false) {
    throw new Error(parsedResult.errorMsg || '1688 订单接口返回失败');
  }

  const total = Number(parsedResult?.data?.total ?? 0);
  const list = Array.isArray(parsedResult?.data?.data)
    ? parsedResult.data.data
    : [];

  return { total, list };
}

/**
 * 批量拉取指定筛选条件下的订单并写入按 orderId 去重的集合
 */
async function collectOrders(
  tabId: number,
  orderMap: Map<string, Raw1688Order>,
  options: { tradeStatus?: string; maxPages?: number },
): Promise<void> {
  const first = await fetch1688OrderPage(
    tabId,
    1,
    PAGE_SIZE,
    options.tradeStatus,
  );
  for (const order of first.list) {
    const id = String(order.idStr ?? order.id ?? '');
    if (id) orderMap.set(id, order);
  }

  if (first.list.length === 0 || first.total <= PAGE_SIZE) {
    return;
  }

  const totalPages = Math.ceil(first.total / PAGE_SIZE);
  const targetPages = options.maxPages
    ? Math.min(totalPages, options.maxPages)
    : totalPages;

  for (let page = 2; page <= targetPages; page++) {
    await sleep(PAGE_DELAY_MS);
    const next = await fetch1688OrderPage(
      tabId,
      page,
      PAGE_SIZE,
      options.tradeStatus,
    );
    if (next.list.length === 0) break;
    for (const order of next.list) {
      const id = String(order.idStr ?? order.id ?? '');
      if (id) orderMap.set(id, order);
    }
  }
}

/**
 * 将 1688 订单对象平铺转换为本地 Excel 子订单明细行
 */
function flattenOrdersToExcelRows(orders: Raw1688Order[]): Order1688ExcelRow[] {
  const rows: Order1688ExcelRow[] = [];

  for (const order of orders) {
    const orderId = String(order.idStr ?? order.id ?? '');
    if (!orderId) continue;

    const gmtCreate = formatLocalDateTime(order.gmtCreate);
    const gmtPayment = formatLocalDateTime(order.gmtPayment);
    const orderSumPaymentYuan = fenToYuan(order.sumPayment);
    const orderCarriageYuan = fenToYuan(order.carriage);
    const sellerCompany = order.sellerInfo?.companyName ?? '';
    const sellerLoginId = order.sellerInfo?.loginId ?? '';
    const buyerLoginId = order.buyerInfo?.loginId ?? '';
    const orderDetailUrl = `https://air.1688.com/app/ctf-page/trade-order-detail/index.html?orderId=${orderId}`;

    const entries = Array.isArray(order.orderEntries) ? order.orderEntries : [];
    for (const entry of entries) {
      const entryId = String(entry.entryId ?? '');
      if (!entryId) continue;

      const specText = (entry.specInfo?.specItems ?? [])
        .map((item) =>
          [item.specName, item.specValue].filter(Boolean).join(':'),
        )
        .filter(Boolean)
        .join(' / ');

      rows.push({
        rowKey: `${orderId}_${entryId}`,
        orderId,
        entryId,
        sourceId: String(entry.sourceId ?? ''),
        skuId: String(entry.skuId ?? ''),
        specId: String(entry.specId ?? ''),
        status: String(order.status ?? ''),
        statusLabel: String(order.statusLabel ?? ''),
        entryStatus: String(entry.entryStatus ?? ''),
        entryStatusLabel: String(entry.entryStatusLabel ?? ''),
        gmtCreate,
        gmtPayment,
        sellerCompany,
        sellerLoginId,
        buyerLoginId,
        productName: String(entry.productName ?? ''),
        productNumber: String(entry.productNumber ?? ''),
        specText,
        quantity: Number(entry.quantity?.realAmount ?? 0) || 0,
        unitPriceYuan: fenToYuan(entry.actualUnitPrice ?? entry.price),
        entryAmountYuan: fenToYuan(entry.amount),
        orderSumPaymentYuan,
        orderCarriageYuan,
        mainImageUrl: normalizeImageUrl(entry.mainSummImageUrl),
        orderDetailUrl,
      });
    }
  }

  return rows;
}

/**
 * 探测本地 Hono 服务健康状态
 */
export async function checkLocalServerHealth(): Promise<LocalServerHealth> {
  const serverUrl = (await getSetting('xiong_1688_local_server_url')).replace(
    /\/+$/,
    '',
  );

  try {
    const resp = await fetch(`${serverUrl}/health`, {
      method: 'GET',
      cache: 'no-store',
    });
    const json = (await resp.json()) as LocalServerHealth;
    if (!resp.ok || !json.ok) {
      return {
        ok: false,
        error: json.error || `本地服务异常 HTTP ${resp.status}`,
      };
    }
    return json;
  } catch {
    return {
      ok: false,
      error: `未连接到本地服务 (${serverUrl})，请先启动 pnpm server:dev`,
    };
  }
}

/**
 * 推送扁平化订单明细行到本地 Hono 服务写入 Excel
 */
async function pushRowsToLocalServer(
  serverUrl: string,
  payload: OrderSyncPayload,
): Promise<OrderSyncResponse> {
  let resp: Response;
  try {
    resp = await fetch(`${serverUrl}/api/orders/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error(
      `无法连接本地 Hono 服务 (${serverUrl})，请确认已运行 pnpm server:dev`,
    );
  }

  const json = (await resp.json()) as OrderSyncResponse;
  if (!resp.ok || !json.ok) {
    throw new Error(json.error || `本地服务落库失败 HTTP ${resp.status}`);
  }
  return json;
}

/**
 * 执行一次 1688 订单拉取并落库本地 Excel（内置并发锁，防止定时与手动触发冲突）
 */
export async function run1688OrderSync(
  mode: OrderSyncMode = 'incremental',
): Promise<Sync1688State> {
  if (inFlightSync) {
    return inFlightSync;
  }

  inFlightSync = (async () => {
    const prevState = await getSetting('xiong_1688_sync_state');
    const startedAt = new Date().toISOString();

    await setSetting('xiong_1688_sync_state', {
      ...prevState,
      status: 'syncing',
      lastSyncAt: startedAt,
      lastMode: mode,
      lastError: undefined,
    });

    let acquiredTab: { tabId: number; createdTempTab: boolean } | null = null;

    try {
      const serverUrl = (
        await getSetting('xiong_1688_local_server_url')
      ).replace(/\/+$/, '');

      // 落库前先检测本地服务是否在线，避免白刷 1688 接口
      const health = await checkLocalServerHealth();
      if (!health.ok) {
        throw new Error(health.error || '本地 Hono 服务未启动');
      }

      acquiredTab = await acquire1688MtopTab();
      const orderMap = new Map<string, Raw1688Order>();

      if (mode === 'full') {
        await collectOrders(acquiredTab.tabId, orderMap, {});
      } else {
        // 增量模式：拉取最新 2 页全部订单 + 活跃履约中订单状态更新
        await collectOrders(acquiredTab.tabId, orderMap, { maxPages: 2 });
        await sleep(PAGE_DELAY_MS);
        await collectOrders(acquiredTab.tabId, orderMap, {
          tradeStatus: 'waitbuyerpay',
          maxPages: 2,
        });
        await sleep(PAGE_DELAY_MS);
        await collectOrders(acquiredTab.tabId, orderMap, {
          tradeStatus: 'waitsellersend',
          maxPages: 3,
        });
        await sleep(PAGE_DELAY_MS);
        await collectOrders(acquiredTab.tabId, orderMap, {
          tradeStatus: 'waitbuyerreceive',
          maxPages: 2,
        });
      }

      const orders = Array.from(orderMap.values());
      const rows = flattenOrdersToExcelRows(orders);
      const syncResult = await pushRowsToLocalServer(serverUrl, {
        source: '1688',
        syncMode: mode,
        syncedAt: new Date().toISOString(),
        rows,
      });

      const nextState: Sync1688State = {
        status: 'success',
        lastSyncAt: startedAt,
        lastSuccessAt: formatLocalDateTime(new Date()),
        lastMode: mode,
        lastFetchedOrders: orders.length,
        lastPushedRows: rows.length,
        insertedCount: syncResult.insertedCount ?? 0,
        updatedCount: syncResult.updatedCount ?? 0,
        totalRows: syncResult.totalRows ?? 0,
        uniqueOrders: syncResult.uniqueOrders ?? 0,
        excelPath: syncResult.excelPath,
      };
      await setSetting('xiong_1688_sync_state', nextState);
      return nextState;
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : String(err);
      const nextState: Sync1688State = {
        ...prevState,
        status: 'error',
        lastSyncAt: startedAt,
        lastMode: mode,
        lastError: errorMessage,
      };
      await setSetting('xiong_1688_sync_state', nextState);
      return nextState;
    } finally {
      if (acquiredTab?.createdTempTab) {
        await browser.tabs.remove(acquiredTab.tabId).catch(() => undefined);
      }
      inFlightSync = null;
    }
  })();

  return inFlightSync;
}
