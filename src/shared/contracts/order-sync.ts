// 1688 订单拉取与本地服务共享契约（Background / Popup / Hono 共用字段模型）

export interface Order1688ExcelRow {
  /** 复合唯一主键：`${orderId}_${entryId}` */
  rowKey: string;
  /** 1688 主订单号（长数字字符串，防精度丢失） */
  orderId: string;
  /** 子订单行流水号（长数字字符串） */
  entryId: string;
  /** 1688 商品 ID (offerId) */
  sourceId: string;
  /** 1688 规格 SKU ID */
  skuId: string;
  /** 1688 规格哈希 specId */
  specId: string;
  /** 主订单状态码（如 waitsellersend / waitbuyerreceive / success） */
  status: string;
  /** 主订单状态中文 */
  statusLabel: string;
  /** 子订单状态码 */
  entryStatus: string;
  /** 子订单状态中文 */
  entryStatusLabel: string;
  /** 下单时间（YYYY-MM-DD HH:mm:ss） */
  gmtCreate: string;
  /** 付款时间（YYYY-MM-DD HH:mm:ss） */
  gmtPayment: string;
  /** 供应商公司名 */
  sellerCompany: string;
  /** 供应商登录账号 */
  sellerLoginId: string;
  /** 采购买家账号 */
  buyerLoginId: string;
  /** 商品标题 */
  productName: string;
  /** 商家货号 */
  productNumber: string;
  /** 规格属性组合文本 */
  specText: string;
  /** 采购数量 */
  quantity: number;
  /** 实付单价（元） */
  unitPriceYuan: number;
  /** 子单实付金额（元） */
  entryAmountYuan: number;
  /** 整笔订单实付总额（元） */
  orderSumPaymentYuan: number;
  /** 整笔订单运费（元） */
  orderCarriageYuan: number;
  /** 商品主图 URL */
  mainImageUrl: string;
  /** 1688 订单详情链接 */
  orderDetailUrl: string;
}

export type OrderSyncMode = 'incremental' | 'full';

export interface OrderSyncPayload {
  source: '1688';
  syncMode: OrderSyncMode;
  syncedAt: string;
  rows: Order1688ExcelRow[];
}

export interface OrderSyncResponse {
  ok: boolean;
  excelPath?: string;
  receivedCount?: number;
  insertedCount?: number;
  updatedCount?: number;
  totalRows?: number;
  uniqueOrders?: number;
  syncedAt?: string;
  errorCode?: string;
  error?: string;
}

export interface LocalServerHealth {
  ok: boolean;
  service?: string;
  excelPath?: string;
  totalRows?: number;
  uniqueOrders?: number;
  updatedAt?: string;
  error?: string;
}

export interface Sync1688State {
  status: 'idle' | 'syncing' | 'success' | 'error';
  lastSyncAt?: string;
  lastSuccessAt?: string;
  lastError?: string;
  lastMode?: OrderSyncMode;
  lastFetchedOrders?: number;
  lastPushedRows?: number;
  insertedCount?: number;
  updatedCount?: number;
  totalRows?: number;
  uniqueOrders?: number;
  excelPath?: string;
}
