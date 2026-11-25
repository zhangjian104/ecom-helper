import { useCallback, useEffect, useState } from 'react';

import {
  DEFAULT_SETTINGS,
  getSetting,
  setSetting,
  subscribeSetting,
  type ExtensionSettings,
  type SettingKey,
} from '@/shared/storage/extension-storage';

/**
 * 响应式读写插件 Storage 配置的通用 Hook
 */
export function useExtensionStorage<K extends SettingKey>(
  key: K,
): [ExtensionSettings[K], (next: ExtensionSettings[K]) => Promise<void>] {
  const [value, setValue] = useState<ExtensionSettings[K]>(
    DEFAULT_SETTINGS[key],
  );

  useEffect(() => {
    let active = true;
    getSetting(key).then((initial) => {
      if (active) setValue(initial);
    });

    const unsubscribe = subscribeSetting(key, (updated) => {
      if (active) setValue(updated);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [key]);

  const updateValue = useCallback(
    async (next: ExtensionSettings[K]) => {
      setValue(next);
      await setSetting(key, next);
    },
    [key],
  );

  return [value, updateValue];
}
