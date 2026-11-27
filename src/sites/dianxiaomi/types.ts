// 店小秘领域数据模型定义

export interface DianxiaomiOrderSkuItem {
  /** 店小秘内部包裹数字字符串 ID（如 220111328900256792） */
  packageId: string;
  /** 店小秘包裹号（如 XM2J44D010877） */
  packageCode: string;
  /** 所属店铺标识（如 Temu：Komono Box） */
  shopName: string;
  /** 商品展示编号（如 557123263141） */
  productCode: string;
  /** 购买数量 */
  quantity: number;
  /** 单价文本（如 CNY 0.00） */
  priceText: string;
  /** 平台 SKUID */
  skuId: string;
  /** 平台 productSkuId */
  productSkuId: string;
  /** 规格变体（Variants） */
  variants: string;
  /** 发货仓库（Warehouse） */
  warehouse: string;
  /** 商品图片 URL */
  imageUrl: string;
  /** 是否处于商品未配对状态 */
  isUnpaired: boolean;
}

export interface DianxiaomiPageMetrics {
  url: string;
  routeLabel: string;
  skuCount: number;
  isLoginView: boolean;
}

export type DianxiaomiOrderSearchField =
  | '订单号'
  | '包裹号'
  | '跟踪号'
  | '平台SKU'
  | '商品SKU';

export interface DianxiaomiOrderSearchQuery {
  /** 搜索维度标签文案 */
  field: DianxiaomiOrderSearchField;
  /** 搜索关键词 */
  keyword: string;
}

export type DianxiaomiInventoryPairStep =
  | 'idle'
  | 'checking'
  | 'creating'
  | 'pairing'
  | 'paired'
  | 'error';

export interface DianxiaomiInventoryPairOutcome {
  /** 目标仓库商品内部 ID */
  productId: string;
  /** 本次是否新建了商品档案（false 表示商品已存在并直接复用） */
  createdNewProduct: boolean;
  /** 商品之前是否已在默认仓库库存清单中 */
  existedInWarehouse: boolean;
  /** 面向用户的简短结果文案 */
  summary: string;
}
