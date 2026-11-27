import { parseOrderSkuElement } from '../parsers/order-sku-parser';
import { DIANXIAOMI_API_PATHS, DIANXIAOMI_SELECTORS } from '../selectors';
import type {
  DianxiaomiInventoryPairOutcome,
  DianxiaomiInventoryPairStep,
  DianxiaomiOrderSkuItem,
} from '../types';

interface DxmApiEnvelope<T = unknown> {
  code?: number | string;
  msg?: string;
  data?: T;
  id?: string | number;
  idStr?: string;
}

interface DxmWarehouseInfo {
  id?: number | string;
  idStr?: string;
  name?: string;
  isMr?: boolean;
}

interface DxmOpenAddModalData {
  skuCode?: string;
  warehouseList?: DxmWarehouseInfo[];
}

interface DxmWarehouseListItem {
  sku?: string;
  productSku?: string;
  productId?: string | number;
  productIdStr?: string;
}

interface DxmCommodityListItem {
  id?: string | number;
  idStr?: string;
  sku?: string;
}

interface DxmOrderProductDetailItem {
  pid?: string;
  vid?: string;
  productId?: string;
  productSku?: string;
  displaySku?: string;
  quantity?: number;
  specification?: string | null;
  oriProductImg?: string | null;
  productImg?: string | null;
  originData?: {
    skuId?: string;
    spec?: string | null;
    pimgUrl?: string | null;
  } | null;
}

interface DxmPackageDetailData {
  parentOrder?: {
    id?: string | number;
    shopId?: string | number;
    platform?: string;
    orderState?: string;
    storageId?: string | number;
    productList?: DxmOrderProductDetailItem[];
  };
}

interface OrderPairingContext {
  pid: string;
  vid: string;
  pt: string;
  shopId: string;
  orderId: string;
  orderStatus: string;
  orderWarehoseId: string;
  orderCount: string;
  rawVariantName: string;
  imageUrl: string;
}

/**
 * 发送店小秘同源 GET 请求并解析 JSON
 */
async function getDxmJson<T>(
  path: string,
  query: Record<string, string>,
): Promise<DxmApiEnvelope<T>> {
  const qs = new URLSearchParams(query).toString();
  const url = qs ? `${path}?${qs}` : path;
  const response = await window.fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/json, text/plain, */*',
    },
    credentials: 'same-origin',
  });

  if (!response.ok) {
    throw new Error(`请求失败 (${response.status})`);
  }
  return (await response.json()) as DxmApiEnvelope<T>;
}

/**
 * 发送店小秘同源 x-www-form-urlencoded POST 请求并解析 JSON
 */
async function postDxmForm<T>(
  path: string,
  formParams: Record<string, string>,
): Promise<DxmApiEnvelope<T>> {
  const response = await window.fetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
      Accept: 'application/json, text/plain, */*',
    },
    body: new URLSearchParams(formParams).toString(),
    credentials: 'same-origin',
  });

  if (!response.ok) {
    throw new Error(`提交失败 (${response.status})`);
  }
  return (await response.json()) as DxmApiEnvelope<T>;
}

/**
 * 获取创建商品所需的预分配编码与当前账号默认仓库 ID
 */
async function fetchAddCommodityInitMeta(): Promise<{
  skuCode: string;
  defaultWarehouseId: string;
}> {
  const res = await getDxmJson<DxmOpenAddModalData>(
    DIANXIAOMI_API_PATHS.OPEN_ADD_COMMODITY_MODAL,
    { type: '0', editOrCopy: '0' },
  );

  if (Number(res.code ?? -1) !== 0 || !res.data) {
    throw new Error(res.msg || '获取商品初始化配置失败');
  }

  const warehouses = res.data.warehouseList ?? [];
  const defaultWarehouse =
    warehouses.find((item) => item.isMr) ?? warehouses[0];
  const defaultWarehouseId =
    defaultWarehouse?.idStr ||
    (defaultWarehouse?.id != null ? String(defaultWarehouse.id) : '');

  return {
    skuCode: String(res.data.skuCode ?? ''),
    defaultWarehouseId,
  };
}

