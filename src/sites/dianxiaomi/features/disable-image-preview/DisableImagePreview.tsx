import { useEffect } from 'react';

import { useExtensionStorage } from '@/hooks/useExtensionStorage';
import { DIANXIAOMI_SELECTORS } from '../../selectors';

const SUPPRESS_STYLE_ID = 'xiong-disable-dianxiaomi-avatar-zoom';

/**
 * 屏蔽店小秘订单列表商品头像 Hover 原生大图预览
 * - 第一重（源头阻断）：捕获阶段拦截缩略图区域的 mouseenter / mouseover，避免触发 Vue Popover 挂载与大图加载，且不影响 pointerover 触发左侧复制按钮
 * - 第二重（样式兜底）：精确隐藏 .ant-popover.common-source-image-popover 专属浮窗，不影响页面其他正常气泡提示
 */
export function useDisableImagePreview(): void {
  const [enabled] = useExtensionStorage('xiong_disable_avatar_zoom');

  useEffect(() => {
    if (!enabled) {
      return;
    }

    // 1. 注入专属兜底隐藏样式
    let styleEl = document.getElementById(
      SUPPRESS_STYLE_ID,
    ) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = SUPPRESS_STYLE_ID;
      styleEl.textContent = `${DIANXIAOMI_SELECTORS.NATIVE_IMAGE_ZOOM_POPOVER} { display: none !important; pointer-events: none !important; }`;
      (document.head ?? document.documentElement).appendChild(styleEl);
    }

    // 2. 捕获阶段阻断缩略图区域的鼠标悬停事件向 Ant Design Popover 传递
    const blockAvatarMouseHover = (event: MouseEvent) => {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest(DIANXIAOMI_SELECTORS.ORDER_SKU_AVATAR_WRAPPER)
      ) {
        event.stopPropagation();
      }
    };

    document.addEventListener('mouseenter', blockAvatarMouseHover, true);
    document.addEventListener('mouseover', blockAvatarMouseHover, true);

    return () => {
      document.removeEventListener('mouseenter', blockAvatarMouseHover, true);
      document.removeEventListener('mouseover', blockAvatarMouseHover, true);
      styleEl?.remove();
    };
  }, [enabled]);
}

export function DisableImagePreview() {
  useDisableImagePreview();
  return null;
}
