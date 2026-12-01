// 本地 Hono 服务与 Excel 落库模块共享类型定义

export interface Order1688ExcelRow {
  rowKey: string;
  orderId: string;
  entryId: string;
  sourceId: string;
  skuId: string;
  specId: string;
  status: string;
  statusLabel: string;
  entryStatus: string;
  entryStatusLabel: string;
  gmtCreate: string;
  gmtPayment: string;
  sellerCompany: string;
  sellerLoginId: string;
  buyerLoginId: string;
  productName: string;
  productNumber: string;
  specText: string;
  quantity: number;
  unitPriceYuan: number;
  entryAmountYuan: number;
  orderSumPaymentYuan: number;
  orderCarriageYuan: number;
  mainImageUrl: string;
  orderDetailUrl: string;
}

export interface StoredExcelRow extends Order1688ExcelRow {
  firstSyncedAt: string;
  lastSyncedAt: string;
}

export interface OrderSyncRequest {
  source: '1688';
  syncMode: 'incremental' | 'full';
  syncedAt?: string;
  rows: Order1688ExcelRow[];
}

export interface ExcelStats {
  excelPath: string;
  exists: boolean;
  totalRows: number;
  uniqueOrders: number;
  statusCounts: Record<string, number>;
  updatedAt?: string;
}

export interface UpsertExcelResult {
  excelPath: string;
  receivedCount: number;
  insertedCount: number;
  updatedCount: number;
  totalRows: number;
  uniqueOrders: number;
  syncedAt: string;
}
