// 后台标签页管理服务（仅运行在 Background 上下文，不依赖 DOM）

/**
 * 查找已打开的匹配标签页并激活，若不存在则新建标签页
 */
export async function openOrFocusTab(
  url: string,
  matchSubstring?: string,
): Promise<{ ok: boolean; tabId?: number }> {
  const tabs = await browser.tabs.query({ currentWindow: true });
  const needle = matchSubstring ?? url;
  const matched = tabs.find((tab) => tab.url?.includes(needle));

  if (matched?.id) {
    await browser.tabs.update(matched.id, { active: true });
    return { ok: true, tabId: matched.id };
  }

  const created = await browser.tabs.create({ url });
  return { ok: true, tabId: created.id };
}
