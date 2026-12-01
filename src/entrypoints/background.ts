import {
  checkLocalServerHealth,
  run1688OrderSync,
} from '@/services/1688-order-sync-service';
import {
  registerOrderSyncScheduler,
  syncOrderAlarmSchedule,
} from '@/services/sync-scheduler';
import { openOrFocusTab } from '@/services/tab-service';
import { registerRuntimeMessageHandlers } from '@/shared/messaging/protocol';
import { ensureDefaultSettings } from '@/shared/storage/extension-storage';

// 后台 Service Worker 入口：仅负责初始化配置、定时调度器与分发跨端消息
export default defineBackground(() => {
  const bootstrap = async () => {
    await ensureDefaultSettings();
    await syncOrderAlarmSchedule();
  };

  browser.runtime.onInstalled.addListener(() => {
    void bootstrap();
  });

  browser.runtime.onStartup.addListener(() => {
    void bootstrap();
  });

  // Service Worker 每次被唤醒时确保调度与消息监听就绪
  void bootstrap();
  registerOrderSyncScheduler();

  registerRuntimeMessageHandlers({
    OPEN_OR_FOCUS_TAB: async ({ url, matchSubstring }) =>
      openOrFocusTab(url, matchSubstring),
    SYNC_1688_ORDERS_NOW: async ({ mode }) => {
      const state = await run1688OrderSync(mode ?? 'incremental');
      return {
        ok: state.status !== 'error',
        state,
        error: state.lastError,
      };
    },
    CHECK_LOCAL_SERVER: async () => checkLocalServerHealth(),
  });
});
