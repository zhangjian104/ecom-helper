/**
 * 按帧轮询等待 DOM 条件成立
 */
export function waitForDomCondition(predicate: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (predicate()) {
        resolve();
      } else {
        requestAnimationFrame(check);
      }
    };
    check();
  });
}

const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
  HTMLInputElement.prototype,
  'value',
)!.set!;

/**
 * 向受控 input 写入值并触发冒泡 input 事件以同步前端框架状态
 */
export function setNativeInputValue(
  input: HTMLInputElement,
  value: string,
): void {
  nativeInputValueSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
