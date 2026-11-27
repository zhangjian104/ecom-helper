import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  ImageOff,
  Layers,
  MousePointerClick,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { useExtensionStorage } from '@/hooks/useExtensionStorage';
import { sendRuntimeMessage } from '@/shared/messaging/protocol';
import { DIANXIAOMI_URLS } from '@/sites/dianxiaomi/selectors';

// 浏览器工具栏 Popup 控制面板
export default function App() {
  const [skuHoverEnabled, setSkuHoverEnabled] = useExtensionStorage(
    'xiong_sku_hover_enabled',
  );
  const [disableAvatarZoom, setDisableAvatarZoom] = useExtensionStorage(
    'xiong_disable_avatar_zoom',
  );
  const [floatingEnabled, setFloatingEnabled] = useExtensionStorage(
    'xiong_floating_enabled',
  );
  const [activeUrl, setActiveUrl] = useState<string>('');
  const version = browser.runtime.getManifest().version;

  useEffect(() => {
    browser.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
      setActiveUrl(tabs[0]?.url ?? '');
    });
  }, []);

  const isDianxiaomi = activeUrl.includes('dianxiaomi.com');
  const isOutOfStockPage =
    isDianxiaomi && activeUrl.includes('/web/order/allocated/out');

  const handleOpenTarget = async (url: string, matchSubstring: string) => {
    await sendRuntimeMessage('OPEN_OR_FOCUS_TAB', { url, matchSubstring });
    window.close();
  };

  return (
    <div className="w-[348px] bg-background p-3.5 select-none">
      {/* 顶部品牌区 */}
      <div className="flex items-center justify-between gap-3 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-10 items-center justify-center rounded-xl border bg-amber-50/60 p-1 shadow-xs">
            <img
              src="/logo.png"
              alt="熊大电商助手"
              className="size-8 object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm font-bold tracking-tight text-foreground">
                熊大电商助手
              </h1>
              <Badge variant="amber" className="px-1.5 py-0 text-[10px]">
                v{version}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground">
              XiongEcomHelper · 跨境电商效率中枢
            </p>
          </div>
        </div>
      </div>

      <Separator className="mb-3" />

      {/* 当前站点上下文卡片 */}
      <Card className="mb-3 gap-2 py-3">
        <CardHeader className="px-3.5 pb-0">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-1.5 text-xs">
              <Layers className="size-3.5 text-amber-600" />
              当前站点识别
            </CardTitle>
            {isDianxiaomi ? (
              <Badge variant="emerald">
                <CheckCircle2 className="size-3" />
                已连接店小秘
              </Badge>
            ) : (
              <Badge variant="secondary">待进入目标站点</Badge>
            )}
          </div>
          <CardDescription className="pt-0.5">
            {isOutOfStockPage
              ? '当前位于：店小秘 · 缺货订单列表页 (m10302)'
              : isDianxiaomi
                ? '当前位于：店小秘 ERP 站点'
                : '支持店小秘订单商品快捷悬停增强'}
          </CardDescription>
        </CardHeader>
      </Card>

      {/* 特性开关区 */}
      <Card className="mb-3 gap-2.5 py-3">
        <CardContent className="space-y-3 px-3.5">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <MousePointerClick className="size-3.5 text-amber-600" />
                商品左侧 Hover 快捷按钮
              </div>
              <p className="text-[11px] text-muted-foreground">
                悬停订单商品时在左侧展示快捷操作容器
              </p>
            </div>
            <Switch
              checked={skuHoverEnabled}
              onCheckedChange={setSkuHoverEnabled}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <ImageOff className="size-3.5 text-amber-600" />
                屏蔽商品头像大图预览
              </div>
              <p className="text-[11px] text-muted-foreground">
                悬停商品缩略图时不弹出原版找货源大图框
              </p>
            </div>
            <Switch
              checked={disableAvatarZoom}
              onCheckedChange={setDisableAvatarZoom}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-xs font-medium">
                <Sparkles className="size-3.5 text-amber-500" />
                右下角悬浮工作台
              </div>
              <p className="text-[11px] text-muted-foreground">
                在店小秘页面右下角显示状态胶囊按钮
              </p>
            </div>
            <Switch
              checked={floatingEnabled}
              onCheckedChange={setFloatingEnabled}
            />
          </div>
        </CardContent>
      </Card>

      {/* 快捷导航区 */}
      <div className="grid grid-cols-2 gap-2">
        <Button
          size="sm"
          onClick={() =>
            handleOpenTarget(
              DIANXIAOMI_URLS.OUT_OF_STOCK_ORDERS,
              'dianxiaomi.com/web/order/allocated/out',
            )
          }
        >
          <ShoppingBag className="size-3.5" />
          缺货订单 (m10302)
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            handleOpenTarget(
              DIANXIAOMI_URLS.PAID_ORDERS,
              'dianxiaomi.com/web/order/paid',
            )
          }
        >
          待审核 (m100)
          <ExternalLink className="ml-auto size-3 opacity-70" />
        </Button>
      </div>
    </div>
  );
}
