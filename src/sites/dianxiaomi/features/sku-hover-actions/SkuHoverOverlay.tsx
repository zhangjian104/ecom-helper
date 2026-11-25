import { AlertCircle, Check, Copy, Search } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useSkuHoverActions } from './useSkuHoverActions';

/**
 * 店小秘商品 Item 左侧单例悬浮操作容器
 * - 通过 fixed 视口坐标贴合当前 .order-sku 左边缘，彻底绕过 vxe-table overflow 裁剪
 * - 外层右侧设置 10px 透明内边距桥接区（pr-2.5），保证鼠标从商品移向按钮零断层可点击
 */
export function SkuHoverOverlay() {
  const {
    isVisible,
    position,
    targetProductSku,
    panelBindProps,
    copyState,
    copyProductSku,
    searchAllOrders,
  } = useSkuHoverActions();

  if (!isVisible || !position) {
    return null;
  }

  // 使用 left + translateX(-100%) 使容器右边缘零误差贴合商品左边缘（不受滚动条宽度影响）
  const leftPx = Math.round(position.anchorLeft);
  const topPx = Math.round(position.anchorTop + 4);
  const isCopied = copyState === 'copied';
  const isFailed = copyState === 'failed';

  return (
    <div
      data-xiong-sku-hover-overlay=""
      style={{
        position: 'fixed',
        top: `${topPx}px`,
        left: `${leftPx}px`,
        transform: 'translateX(-100%)',
        zIndex: 1000,
      }}
      className="pr-2.5 py-1 select-none"
      onPointerEnter={panelBindProps.onPointerEnter}
      onPointerLeave={panelBindProps.onPointerLeave}
    >
      <Card className="gap-1.5 rounded-lg border-amber-200/90 bg-background/98 p-2 shadow-md backdrop-blur-xs transition-shadow hover:shadow-lg">
        <div className="flex flex-col gap-1.5">
          <Button
            size="sm"
            variant={isCopied ? 'secondary' : isFailed ? 'destructive' : 'default'}
            disabled={!targetProductSku}
            className="h-8 w-full gap-1.5 px-3 text-xs font-medium"
            onClick={() => void copyProductSku()}
          >
            {isCopied ? (
              <>
                <Check className="size-3.5 text-emerald-600" />
                <span>已复制</span>
              </>
            ) : isFailed ? (
              <>
                <AlertCircle className="size-3.5" />
                <span>复制失败</span>
              </>
            ) : (
              <>
                <Copy className="size-3.5 text-amber-400" />
                <span>复制 SKU</span>
              </>
            )}
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={!targetProductSku}
            className="h-8 w-full gap-1.5 px-3 text-xs font-medium"
            onClick={() => void searchAllOrders()}
          >
            <Search className="size-3.5 text-amber-600" />
            <span>查询全部</span>
          </Button>
        </div>

        {targetProductSku && (
          <div
            className="max-w-[108px] truncate text-center font-mono text-[10px] text-muted-foreground"
            title={`产品 SKU: ${targetProductSku}`}
          >
            {targetProductSku}
          </div>
        )}
      </Card>
    </div>
  );
}
