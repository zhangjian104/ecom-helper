import { DIANXIAOMI_ATTRS, DIANXIAOMI_SELECTORS } from '../selectors';
import type { DianxiaomiOrderSkuItem, DianxiaomiPageMetrics } from '../types';

/**
 * 从属性行文本中按标签前缀提取对应值
 */
function extractAttrValue(lines: string[], label: string): string {
  const target = lines.find((line) =>
    line.toLowerCase().startsWith(label.toLowerCase()),
  );
  if (!target) return '';
  const parts = target.split(/[：:]/);
  return parts.slice(1).join(':').trim();
}

/**
 * 向上查找所属订单的数据行与包裹头行（tr.first-level-row），提取内部 packageId、包裹号与店铺名
 */
function parseOrderHeaderFromRow(
  skuEl: HTMLElement,
): Pick<DianxiaomiOrderSkuItem, 'packageId' | 'packageCode' | 'shopName'> {
  const currentRow = skuEl.closest(DIANXIAOMI_SELECTORS.TABLE_ROW);
  const rawRowId = currentRow?.getAttribute(DIANXIAOMI_ATTRS.ROW_ID)?.trim() ?? '';
  let packageId = rawRowId.replace(/_header$/, '');
  let cursor = currentRow?.previousElementSibling ?? null;

  while (cursor) {
    if (cursor.matches(DIANXIAOMI_SELECTORS.ORDER_HEADER_ROW)) {
      if (!packageId) {
        const headerRowId =
          cursor.getAttribute(DIANXIAOMI_ATTRS.ROW_ID)?.trim() ?? '';
        packageId = headerRowId.replace(/_header$/, '');
      }
      const rawText = cursor.textContent?.replace(/\s+/g, ' ').trim() ?? '';
      const pkgMatch = rawText.match(/\b(XM[A-Z0-9]+)\b/);
      const shopMatch = rawText.match(/「([^」]+)」/);
      return {
        packageId,
        packageCode: pkgMatch?.[1] ?? '',
        shopName: shopMatch?.[1] ?? '',
      };
    }
    cursor = cursor.previousElementSibling;
  }

  return { packageId, packageCode: '', shopName: '' };
}

/**
 * 纯函数 DOM 解析器：将单个 .order-sku 节点解析为结构化商品对象
 */
export function parseOrderSkuElement(
  skuEl: HTMLElement,
): DianxiaomiOrderSkuItem {
  const imgEl = skuEl.querySelector<HTMLImageElement>(
    DIANXIAOMI_SELECTORS.ORDER_SKU_IMAGE,
  );
  const nameEl = skuEl.querySelector<HTMLElement>(
    DIANXIAOMI_SELECTORS.ORDER_SKU_NAME,
  );
  const qtyEl = skuEl.querySelector<HTMLElement>(
    DIANXIAOMI_SELECTORS.ORDER_SKU_QUANTITY,
  );
  const priceEl = skuEl.querySelector<HTMLElement>(
    DIANXIAOMI_SELECTORS.ORDER_SKU_PRICE,
  );
  const attrContainer = skuEl.querySelector<HTMLElement>(
    DIANXIAOMI_SELECTORS.ORDER_SKU_ATTR,
  );

  const attrLines = Array.from(attrContainer?.children ?? [])
    .map((child) => child.textContent?.replace(/\s+/g, ' ').trim() ?? '')
    .filter(Boolean);

  const { packageId, packageCode, shopName } = parseOrderHeaderFromRow(skuEl);

  return {
    packageId,
    packageCode,
    shopName,
    productCode: nameEl?.textContent?.trim() ?? '',
    quantity: Number.parseInt(qtyEl?.textContent?.trim() ?? '1', 10) || 1,
    priceText: priceEl?.textContent?.trim() ?? '',
    skuId: extractAttrValue(attrLines, 'SKUID'),
    productSkuId: extractAttrValue(attrLines, 'productSkuId'),
    variants: extractAttrValue(attrLines, 'Variants'),
    warehouse: extractAttrValue(attrLines, 'Warehouse'),
    imageUrl: imgEl?.src ?? '',
    isUnpaired: Boolean(
      skuEl.querySelector(DIANXIAOMI_SELECTORS.ORDER_SKU_UNPAIRED),
    ),
  };
}

/**
 * 扫描当前店小秘页面的路由模块与商品条目统计
 */
export function scanDianxiaomiPageMetrics(): DianxiaomiPageMetrics {
  const url = window.location.href;
  const isLoginView =
    url.includes('/index.htm') ||
    Boolean(document.querySelector(DIANXIAOMI_SELECTORS.LOGIN_PASSWORD_INPUT));
  const skuCount = document.querySelectorAll(
    DIANXIAOMI_SELECTORS.ORDER_SKU_ITEM,
  ).length;

  let routeLabel = '店小秘工作台';
  if (url.includes('/web/order/allocated/out') || url.includes('go=m10302')) {
    routeLabel = '已分配 · 缺货订单 (m10302)';
  } else if (url.includes('/web/order/paid') || url.includes('go=m100')) {
    routeLabel = '待审核 · 已付款订单 (m100)';
  } else if (url.includes('/web/order/')) {
    routeLabel = '订单管理列表';
  }

  return {
    url,
    routeLabel,
    skuCount,
    isLoginView,
  };
}
