import React from 'react';
import ReactDOM from 'react-dom/client';

import '@/assets/tailwind.css';
import { ShadowContainerProvider } from '@/shared/shadow/ShadowContainerContext';
import { DianxiaomiRoot } from '@/sites/dianxiaomi/DianxiaomiRoot';

// 店小秘专属 Content Script 薄壳入口（仅负责 Shadow DOM 隔离挂载，不含业务逻辑）
export default defineContentScript({
  matches: ['*://*.dianxiaomi.com/*'],
  cssInjectionMode: 'ui',
  async main(ctx) {
    const ui = await createShadowRootUi(ctx, {
      name: 'xiong-ecom-helper-ui',
      position: 'inline',
      anchor: 'body',
      append: 'last',
      onMount: (container) => {
        const mountEl = document.createElement('div');
        container.append(mountEl);
        const root = ReactDOM.createRoot(mountEl);
        root.render(
          <React.StrictMode>
            <ShadowContainerProvider container={container}>
              <DianxiaomiRoot />
            </ShadowContainerProvider>
          </React.StrictMode>,
        );
        return root;
      },
      onRemove: (root) => {
        root?.unmount();
      },
    });

    ui.mount();
  },
});
