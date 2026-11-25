import { resolve } from 'node:path';
import { defineWebExtConfig } from 'wxt';

// 本地受控 Chrome 调试配置：固定用户数据目录保留登录态，并开启 30910 调试端口供 MCP 始终连接调试
export default defineWebExtConfig({
  startUrls: ['https://www.dianxiaomi.com/web/order/allocated/out?go=m10302'],
  chromiumProfile: resolve('.chrome-profile'),
  keepProfileChanges: true,
  chromiumArgs: ['--remote-debugging-port=30910'],
});
