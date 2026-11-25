import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAnchorPosition } from '@/hooks/useAnchorPosition';
import { useDomHoverTracker } from '@/hooks/useDomHoverTracker';
import { useExtensionStorage } from '@/hooks/useExtensionStorage';
import { copyTextToClipboard } from '@/lib/clipboard';
import { searchInAllOrders } from '../../actions/order-search-action';
import { parseOrderSkuElement } from '../../parsers/order-sku-parser';
import { DIANXIAOMI_SELECTORS } from '../../selectors';
import type { DianxiaomiOrderSkuItem } from '../../types';

export type CopyFeedbackState = 'idle' | 'copied' | 'failed';

/**
 * 店小秘商品左侧悬停操作业务编排 Hook：连接通用悬停追踪、视口定位、商品解析与复制 SKU 能力
 */
export function useSkuHoverActions() {
  const [enabled] = useExtensionStorage('xiong_sku_hover_enabled');
  const [copyState, setCopyState] = useState<CopyFeedbackState>('idle');
  const feedbackTimerRef = useRef<number | null>(null);

  const { activeElement, panelBindProps, dismiss } = useDomHoverTracker({
    selector: DIANXIAOMI_SELECTORS.ORDER_SKU_ITEM,
    enabled,
    showDelayMs: 70,
    hideDelayMs: 160,
  });

  const position = useAnchorPosition(activeElement, {
    topClipOffset: 48,
  });

  // 当悬停目标切换时解析当前商品的结构化业务字段
  const skuItem = useMemo<DianxiaomiOrderSkuItem | null>(() => {
    if (!activeElement) return null;
    return parseOrderSkuElement(activeElement);
  }, [activeElement]);

  // 提取目标产品 SKU（优先蓝色主标题编码，兜底 productSkuId）
  const targetProductSku = useMemo(() => {
    if (!skuItem) return '';
    return (skuItem.productCode || skuItem.productSkuId).trim();
  }, [skuItem]);

  // 切换不同商品时重置上次复制状态反馈
  useEffect(() => {
    setCopyState('idle');
  }, [activeElement]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const copyProductSku = useCallback(async () => {
    if (!targetProductSku) {
      setCopyState('failed');
      return;
    }

    const ok = await copyTextToClipboard(targetProductSku);
    setCopyState(ok ? 'copied' : 'failed');

    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setCopyState('idle');
    }, 1600);
  }, [targetProductSku]);

  const searchAllOrders = useCallback(async () => {
    dismiss();
    await searchInAllOrders({
      field: '平台SKU',
      keyword: targetProductSku,
    });
  }, [dismiss, targetProductSku]);

  const isVisible = Boolean(
    enabled && activeElement && skuItem && position?.inViewport,
  );

  return {
    isVisible,
    position,
    skuItem,
    targetProductSku,
    panelBindProps,
    copyState,
    copyProductSku,
    searchAllOrders,
    dismiss,
  };
}
