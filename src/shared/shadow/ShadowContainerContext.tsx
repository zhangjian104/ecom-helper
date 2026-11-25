import React, { createContext, useContext } from 'react';

// 向 Content Script 内部的 shadcn/ui Portal 组件（Dialog/Popover/Tooltip 等）提供 Shadow DOM 挂载点
const ShadowContainerContext = createContext<HTMLElement | null>(null);

export function ShadowContainerProvider({
  container,
  children,
}: {
  container: HTMLElement;
  children: React.ReactNode;
}) {
  return (
    <ShadowContainerContext.Provider value={container}>
      {children}
    </ShadowContainerContext.Provider>
  );
}

export function useShadowContainer(): HTMLElement | null {
  return useContext(ShadowContainerContext);
}
