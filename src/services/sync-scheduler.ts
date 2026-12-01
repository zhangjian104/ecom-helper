import { run1688OrderSync } from '@/services/1688-order-sync-service';
import {
  getSetting,
  subscribeSetting,
} from '@/shared/storage/extension-storage';

// 1688 订单定时调度器：基于 MV3 chrome.alarms 唤醒，避免 Service Worker 休眠失效

export const ORDER_SYNC_ALARM_NAME = 'xiong-1688-order-sync';

/**
 * 根据存储配置同步注册或清理定时闹钟
 */
export async function syncOrderAlarmSchedule(): Promise<void> {
  const enabled = await getSetting('xiong_1688_sync_enabled');
  if (!enabled) {
    await browser.alarms.clear(ORDER_SYNC_ALARM_NAME);
    return;
  }

  const rawInterval = await getSetting('xiong_1688_sync_interval_minutes');
  const periodInMinutes = Math.max(1, Number(rawInterval) || 15);

  const existing = await browser.alarms.get(ORDER_SYNC_ALARM_NAME);
  if (existing && existing.periodInMinutes === periodInMinutes) {
    return;
  }

  await browser.alarms.clear(ORDER_SYNC_ALARM_NAME);
  await browser.alarms.create(ORDER_SYNC_ALARM_NAME, {
    delayInMinutes: periodInMinutes,
    periodInMinutes,
  });
}

/**
 * 在 Background 顶层注册闹钟监听与配置变更订阅
 */
export function registerOrderSyncScheduler(): void {
  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== ORDER_SYNC_ALARM_NAME) return;
    void (async () => {
      const enabled = await getSetting('xiong_1688_sync_enabled');
      if (!enabled) return;
      await run1688OrderSync('incremental');
    })();
  });

  subscribeSetting('xiong_1688_sync_enabled', () => {
    void syncOrderAlarmSchedule();
  });

  subscribeSetting('xiong_1688_sync_interval_minutes', () => {
    void syncOrderAlarmSchedule();
  });
}
