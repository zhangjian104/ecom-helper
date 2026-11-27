// 店小秘 (dianxiaomi.com) 站点 DOM 选择器与常用路由常量集中定义
// 若店小秘前端改版变更类名，仅需维护此文件即可，无需改动 UI 组件

export const DIANXIAOMI_URLS = {
  PAID_ORDERS: 'https://www.dianxiaomi.com/web/order/paid?go=m100',
  OUT_OF_STOCK_ORDERS:
    'https://www.dianxiaomi.com/web/order/allocated/out?go=m10302',
} as const;

export const DIANXIAOMI_PATHS = {
  ALL_ORDERS: '/web/order/all',
} as const;

export const DIANXIAOMI_API_PATHS = {
  /** 查询包裹及订单商品明细 */
  PACKAGE_DETAIL: '/api/package/detail.json',
  /** 查询仓库库存清单列表 */
  WAREHOUSE_PRODUCT_LIST: '/api/warehouseProduct/pageList.json',
  /** 订单配对弹窗查询商品管理档案列表 */
  COMMODITY_ORDER_PRODUCT_LIST:
    '/api/dxmCommodityProduct/getProductsOrderPageList.json',
  /** 获取创建单个商品初始化元数据（预分配商品编码与仓库列表） */
  OPEN_ADD_COMMODITY_MODAL: '/api/dxmCommodityProduct/openAddModal.json',
  /** 保存创建单个商品 SKU */
  ADD_COMMODITY_PRODUCT: '/api/dxmCommodityProduct/addCommodityProduct.json',
  /** 从网络图片 URL 下载上传商品相册图 */
  UPLOAD_PIC_FROM_NET: '/api/dxmProductAlbum/toUploadPicFromNet.json',
  /** 建立订单产品与仓库商品 SKU 的配对关系 */
  ADD_PRODUCT_RELATION: '/api/dxmCommodityProduct/addProductRealition.json',
} as const;

export const DIANXIAOMI_ATTRS = {
  /** vxe-table 数据行挂载的内部包裹 ID 属性名 */
  ROW_ID: 'rowid',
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
  /** 左侧菜单「全部订单」路由链接 */
  SIDEBAR_ALL_ORDERS_LINK: '.in-sidebar a.orderAll',
  /** 顶部搜索区表单容器（SPA 路由切换时该节点会被重建替换） */
  SEARCH_SECTION_FORM: '.search-section form',
  /** 筛选/搜索模式切换按钮项 */
  SEARCH_MODE_ITEM: '.switch-search-mode--item',
  /** 搜索类型表单项 label */
  SEARCH_TYPE_LABEL: 'label[for="searchForm_searchType"]',
  /** 标签组单选项 */
  TAG_GROUP_ITEM: '.d-tag-group-item',
  /** 订单搜索主输入框 */
  ORDER_SEARCH_INPUT: '#orderSearchInput',
  /** 搜索提交按钮 */
  SEARCH_SUBMIT_BUTTON: '.search-section button[type="submit"]',
} as const;