/**
 * 在商品管理档案库中按精确 SKU 反查商品内部 ID
 */
async function findCommodityProductIdBySku(sku: string): Promise<string> {
  const res = await postDxmForm<{ page?: { list?: DxmCommodityListItem[] } }>(
    DIANXIAOMI_API_PATHS.COMMODITY_ORDER_PRODUCT_LIST,
    {
      pageNo: '1',
      pageSize: '20',
      searchSelectType: '1',
      searchSelectValue: sku,
      searchMode: '0',
    },
  );

  const list = res.data?.page?.list ?? [];
  const matched = list.find((item) => item.sku?.trim() === sku);
  if (!matched) return '';
  return matched.idStr || (matched.id != null ? String(matched.id) : '');
}

/**
 * 同时核查默认仓库库存清单与商品管理档案库中是否已存在目标 SKU
 */
async function checkExistingInventoryAndCommodity(
  sku: string,
  defaultWarehouseId: string,
): Promise<{ productId: string; existedInWarehouse: boolean }> {
  const [warehouseRes, commodityProductId] = await Promise.all([
    defaultWarehouseId
      ? postDxmForm<{ page?: { list?: DxmWarehouseListItem[] } }>(
          DIANXIAOMI_API_PATHS.WAREHOUSE_PRODUCT_LIST,
          {
            refreshFlag: '',
            zoneType: '0',
            pageNo: '1',
            pageSize: '20',
            searchType: '1',
            searchValue: sku,
            productSearchType: '1',
            warehouseIds: defaultWarehouseId,
            productStatus: '-1',
          },
        )
      : Promise.resolve(null),
    findCommodityProductIdBySku(sku),
  ]);

  const whList = warehouseRes?.data?.page?.list ?? [];
  const matchedWarehouseItem = whList.find(
    (item) => item.sku?.trim() === sku || item.productSku?.trim() === sku,
  );
  const warehouseProductId =
    matchedWarehouseItem?.productIdStr ||
    (matchedWarehouseItem?.productId != null
      ? String(matchedWarehouseItem.productId)
      : '');

  return {
    productId: commodityProductId || warehouseProductId,
    existedInWarehouse: Boolean(matchedWarehouseItem),
  };
}

/**
 * 查询包裹详情并精确提取目标订单商品项的配对参数、原始变体名与商品图片 URL
 */
async function fetchOrderPairingContext(
  skuItem: DianxiaomiOrderSkuItem,
  targetSku: string,
  defaultWarehouseId: string,
): Promise<OrderPairingContext> {
  if (!skuItem.packageId) {
    throw new Error('未能定位当前订单包裹 ID');
  }

  const res = await postDxmForm<DxmPackageDetailData>(
    DIANXIAOMI_API_PATHS.PACKAGE_DETAIL,
    { packageId: skuItem.packageId, history: '' },
  );

  const parentOrder = res.data?.parentOrder;
  if (Number(res.code ?? -1) !== 0 || !parentOrder) {
    throw new Error(res.msg || '查询包裹详情失败');
  }

  const productList = parentOrder.productList ?? [];
  const matchedProduct =
    productList.find(
      (item) =>
        Boolean(skuItem.skuId) && item.originData?.skuId === skuItem.skuId,
    ) ??
    productList.find(
      (item) =>
        item.vid === targetSku ||
        item.productSku === targetSku ||
        item.displaySku === targetSku,
    ) ??
    (productList.length === 1 ? productList[0] : undefined);

  if (!matchedProduct) {
    throw new Error(`包裹详情中未找到 SKU ${targetSku}`);
  }

  // 直接采用订单原始规格文本（如日文），不翻译、不弹窗确认
  const rawVariantName =
    skuItem.variants.trim() ||
    matchedProduct.specification?.trim() ||
    matchedProduct.originData?.spec?.trim() ||
    targetSku;

  const domImg = skuItem.imageUrl.startsWith('http') ? skuItem.imageUrl : '';
  const detailImg =
    matchedProduct.oriProductImg ||
    matchedProduct.productImg ||
    matchedProduct.originData?.pimgUrl ||
    '';

  return {
    pid: matchedProduct.pid || matchedProduct.productId || '',
    vid: matchedProduct.vid || matchedProduct.productSku || targetSku,
    pt: parentOrder.platform || 'pddkj',
    shopId: String(parentOrder.shopId ?? ''),
    orderId: String(parentOrder.id ?? skuItem.packageId),
    orderStatus: String(parentOrder.orderState || 'paid'),
    orderWarehoseId: String(
      parentOrder.storageId || defaultWarehouseId || '',
    ),
    orderCount: String(matchedProduct.quantity ?? skuItem.quantity ?? 1),
    rawVariantName,
    imageUrl: domImg || detailImg,
  };
}

