import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { useAnchorPosition } from '@/hooks/useAnchorPosition';
import { useDomHoverTracker } from '@/hooks/useDomHoverTracker';
import { useExtensionStorage } from '@/hooks/useExtensionStorage';
import { copyTextToClipboard } from '@/lib/clipboard';
import { ensureInventoryAndPairOrderSku } from '../../actions/inventory-pair-action';
import { searchInAllOrders } from '../../actions/order-search-action';
import { parseOrderSkuElement } from '../../parsers/order-sku-parser';
import { DIANXIAOMI_SELECTORS } from '../../selectors';
import type {
  DianxiaomiInventoryPairStep,
  DianxiaomiOrderSkuItem,
} from '../../types';

export type CopyFeedbackState = 'idle' | 'copied' | 'failed';

export interface SkuPairFeedback {
  step: DianxiaomiInventoryPairStep;
  message: string;
}

const IDLE_PAIR_FEEDBACK: SkuPairFeedback = {
  step: 'idle',
  message: '',
};

/**
 * 店小秘商品左侧悬停操作业务编排 Hook：连接通用悬停追踪、视口定位、商品解析、复制、查单与一键建仓配对能力
 */
export function useSkuHoverActions() {
  const [enabled] = useExtensionStorage('xiong_sku_hover_enabled');
  const [copyState, setCopyState] = useState<CopyFeedbackState>('idle');
  const [pairMap, setPairMap] = useState<Record<string, SkuPairFeedback>>({});
  const feedbackTimerRef = useRef<number | null>(null);
  const inFlightSkusRef = useRef<Set<string>>(new Set());

  const { activeElement, panelBindProps, dismiss } = useDomHoverTracker({
    selector: DIANXIAOMI_SELECTORS.ORDER_SKU_ITEM,
    enabled,
    showDelayMs: 70,
    hideDelayMs: 160,
  });

  const position = useAnchorPosition(activeElement, {
    topClipOffset: 48,
  });

  // 当悬停目标或配对状态变化时解析当前商品的结构化业务字段
  const skuItem = useMemo<DianxiaomiOrderSkuItem | null>(() => {
    if (!activeElement) return null;
    return parseOrderSkuElement(activeElement);
  }, [activeElement, pairMap]);

  // 提取目标产品 SKU（优先蓝色主标题编码，兜底 productSkuId）
  const targetProductSku = useMemo(() => {
    if (!skuItem) return '';
    return (skuItem.productCode || skuItem.productSkuId).trim();
  }, [skuItem]);

  const pairFeedback = useMemo<SkuPairFeedback>(() => {
    if (!targetProductSku) return IDLE_PAIR_FEEDBACK;
    return pairMap[targetProductSku] ?? IDLE_PAIR_FEEDBACK;
  }, [pairMap, targetProductSku]);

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

  const createInventoryAndPair = useCallback(async () => {
    if (!skuItem || !targetProductSku) return;
    if (inFlightSkusRef.current.has(targetProductSku)) return;

    inFlightSkusRef.current.add(targetProductSku);
    const updateStep = (step: DianxiaomiInventoryPairStep, message = '') => {
      setPairMap((prev) => ({
        ...prev,
        [targetProductSku]: { step, message },
      }));
    };

    try {
      const outcome = await ensureInventoryAndPairOrderSku(skuItem, {
        onStepChange: (step) => updateStep(step),
      });
      updateStep('paired', outcome.summary);
    } catch (error) {
      const errMsg =
        error instanceof Error ? error.message : '建仓配对异常，请重试';
      updateStep('error', errMsg);
    } finally {
      inFlightSkusRef.current.delete(targetProductSku);
    }
  }, [skuItem, targetProductSku]);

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
    pairFeedback,
    copyProductSku,
    searchAllOrders,
    createInventoryAndPair,
    dismiss,
  };
}
