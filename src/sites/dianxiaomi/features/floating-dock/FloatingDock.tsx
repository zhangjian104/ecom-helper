import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  PackageCheck,
  RefreshCw,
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
import { useExtensionStorage } from '@/hooks/useExtensionStorage';
import { scanDianxiaomiPageMetrics } from '../../parsers/order-sku-parser';
import { DIANXIAOMI_URLS } from '../../selectors';
import type { DianxiaomiPageMetrics } from '../../types';

/**
 * 店小秘右下角悬浮工作台组件（支持收起为胶囊按钮）
 */
export function FloatingDock() {
  const [visible] = useExtensionStorage('xiong_floating_enabled');
  const [collapsed, setCollapsed] = useState(true);
  const [metrics, setMetrics] = useState<DianxiaomiPageMetrics>(() =>
    scanDianxiaomiPageMetrics(),
  );

  const refreshMetrics = () => {
    setMetrics(scanDianxiaomiPageMetrics());
  };

  useEffect(() => {
    if (!visible) return;
    refreshMetrics();
    const timer = window.setInterval(refreshMetrics, 2500);
    return () => window.clearInterval(timer);
  }, [visible]);

  if (!visible) return null;

  const logoUrl = browser.runtime.getURL('/logo.png');

  if (collapsed) {
    return (
      <div className="fixed right-5 bottom-5 z-[1000]">
        <Button
          variant="outline"
          className="h-10 gap-2 rounded-full border-amber-200 bg-background/95 pr-3.5 pl-2.5 shadow-lg backdrop-blur-xs hover:bg-amber-50/80"
          onClick={() => setCollapsed(false)}
        >
          <img
            src={logoUrl}
            alt="熊大电商助手"
            className="size-5 object-contain"
          />
          <span className="text-xs font-semibold text-foreground">
            熊大电商助手
          </span>
          <Badge variant="emerald" className="px-1.5 py-0 text-[10px]">
            {metrics.skuCount > 0 ? `${metrics.skuCount} 品` : '运行中'}
          </Badge>
        </Button>
      </div>
    );
  }

  return (
    <div className="fixed right-5 bottom-5 z-[1000] w-80">
      <Card className="gap-3 border-amber-200/80 bg-background/98 py-3.5 shadow-xl backdrop-blur-xs">
        <CardHeader className="px-4 pb-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex size-8 items-center justify-center rounded-lg border bg-amber-50/70 p-1">
                <img
                  src={logoUrl}
                  alt="XiongEcomHelper"
                  className="size-6 object-contain"
                />
              </div>
              <div>
                <CardTitle className="flex items-center gap-1.5 text-sm">
                  熊大电商助手
                  <Badge variant="emerald" className="px-1.5 py-0 text-[10px]">
                    已就绪
                  </Badge>
                </CardTitle>
                <CardDescription className="text-[11px]">
                  XiongEcomHelper
                </CardDescription>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground"
              title="收起面板"
              onClick={() => setCollapsed(true)}
            >
              <ChevronDown className="size-4" />
            </Button>
          </div>
        </CardHeader>

        <Separator />

        <CardContent className="space-y-2.5 px-4">
          <div className="space-y-1.5 rounded-lg border bg-muted/40 p-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">当前视图</span>
              <span className="font-medium text-foreground">
                {metrics.routeLabel}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">商品识别</span>
              {metrics.isLoginView ? (
                <Badge variant="amber">待登录店小秘账号</Badge>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                  <CheckCircle2 className="size-3.5" />
                  已识别 {metrics.skuCount} 个商品条目
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="default"
              size="sm"
              className="flex-1"
              onClick={refreshMetrics}
            >
              <RefreshCw className="size-3.5" />
              重新扫描
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => {
                if (!window.location.href.includes('go=m10302')) {
                  window.location.href = DIANXIAOMI_URLS.OUT_OF_STOCK_ORDERS;
                } else {
                  refreshMetrics();
                }
              }}
            >
              <PackageCheck className="size-3.5" />
              缺货页
            </Button>
          </div>

          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <Sparkles className="size-3 text-amber-500" />
            <span>悬停任意商品可在左侧触发快捷操作</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