/**
 * 创建单个商品 SKU（同时放入默认仓库清单）并通过网络图片接口上传主图
 */
async function createSingleCommoditySku(params: {
  sku: string;
  skuCode: string;
  name: string;
  imageUrl: string;
  defaultWarehouseId: string;
}): Promise<string> {
  const dxmCommodityProduct = {
    productId: '',
    name: params.name,
    nameEn: '',
    skuCode: params.skuCode,
    sku: params.sku,
    productVariationStr: '',
    sbmId: '',
    agentId: '0',
    developmentId: '0',
    salesId: '0',
    weight: '',
    allowWeightError: '',
    price: '',
    sourceUrl: '',
    imgUrl: params.imageUrl,
    isUsed: 1,
    fullCid: '',
    productType: '100',
    length: 0,
    width: 0,
    height: 0,
    qcType: 0,
    productStatus: '1',
    childIds: '',
    childNums: '',
    processFee: 0,
    qcContent: '',
    qcImgStr: '',
    qcImgNum: 0,
    groupState: '0',
    ncm: '',
    cest: '',
    unit: '',
    origin: '0',
  };

  const dxmProductCustoms = {
    nameCnBg: '',
    nameEnBg: '',
    weightBg: '',
    priceBg: '',
    exportDeclaredValueBg: '',
    materialBg: '',
    purposeBg: '',
    hgbmBg: '',
    inHsCode: '',
    dangerDesBg: '0',
    cpscTemplateId: '',
    cpscTemplateName: '',
    mpid: '',
    nspid: '',
    spid: '',
  };

  const payloadObj = {
    dxmCommodityProduct: JSON.stringify(dxmCommodityProduct),
    dxmProductCustoms: JSON.stringify(dxmProductCustoms),
    warehouseIdList: params.defaultWarehouseId,
    supplierProductRelationMapList: '[]',
    dxmProductPacks: '[]',
  };

  const saveRes = await postDxmForm<DxmApiEnvelope>(
    DIANXIAOMI_API_PATHS.ADD_COMMODITY_PRODUCT,
    {
      obj: JSON.stringify(payloadObj),
      pid: '',
      vid: '',
      orderStatus: '',
      shopId: '-1',
      pt: '-1',
      orderId: '',
      orderWarehoseId: '-1',
      orderCount: '0',
    },
  );

  const inner =
    saveRes.data && typeof saveRes.data === 'object' ? saveRes.data : saveRes;
  const bizCode = Number(inner.code ?? saveRes.code ?? 0);
  if (bizCode !== 0) {
    throw new Error(inner.msg || saveRes.msg || `创建商品失败 (${bizCode})`);
  }

  let productId =
    inner.idStr ||
    (inner.id != null ? String(inner.id) : '') ||
    saveRes.idStr ||
    (saveRes.id != null ? String(saveRes.id) : '');

  if (!productId) {
    productId = await findCommodityProductIdBySku(params.sku);
  }
  if (!productId) {
    throw new Error('商品已提交但未能获取新建商品 ID');
  }

  if (params.imageUrl) {
    await postDxmForm(DIANXIAOMI_API_PATHS.UPLOAD_PIC_FROM_NET, {
      productIds: productId,
      urls: params.imageUrl,
      isDownload: '1',
      isQc: '0',
    }).catch(() => {
      // 主档案已保存且带 imgUrl，相册异步转存偶发超时不阻断后续配对
    });
  }

  return productId;
}

