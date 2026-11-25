import { DisableImagePreview } from './features/disable-image-preview/DisableImagePreview';
import { FloatingDock } from './features/floating-dock/FloatingDock';
import { SkuHoverOverlay } from './features/sku-hover-actions/SkuHoverOverlay';

/**
 * 店小秘站点注入根组件：统一编排并隔离挂载各独立业务特性
 */
export function DianxiaomiRoot() {
  return (
    <>
      <DisableImagePreview />
      <SkuHoverOverlay />
      <FloatingDock />
    </>
  );
}
