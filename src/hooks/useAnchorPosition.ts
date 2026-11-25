import { useEffect, useLayoutEffect, useState } from 'react';

import { rafThrottle } from '@/lib/timing';

export interface AnchorBoxPosition {
  /** 目标元素左边缘在视口中的 X 坐标 */
  anchorLeft: number;
  /** 目标元素顶边在视口中的 Y 坐标 */
  anchorTop: number;
  /** 目标元素宽度 */
  anchorWidth: number;
  /** 目标元素高度 */
  anchorHeight: number;
  /** 当前视口宽度（用于计算 right 定位） */
  viewportWidth: number;
  /** 目标元素是否仍在可视区域内且挂载在 DOM 树中 */
  inViewport: boolean;
}

export interface UseAnchorPositionOptions {
  /** 顶部安全遮挡阈值（像素） */
  topClipOffset?: number;
}

const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * 追踪宿主 DOM 锚点元素的实时视口坐标（使用 requestAnimationFrame 节流滚动与缩放事件）
 */
export function useAnchorPosition(
  anchorEl: HTMLElement | null,
  options: UseAnchorPositionOptions = {},
): AnchorBoxPosition | null {
  const { topClipOffset = 48 } = options;
  const [position, setPosition] = useState<AnchorBoxPosition | null>(null);

  useIsomorphicLayoutEffect(() => {
    if (!anchorEl) {
      setPosition(null);
      return;
    }

    const measure = () => {
      if (!anchorEl.isConnected) {
        setPosition(null);
        return;
      }

      const rect = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      // 判断目标商品是否已滚出可视区域或尺寸为 0（如切换 Tab 隐藏）
      const isVisibleSize = rect.width > 0 && rect.height > 0;
      const inViewport =
        isVisibleSize &&
        rect.bottom > topClipOffset + 20 &&
        rect.top < vh - 20 &&
        rect.left > 40;

      setPosition((prev) => {
        if (
          prev &&
          prev.anchorLeft === rect.left &&
          prev.anchorTop === rect.top &&
          prev.anchorWidth === rect.width &&
          prev.anchorHeight === rect.height &&
          prev.viewportWidth === vw &&
          prev.inViewport === inViewport
        ) {
          return prev;
        }
        return {
          anchorLeft: rect.left,
          anchorTop: rect.top,
          anchorWidth: rect.width,
          anchorHeight: rect.height,
          viewportWidth: vw,
          inViewport,
        };
      });
    };

    // 首帧同步测量，杜绝浮层从 (0, 0) 跳变
    measure();

    const throttledMeasure = rafThrottle(measure);

    // capture: true 可捕获页面内任意局部滚动容器（如 vxe-table--body-wrapper）的滚动
    window.addEventListener('scroll', throttledMeasure, {
      capture: true,
      passive: true,
    });
    window.addEventListener('resize', throttledMeasure, {
      passive: true,
    });

    return () => {
      window.removeEventListener('scroll', throttledMeasure, {
        capture: true,
      });
      window.removeEventListener('resize', throttledMeasure);
      throttledMeasure.cancel();
    };
  }, [anchorEl, topClipOffset]);

  return position;
}