/**
 * 配对成功后原地移除当前列表页所有同 SKU 商品上的「未配对」红色角标，避免整页刷新打断浏览滚动位置
 */
function clearUnpairedBadgesForSku(targetSku: string): void {
  const allSkuNodes = document.querySelectorAll<HTMLElement>(
    DIANXIAOMI_SELECTORS.ORDER_SKU_ITEM,
  );
  for (const node of allSkuNodes) {
    const parsed = parseOrderSkuElement(node);
    const code = (parsed.productCode || parsed.productSkuId).trim();
    if (code === targetSku) {
      node
        .querySelectorAll(DIANXIAOMI_SELECTORS.ORDER_SKU_UNPAIRED)
        .forEach((badge) => badge.remove());
    }
  }
}

/**
 * 一键执行「查库存/商品管理 -> 不存在则建单品 SKU（原样填规格名 + 放入默认仓库 + 传网络图）-> 永久配对订单 SKU」
 */
export async function ensureInventoryAndPairOrderSku(
  skuItem: DianxiaomiOrderSkuItem,
  options?: {
    onStepChange?: (step: DianxiaomiInventoryPairStep) => void;
  },
): Promise<DianxiaomiInventoryPairOutcome> {
  const targetSku = (skuItem.productCode || skuItem.productSkuId).trim();
  if (!targetSku) {
    throw new Error('未识别到有效的商品 SKU');
  }

  options?.onStepChange?.('checking');
  const initMeta = await fetchAddCommodityInitMeta();

  const [existingCheck, orderContext] = await Promise.all([
    checkExistingInventoryAndCommodity(targetSku, initMeta.defaultWarehouseId),
    fetchOrderPairingContext(
      skuItem,
      targetSku,
      initMeta.defaultWarehouseId,
    ),
  ]);

  let productId = existingCheck.productId;
  let createdNewProduct = false;

  if (!productId) {
    options?.onStepChange?.('creating');
    productId = await createSingleCommoditySku({
      sku: targetSku,
      skuCode: initMeta.skuCode,
      name: orderContext.rawVariantName,
      imageUrl: orderContext.imageUrl,
      defaultWarehouseId: initMeta.defaultWarehouseId,
    });
    createdNewProduct = true;
  }

  options?.onStepChange?.('pairing');
  const pairRes = await postDxmForm(DIANXIAOMI_API_PATHS.ADD_PRODUCT_RELATION, {
    pid: orderContext.pid,
    pt: orderContext.pt,
    vid: orderContext.vid,
    shopId: orderContext.shopId,
    orderWarehoseId: orderContext.orderWarehoseId,
    orderId: orderContext.orderId,
    orderCount: orderContext.orderCount,
    orderStatus: orderContext.orderStatus,
    // 1 = 修改所有「待审核」、「待处理」包裹，并永久变更配对关系
    changeRelation: '1',
    productId,
  });

  if (Number(pairRes.code ?? -1) !== 0) {
    throw new Error(pairRes.msg || '建立商品 SKU 配对关系失败');
  }

  clearUnpairedBadgesForSku(targetSku);
  options?.onStepChange?.('paired');

  return {
    productId,
    createdNewProduct,
    existedInWarehouse: existingCheck.existedInWarehouse,
    summary: createdNewProduct ? '已建仓并配对' : '已复用并配对',
  };
}
