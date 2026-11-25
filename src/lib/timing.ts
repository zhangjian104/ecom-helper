/**
 * 带取消能力的防抖函数：在连续高频触发中仅延迟执行最后一次
 */
export interface DebouncedFn<Args extends unknown[]> {
  (...args: Args): void;
  cancel: () => void;
}

export function debounce<Args extends unknown[]>(
  fn: (...args: Args) => void,
  waitMs: number,
): DebouncedFn<Args> {
  let timerId: number | null = null;

  const debounced = (...args: Args) => {
    if (timerId !== null) {
      globalThis.clearTimeout(timerId);
    }
    timerId = globalThis.setTimeout(() => {
      timerId = null;
      fn(...args);
    }, waitMs) as unknown as number;
  };

  debounced.cancel = () => {
    if (timerId !== null) {
      globalThis.clearTimeout(timerId);
      timerId = null;
    }
  };

  return debounced;
}

/**
 * 基于 requestAnimationFrame 的帧节流函数：保证每帧最多计算一次布局位置
 */
export interface RafThrottledFn<Args extends unknown[]> {
  (...args: Args): void;
  cancel: () => void;
}

export function rafThrottle<Args extends unknown[]>(
  fn: (...args: Args) => void,
): RafThrottledFn<Args> {
  let rafId: number | null = null;
  let latestArgs: Args | null = null;

  const throttled = (...args: Args) => {
    latestArgs = args;
    if (rafId !== null) return;

    rafId = globalThis.requestAnimationFrame(() => {
      rafId = null;
      if (latestArgs) {
        fn(...latestArgs);
        latestArgs = null;
      }
    });
  };

  throttled.cancel = () => {
    if (rafId !== null) {
      globalThis.cancelAnimationFrame(rafId);
      rafId = null;
    }
    latestArgs = null;
  };

  return throttled;
}
