# AGENTS.md — 熊大电商助手 (XiongEcomHelper) 开发指南

本文档为智能体（AI Coding Agents）与开发者提供本仓库的分层目录规范、组件库查询入口及浏览器扩展开发铁律。后续新增站点或功能前请严格遵循以下职责边界。

---

## 1. 项目概览

- **中文名称**：熊大电商助手
- **英文名称**：`XiongEcomHelper`（包名：`xiong-ecom-helper`）
- **核心场景**：面向店小秘 ERP（如缺货订单页 `https://www.dianxiaomi.com/web/order/allocated/out?go=m10302`、已付款页 `m100`）及跨境电商平台（Temu 等）的订单处理、页面增强与选品辅助浏览器插件（Manifest V3）。
- **包管理器**：统一使用 `pnpm`（禁止混用 `npm install` 或 `yarn`）。
- **受控调试环境**：本地通过 `web-ext.config.ts` 固定连接 `127.0.0.1:30910` 端口与 `.chrome-profile` 持久化登录目录。

---

## 2. 技术栈与 UI 组件库（必读）

- **扩展框架**：[WXT](https://wxt.dev/)（启用 `srcDir: 'src'`，`@wxt-dev/module-react`）
- **前端框架**：`React 19` + `TypeScript`
- **样式方案**：`Tailwind CSS v4`（通过 `@tailwindcss/vite` 挂载，全局主题位于 `src/assets/tailwind.css`）
- **React UI 组件库**：**shadcn/ui**
  - 官方主站（组件查询首选）：https://ui.shadcn.com/
  - 组件文档目录：https://ui.shadcn.com/docs/components
  - 智能体友好索引（LLM Context）：https://ui.shadcn.com/llms.txt
  - 图标库：`lucide-react`

### shadcn/ui 使用与扩展规范
1. 项目已配置标准 `components.json`（`new-york` 风格，`@/*` 指向 `./src/*`）。
2. 新增基础交互组件（如 `Dialog`、`Select`、`Popover`、`Tooltip`、`Input` 等）时：
   - 查询 https://ui.shadcn.com/ 获取标准结构与用法；
   - 或在仓库根目录运行 `pnpm dlx shadcn@latest add <component-name>` 自动生成到 `src/components/ui/`。
3. 严禁脱离设计系统手写粗糙的原生表单或硬编码色值，统一使用语义化主题 Token 与 `cn()` 工具函数。

---

## 3. 解耦目录架构与单向依赖规范

源码统一收敛在 `src/` 下，按职责划分为 **7 层**，依赖方向严格自上而下（`entrypoints` ➔ `sites` ➔ `hooks` / `shared` / `components/ui` ➔ `lib`）：

```text
/Volumes/eva/ecom
├── public/                             # 静态资源与多语言包（icon/, logo.png, _locales/）
├── src/
│   ├── entrypoints/                    # 【1. 接入层】WXT 薄壳入口（只做挂载注册，不写业务逻辑）
│   │   ├── background.ts               # Service Worker 入口：仅注册消息路由与默认配置初始化
│   │   ├── dianxiaomi.content.tsx      # 店小秘专属注入入口（按站点独立分包，后续可并列新增 temu.content.tsx）
│   │   └── popup/                      # 浏览器工具栏弹窗入口（index.html, main.tsx, App.tsx）
│   │
│   ├── sites/                          # 【2. 站点领域层】按目标电商平台物理隔离，站点间严禁交叉引用
│   │   └── dianxiaomi/                 # 店小秘模块
│   │       ├── DianxiaomiRoot.tsx      # 站点根容器：组合挂载各独立业务 feature
│   │       ├── selectors.ts            # 集中维护宿主 DOM 选择器与路由常量（宿主页面改版唯一修改处）
│   │       ├── types.ts                # 站点领域数据模型
│   │       ├── parsers/                # 纯函数 DOM 解析器（隔离脏 DOM，输出干净结构化数据）
│   │       └── features/               # 独立功能模块（如 sku-hover-actions/、floating-dock/）
│   │
│   ├── hooks/                          # 【3. 通用交互层】与具体站点无关的可复用 React Hooks
│   │   ├── useDomHoverTracker.ts       # 通用宿主 DOM 悬停追踪状态机（事件委托 + 防抖 + 浮层驻留锁）
│   │   ├── useAnchorPosition.ts        # 通用视口坐标跟随器（rAF 节流监听滚动与缩放）
│   │   └── useExtensionStorage.ts      # 响应式读写插件存储 Hook
│   │
│   ├── services/                       # 【4. 后台服务层】运行于 Background 的跨域请求与标签服务（不依赖 DOM/React）
│   │
│   ├── shared/                         # 【5. 跨端契约层】Popup / Content / Background 三端共享定义
│   │   ├── storage/                    # 存储键名、默认值与强类型读写订阅封装
│   │   ├── messaging/                  # 强类型跨端消息协议与分发器
│   │   └── shadow/                     # ShadowContainerContext（供 Portal 组件挂载进 Shadow DOM）
│   │
│   ├── components/ui/                  # 【6. 基础 UI 层】shadcn/ui 纯展示原子组件（零业务逻辑）
│   ├── lib/                            # 【7. 纯工具层】无副作用底层函数（utils.ts, timing.ts）
│   └── assets/tailwind.css             # Tailwind v4 主题与 Shadow DOM 像素隔离规则
```

### 模块边界三条红线
1. **React 组件禁止直接操作宿主 DOM**：`.tsx` 视图组件中严禁出现 `document.querySelector`，所有宿主网页解析必须收口到 `src/sites/<site>/parsers/` 与 `selectors.ts`。
2. **入口文件保持极简薄壳**：`src/entrypoints/*.content.tsx` 控制在 40 行以内，仅负责 `createShadowRootUi` 和包裹 `ShadowContainerProvider`。
3. **跨上下文状态禁裸调底层 API**：读写配置统一走 `src/shared/storage/`，跨端通信统一走 `src/shared/messaging/protocol.ts`。

---

## 4. 浏览器插件开发铁律（Content Script & MV3）

### 4.1 Shadow DOM 样式隔离与单位防污染
- 所有注入宿主网页的 UI 必须开启 `cssInjectionMode: 'ui'` 并通过 `createShadowRootUi` 渲染，严禁将全局 Tailwind 注入宿主 `<head>`。
- `src/assets/tailwind.css` 已在 `:host` 中将 `--spacing` 锁定为 `4px` 并显式声明 `px` 字号变量，防止宿主页面修改 `html { font-size }` 导致组件缩放异常，修改样式时**切勿删除 `:host` 块**。
- 当目标元素位于 `overflow: hidden/auto` 表格（如 `vxe-table`）内部时，超出单元格的悬浮操作容器应在 Shadow DOM 内采用**单例 `position: fixed` + `useAnchorPosition` 视口坐标跟随**，避免被宿主滚动容器裁剪。

### 4.2 Shadow DOM 内的 Radix Portal 挂载点
- 在 Content Script 中使用 `Dialog`、`Sheet`、`Popover`、`DropdownMenu`、`Select`、`Tooltip` 等带 Portal 的 `shadcn/ui` 组件时，必须通过 `useShadowContainer()` 获取 Shadow 容器节点，并传入 `container={shadowContainer}`，否则浮层会挂到外层 `document.body` 丢失全部样式。

### 4.3 扩展静态资源引用
- 在 **Content Script** 中引用 `public/` 下的静态资源必须使用 `browser.runtime.getURL('/logo.png')`，并在 `wxt.config.ts` 的 `manifest.web_accessible_resources` 中声明。

---

## 5. 代码风格与常用命令

- **注释语言**：统一使用**中文注释**说明业务意图与边界处理。
- **路径导入**：统一使用 `@/*` 别名（映射至 `src/*`）。
- **常用脚本**：
  - `pnpm dev`：启动热更新开发服务并连接受控 Chrome
  - `pnpm compile`：执行 `wxt prepare` 后的 TypeScript 严格类型检查
  - `pnpm build`：生成生产环境扩展包（`.output/chrome-mv3`）
  - `pnpm zip`：打包可发布 `.zip` 归档
