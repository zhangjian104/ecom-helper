import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  PackagePlus,
  Search,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { DianxiaomiInventoryPairStep } from '../../types';
import { useSkuHoverActions } from './useSkuHoverActions';

function getPairStepLabel(step: DianxiaomiInventoryPairStep): string {
  switch (step) {
    case 'checking':
      return '查库存中...';
    case 'creating':
      return '建仓传图...';
    case 'pairing':
      return '配对SKU...';
    case 'error':
      return '配对失败';
    default:
      return '建仓配对';
  }
}

/**
 * 店小秘商品 Item 左侧单例悬浮操作容器
 * - 通过 fixed 视口坐标贴合当前 .order-sku 左边缘，彻底绕过 vxe-table overflow 裁剪
 * - 外层右侧设置 10px 透明内边距桥接区（pr-2.5），保证鼠标从商品移向按钮零断层可点击
 */
export function SkuHoverOverlay() {
  const {
    isVisible,
    position,
    skuItem,
    targetProductSku,
    panelBindProps,
    copyState,
    pairFeedback,
    copyProductSku,
    searchAllOrders,
    createInventoryAndPair,
  } = useSkuHoverActions();

  if (!isVisible || !position || !skuItem) {
    return null;
  }

  // 使用 left + translateX(-100%) 使容器右边缘零误差贴合商品左边缘（不受滚动条宽度影响）
  const leftPx = Math.round(position.anchorLeft);
  const topPx = Math.round(position.anchorTop + 4);
  const isCopied = copyState === 'copied';
  const isFailed = copyState === 'failed';

  const pairStep = pairFeedback.step;
  const isPairingBusy =
    pairStep === 'checking' ||
    pairStep === 'creating' ||
    pairStep === 'pairing';
  const isPairError = pairStep === 'error';
  // 仅在商品处于未配对状态（或当前正在建仓配对中 / 失败待重试）时展示，已建仓配对则隐藏按钮
  const showPairButton =
    Boolean(targetProductSku && skuItem.packageId) &&
    pairStep !== 'paired' &&
    (skuItem.isUnpaired || isPairingBusy || isPairError);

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

          {showPairButton && (
            <Button
              size="sm"
              variant={isPairError ? 'destructive' : 'outline'}
              disabled={isPairingBusy}
              title={
                isPairError
                  ? pairFeedback.message
                  : `未配对商品：一键检查库存、以原规格「${skuItem.variants || targetProductSku}」建仓传图并永久配对`
              }
              className={cn(
                'h-8 w-full gap-1.5 px-3 text-xs font-medium',
                !isPairError &&
                  'border-amber-400 bg-amber-500/10 text-amber-950 hover:bg-amber-500/20',
              )}
              onClick={() => void createInventoryAndPair()}
            >
              {isPairingBusy ? (
                <Loader2 className="size-3.5 animate-spin text-amber-600" />
              ) : isPairError ? (
                <AlertCircle className="size-3.5" />
              ) : (
                <PackagePlus className="size-3.5 text-amber-600" />
              )}
              <span>{getPairStepLabel(pairStep)}</span>
            </Button>
          )}
        </div>

        {targetProductSku && (
          <div
            className="max-w-[116px] truncate text-center font-mono text-[10px] text-muted-foreground"
            title={`产品 SKU: ${targetProductSku}`}
          >
            {targetProductSku}
          </div>
        )}
      </Card>
    </div>
  );
}
