import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { debounce } from '@/lib/timing';

export interface UseDomHoverTrackerOptions {
  /** 目标宿主网页元素的 CSS 选择器（如 '.order-sku'） */
  selector: string;
  /** 是否启用追踪监听 */
  enabled?: boolean;
  /** 鼠标停留在目标元素上触发显示的防抖延迟（毫秒），避免快速扫过列表时闪烁 */
  showDelayMs?: number;
  /** 鼠标离开目标元素后延迟隐藏的宽限时间（毫秒），保障平滑移入左侧浮层点击 */
  hideDelayMs?: number;
  /** 插件自身的 Shadow Host 标签名，防止事件冒泡跨越 Shadow 边界重定向时误判离开 */
  ignoreHostTagName?: string;
}

export interface HoverPanelBindProps {
  onPointerEnter: () => void;
  onPointerLeave: (e: React.PointerEvent) => void;
}

export interface UseDomHoverTrackerResult {
  /** 当前激活悬停的宿主 DOM 元素 */
  activeElement: HTMLElement | null;
  /** 绑定到悬浮容器根节点上的指针事件属性（用于驻留锁） */
  panelBindProps: HoverPanelBindProps;
  /** 手动关闭当前悬浮态 */
  dismiss: () => void;
}

/**
 * 通用宿主 DOM 悬停追踪状态机（事件委托 + 防抖 + 浮层跨间隙驻留锁）
 */
export function useDomHoverTracker({
  selector,
  enabled = true,
  showDelayMs = 70,
  hideDelayMs = 160,
  ignoreHostTagName = 'XIONG-ECOM-HELPER-UI',
}: UseDomHoverTrackerOptions): UseDomHoverTrackerResult {
  const [activeElement, setActiveElement] = useState<HTMLElement | null>(null);

  const activeElRef = useRef<HTMLElement | null>(null);
  const candidateElRef = useRef<HTMLElement | null>(null);
  const isInsidePanelRef = useRef(false);

  const commitActive = useCallback((el: HTMLElement | null) => {
    activeElRef.current = el;
    setActiveElement(el);
  }, []);

  const scheduleShow = useMemo(
    () =>
      debounce((targetEl: HTMLElement) => {
        if (targetEl.isConnected) {
          commitActive(targetEl);
        }
      }, showDelayMs),
    [commitActive, showDelayMs],
  );

  const scheduleHide = useMemo(
    () =>
      debounce(() => {
        if (!isInsidePanelRef.current) {
          candidateElRef.current = null;
          commitActive(null);
        }
      }, hideDelayMs),
    [commitActive, hideDelayMs],
  );

  const dismiss = useCallback(() => {
    scheduleShow.cancel();
    scheduleHide.cancel();
    isInsidePanelRef.current = false;
    candidateElRef.current = null;
    commitActive(null);
  }, [commitActive, scheduleHide, scheduleShow]);

  useEffect(() => {
    if (!enabled) {
      dismiss();
      return;
    }

    const handlePointerOver = (event: PointerEvent) => {
      // 当鼠标正在悬浮按钮面板内部活动时，直接保持当前锁定目标
      if (isInsidePanelRef.current) {
        return;
      }

      const rawTarget = event.target;
      if (!(rawTarget instanceof Element)) {
        return;
      }

      // 事件跨越 Shadow DOM 冒泡到外层 document 时 target 会重定向为宿主自定义元素，交由面板自身事件接管
      if (rawTarget.tagName.toUpperCase() === ignoreHostTagName) {
        return;
      }

      const matched = rawTarget.closest<HTMLElement>(selector);

      // 在同一个目标元素内部的子节点之间移动：短路跳过，避免重复触发防抖
      if (matched && matched === candidateElRef.current) {
        scheduleHide.cancel();
        return;
      }

      if (matched) {
        candidateElRef.current = matched;
        scheduleHide.cancel();
        // 若已有浮层正在展示且切换到相邻商品，直接或短防抖切换；首次进入走标准防抖防扫屏闪烁
        scheduleShow(matched);
      } else if (activeElRef.current || candidateElRef.current) {
        candidateElRef.current = null;
        scheduleShow.cancel();
        scheduleHide();
      }
    };

    const handleDocLeave = () => {
      if (!isInsidePanelRef.current) {
        scheduleShow.cancel();
        scheduleHide();
      }
    };

    document.addEventListener('pointerover', handlePointerOver, {
      passive: true,
    });
    document.documentElement.addEventListener('pointerleave', handleDocLeave, {
      passive: true,
    });

    return () => {
      document.removeEventListener('pointerover', handlePointerOver);
      document.documentElement.removeEventListener(
        'pointerleave',
        handleDocLeave,
      );
      scheduleShow.cancel();
      scheduleHide.cancel();
    };
  }, [
    dismiss,
    enabled,
    ignoreHostTagName,
    scheduleHide,
    scheduleShow,
    selector,
  ]);

  const panelBindProps = useMemo<HoverPanelBindProps>(
    () => ({
      onPointerEnter: () => {
        isInsidePanelRef.current = true;
        scheduleHide.cancel();
      },
      onPointerLeave: (event: React.PointerEvent) => {
        isInsidePanelRef.current = false;
        // 检查指针离开面板后是否直接回到了原商品节点上
        const nextTarget = document.elementFromPoint(
          event.clientX,
          event.clientY,
        );
        const backToSku = nextTarget?.closest<HTMLElement>(selector) ?? null;

        if (backToSku && backToSku === activeElRef.current) {
          candidateElRef.current = backToSku;
          scheduleHide.cancel();
          return;
        }

        if (backToSku) {
          candidateElRef.current = backToSku;
          commitActive(backToSku);
          return;
        }

        scheduleHide();
      },
    }),
    [commitActive, scheduleHide, selector],
  );

  return {
    activeElement,
    panelBindProps,
    dismiss,
  };
}
