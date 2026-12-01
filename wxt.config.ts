import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// WXT 核心配置：启用 src/ 源码目录、React 模块与 Tailwind CSS v4
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: '__MSG_extName__',
    short_name: 'XiongEcomHelper',
    description: '__MSG_extDescription__',
    default_locale: 'zh_CN',
    permissions: ['storage', 'activeTab', 'tabs', 'cookies', 'alarms', 'scripting'],
    host_permissions: [
      '*://*.dianxiaomi.com/*',
      '*://*.temu.com/*',
      '*://*.1688.com/*',
      'http://127.0.0.1/*',
    ],
    web_accessible_resources: [
      {
        resources: ['logo.png', 'icon/*.png'],
        matches: ['<all_urls>'],
      },
    ],
  },
});
