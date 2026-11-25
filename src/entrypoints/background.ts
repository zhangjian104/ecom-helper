import { openOrFocusTab } from '@/services/tab-service';
import { registerRuntimeMessageHandlers } from '@/shared/messaging/protocol';
import { ensureDefaultSettings } from '@/shared/storage/extension-storage';

// 后台 Service Worker 入口：仅负责初始化默认配置与分发跨端消息
export default defineBackground(() => {
  browser.runtime.onInstalled.addListener(() => {
    void ensureDefaultSettings();
  });

  registerRuntimeMessageHandlers({
    OPEN_OR_FOCUS_TAB: async ({ url, matchSubstring }) =>
      openOrFocusTab(url, matchSubstring),
  });
});
