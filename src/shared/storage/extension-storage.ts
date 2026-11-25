// 插件跨上下文共享存储契约（Popup / Content Script / Background 统一调用）

export interface ExtensionSettings {
  /** 是否显示店小秘页面右下角悬浮工作台 */
  xiong_floating_enabled: boolean;
  /** 是否启用店小秘商品左侧 Hover 快捷操作按钮 */
  xiong_sku_hover_enabled: boolean;
  /** 是否屏蔽店小秘订单商品头像 Hover 弹出的原版大图预览 */
  xiong_disable_avatar_zoom: boolean;
}

export type SettingKey = keyof ExtensionSettings;

export const DEFAULT_SETTINGS: ExtensionSettings = {
  xiong_floating_enabled: true,
  xiong_sku_hover_enabled: true,
  xiong_disable_avatar_zoom: true,
};

/**
 * 初始化未设置过的默认配置项
 */
export async function ensureDefaultSettings(): Promise<void> {
  const keys = Object.keys(DEFAULT_SETTINGS) as SettingKey[];
  const existing = await browser.storage.local.get(keys);
  const patch: Partial<ExtensionSettings> = {};

  for (const key of keys) {
    if (typeof existing[key] === 'undefined') {
      patch[key] = DEFAULT_SETTINGS[key];
    }
  }

  if (Object.keys(patch).length > 0) {
    await browser.storage.local.set(patch);
  }
}

/**
 * 读取指定配置项（自动回退默认值）
 */
export async function getSetting<K extends SettingKey>(
  key: K,
): Promise<ExtensionSettings[K]> {
  const res = await browser.storage.local.get(key);
  if (typeof res[key] === 'undefined') {
    return DEFAULT_SETTINGS[key];
  }
  return res[key] as ExtensionSettings[K];
}

/**
 * 写入指定配置项
 */
export async function setSetting<K extends SettingKey>(
  key: K,
  value: ExtensionSettings[K],
): Promise<void> {
  await browser.storage.local.set({ [key]: value });
}

/**
 * 订阅指定配置项的实时变更，返回取消订阅函数
 */
export function subscribeSetting<K extends SettingKey>(
  key: K,
  onChange: (value: ExtensionSettings[K]) => void,
): () => void {
  const listener = (
    changes: Record<string, { newValue?: unknown }>,
    areaName: string,
  ) => {
    if (areaName === 'local' && key in changes) {
      const nextVal = changes[key]?.newValue;
      onChange(
        typeof nextVal === 'undefined'
          ? DEFAULT_SETTINGS[key]
          : (nextVal as ExtensionSettings[K]),
      );
    }
  };

  browser.storage.onChanged.addListener(listener);
  return () => browser.storage.onChanged.removeListener(listener);
}
