// 店小秘 (dianxiaomi.com) 站点 DOM 选择器与常用路由常量集中定义
// 若店小秘前端改版变更类名，仅需维护此文件即可，无需改动 UI 组件

export const DIANXIAOMI_URLS = {
  PAID_ORDERS: 'https://www.dianxiaomi.com/web/order/paid?go=m100',
  OUT_OF_STOCK_ORDERS:
    'https://www.dianxiaomi.com/web/order/allocated/out?go=m10302',
} as const;

export const DIANXIAOMI_SELECTORS = {
  /** 单个商品条目容器（一单多品时，同一单元格内包含多个 .order-sku） */
  ORDER_SKU_ITEM: '.order-sku',
  /** 商品缩略图外层触发器容器（店小秘在此挂载 Ant Design Popover） */
  ORDER_SKU_AVATAR_WRAPPER: '.order-sku .image-view-container',
  /** 店小秘原生商品大图预览浮窗专属类名 */
  NATIVE_IMAGE_ZOOM_POPOVER: '.ant-popover.common-source-image-popover',
  /** 商品缩略图节点 */
  ORDER_SKU_IMAGE: '.order-sku__image img',
  /** 未配对角标节点 */
  ORDER_SKU_UNPAIRED: '.sku-unpaired',
  /** 商品编码链接节点 */
  ORDER_SKU_NAME: '.order-sku__name',
  /** 商品数量节点 */
  ORDER_SKU_QUANTITY: '.order-sku__quantity',
  /** 商品单价节点 */
  ORDER_SKU_PRICE: '.order-sku__price',
  /** 商品属性列表容器（含 SKUID / productSkuId / Variants / Warehouse） */
  ORDER_SKU_ATTR: '.order-sku__attr',
  /** vxe-table 数据行 */
  TABLE_ROW: 'tr.vxe-body--row',
  /** 订单一级包裹头行（展示包裹号 XM... 与店铺名称） */
  ORDER_HEADER_ROW: 'tr.first-level-row',
  /** 登录态密码框特征 */
  LOGIN_PASSWORD_INPUT: 'input[type="password"]',
} as const;
