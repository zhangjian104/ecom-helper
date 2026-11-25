# 单文件 Spec：商品左侧 Hover「查询全部」订单功能（路径 B）

## 1. 功能目标与交互定义

在店小秘订单列表页悬停任意商品（`.order-sku`）弹出的左侧操作卡片中，于「复制 SKU」按钮正下方新增 **「查询全部」** 按钮。点击该按钮后，在**当前标签页无刷新（SPA）**完成以下动作：

1. 立即收起当前商品左侧悬浮面板；
2. 若当前不在「全部订单」路由（`/web/order/all`），触发左侧菜单 `a.orderAll` 完成 Vue Router 路由切换，并等待新页面的搜索表单节点挂载替换旧表单；
3. 若右上角模式切换未处于「搜索」态，点击「搜索」切换项并等待 `input#orderSearchInput` 渲染；
4. 在「搜索类型」标签组中激活 **「平台SKU」**（确保同时命中已配对与未配对的全部订单）；
5. 通过原生 `HTMLInputElement` value setter 向 `#orderSearchInput` 写入当前商品的 `targetProductSku` 并派发冒泡 `input` 事件同步 Vue `v-model`；
6. 点击表单提交按钮触发查询，并将窗口平滑滚回顶部展示搜索结果。

---

## 2. 架构落位与模块职责划分

遵循仓库 `src/` 七层单向依赖架构（`features` ➔ `actions / parsers / selectors` ➔ `lib`），新增与修改文件的职责边界如下：

```text
src/
├── lib/
│   └── dom.ts                                         # [新增] 站点无关的底层 DOM 原语（帧条件等待、受控输入框原生赋值）
└── sites/
    └── dianxiaomi/
        ├── selectors.ts                               # [修改] 补充「全部订单」路由路径与搜索表单选择器常量
        ├── types.ts                                   # [修改] 定义订单搜索字段联合类型与查询参数接口
        ├── actions/
        │   └── order-search-action.ts                 # [新增] 站点宿主动作层：驱动路由切换与搜索表单提交（与只读 parsers/ 读写分离）
        └── features/
            └── sku-hover-actions/
                ├── useSkuHoverActions.ts              # [修改] 编排层：暴露 searchAllOrders 方法（收起面板 + 调用宿主动作）
                └── SkuHoverOverlay.tsx                # [修改] 视图层：在「复制 SKU」下方渲染等宽「查询全部」按钮
```

> **设计原则说明**：
> - **读写分离**：`parsers/` 仅负责从宿主 DOM 读取数据（无副作用），新建 `actions/` 专门承载驱动宿主页面路由与表单的命令式动作，确保 React 组件（`.tsx`）中零 `document.querySelector`。
> - **零防御性代码**：不编写吞掉异常的 `try/catch`、不写静默退出的 `if (!el) return` 空值保护、不设魔法毫秒数 `setTimeout` 盲等；对宿主契约节点采用确定性查找，失配时直接抛出原生异常快速暴露宿主改版问题。

---

## 3. 接口与实现设计

### 3.1 底层 DOM 原语：`src/lib/dom.ts`（新增）

```ts
/**
 * 按帧轮询等待 DOM 条件成立
 */
export function waitForDomCondition(predicate: () => boolean): Promise<void> {
  return new Promise((resolve) => {
    const check = () => {
      if (predicate()) {
        resolve();
      } else {
        requestAnimationFrame(check);
      }
    };
    check();
  });
}

const nativeInputValueSetter = Object.getOwnPropertyDescriptor(
  HTMLInputElement.prototype,
  'value',
)!.set!;

/**
 * 向受控 input 写入值并触发冒泡 input 事件以同步前端框架状态
 */
export function setNativeInputValue(
  input: HTMLInputElement,
  value: string,
): void {
  nativeInputValueSetter.call(input, value);
  input.dispatchEvent(new Event('input', { bubbles: true }));
}
```

---

### 3.2 站点类型定义：`src/sites/dianxiaomi/types.ts`（扩展）

在现有类型下方追加订单查询契约接口（支持后续扩展按订单号、包裹号等维度复用同一动作）：

```ts
export type DianxiaomiOrderSearchField =
  | '订单号'
  | '包裹号'
  | '跟踪号'
  | '平台SKU'
  | '商品SKU';

export interface DianxiaomiOrderSearchQuery {
  /** 搜索维度标签文案 */
  field: DianxiaomiOrderSearchField;
  /** 搜索关键词 */
  keyword: string;
}
```

---

### 3.3 站点选择器常量：`src/sites/dianxiaomi/selectors.ts`（扩展）

新增 `DIANXIAOMI_PATHS` 并在 `DIANXIAOMI_SELECTORS` 中追加搜索区选择器：

```ts
export const DIANXIAOMI_PATHS = {
  ALL_ORDERS: '/web/order/all',
} as const;

// 追加至 DIANXIAOMI_SELECTORS：
export const DIANXIAOMI_SELECTORS = {
  // ...保留现有选择器...
  /** 左侧菜单「全部订单」路由链接 */
  SIDEBAR_ALL_ORDERS_LINK: '.in-sidebar a.orderAll',
  /** 顶部搜索区表单容器（SPA 路由切换时该节点会被重建替换） */
  SEARCH_SECTION_FORM: '.search-section form',
  /** 筛选/搜索模式切换按钮项 */
  SEARCH_MODE_ITEM: '.switch-search-mode--item',
  /** 搜索类型表单项 label */
  SEARCH_TYPE_LABEL: 'label[for="searchForm_searchType"]',
  /** 标签组单选项 */
  TAG_GROUP_ITEM: '.d-tag-group-item',
  /** 订单搜索主输入框 */
  ORDER_SEARCH_INPUT: '#orderSearchInput',
  /** 搜索提交按钮 */
  SEARCH_SUBMIT_BUTTON: '.search-section button[type="submit"]',
} as const;
```

---

### 3.4 站点宿主动作：`src/sites/dianxiaomi/actions/order-search-action.ts`（新增）

```ts
import { setNativeInputValue, waitForDomCondition } from '@/lib/dom';
import { DIANXIAOMI_PATHS, DIANXIAOMI_SELECTORS } from '../selectors';
import type { DianxiaomiOrderSearchQuery } from '../types';

/**
 * 在当前标签页无刷新切换至「全部订单」路由（若尚未处于该路由）并等待新表单挂载完成
 */
async function ensureAllOrdersView(): Promise<void> {
  if (window.location.pathname === DIANXIAOMI_PATHS.ALL_ORDERS) {
    return;
  }

  const previousForm = document.querySelector(
    DIANXIAOMI_SELECTORS.SEARCH_SECTION_FORM,
  );
  const allOrdersLink = document.querySelector<HTMLAnchorElement>(
    DIANXIAOMI_SELECTORS.SIDEBAR_ALL_ORDERS_LINK,
  )!;

  allOrdersLink.click();

  await waitForDomCondition(() => {
    const currentForm = document.querySelector(
      DIANXIAOMI_SELECTORS.SEARCH_SECTION_FORM,
    );
    return (
      window.location.pathname === DIANXIAOMI_PATHS.ALL_ORDERS &&
      currentForm !== null &&
      currentForm !== previousForm
    );
  });
}

/**
 * 确保顶部表单处于「搜索」模式并返回已挂载的搜索输入框
 */
async function ensureSearchInputReady(): Promise<HTMLInputElement> {
  const searchModeTab = Array.from(
    document.querySelectorAll<HTMLElement>(
      DIANXIAOMI_SELECTORS.SEARCH_MODE_ITEM,
    ),
  ).find((el) => el.textContent?.trim() === '搜索')!;

  if (!searchModeTab.classList.contains('isActive')) {
    searchModeTab.click();
    await waitForDomCondition(
      () =>
        document.querySelector(DIANXIAOMI_SELECTORS.ORDER_SEARCH_INPUT) !==
        null,
    );
  }

  return document.querySelector<HTMLInputElement>(
    DIANXIAOMI_SELECTORS.ORDER_SEARCH_INPUT,
  )!;
}

/**
 * 在「全部订单」视图按指定维度与关键词执行订单搜索
 */
export async function searchInAllOrders(
  query: DianxiaomiOrderSearchQuery,
): Promise<void> {
  await ensureAllOrdersView();
  const searchInput = await ensureSearchInputReady();

  const searchTypeRow = document
    .querySelector(DIANXIAOMI_SELECTORS.SEARCH_TYPE_LABEL)!
    .closest('.ant-form-item-row')!;

  const targetFieldTag = Array.from(
    searchTypeRow.querySelectorAll<HTMLElement>(
      DIANXIAOMI_SELECTORS.TAG_GROUP_ITEM,
    ),
  ).find((el) => el.textContent?.trim() === query.field)!;

  if (!targetFieldTag.classList.contains('active')) {
    targetFieldTag.click();
  }

  setNativeInputValue(searchInput, query.keyword);

  const submitButton = document.querySelector<HTMLButtonElement>(
    DIANXIAOMI_SELECTORS.SEARCH_SUBMIT_BUTTON,
  )!;
  submitButton.click();

  window.scrollTo({ top: 0, behavior: 'smooth' });
}
```

---

### 3.5 特性编排层：`src/sites/dianxiaomi/features/sku-hover-actions/useSkuHoverActions.ts`（扩展）

新增暴露 `searchAllOrders: () => Promise<void>`，与 `copyProductSku` 同级并列：

```ts
// 新增导入：
import { searchInAllOrders } from '../../actions/order-search-action';

// 在 useSkuHoverActions 内部新增方法并导出：
const searchAllOrders = useCallback(async () => {
  dismiss();
  await searchInAllOrders({
    field: '平台SKU',
    keyword: targetProductSku,
  });
}, [dismiss, targetProductSku]);

// 返回对象新增字段：
return {
  isVisible,
  position,
  skuItem,
  targetProductSku,
  panelBindProps,
  copyState,
  copyProductSku,
  searchAllOrders,
  dismiss,
};
```

---

### 3.6 视图展示层：`src/sites/dianxiaomi/features/sku-hover-actions/SkuHoverOverlay.tsx`（扩展）

在「复制 SKU」按钮正下方增加同宽度的 `variant="outline"` 次级按钮 **「查询全部」**（垂直堆叠，等宽对齐）：

```tsx
import { AlertCircle, Check, Copy, Search } from 'lucide-react';

// 解构新增 searchAllOrders：
const {
  isVisible,
  position,
  targetProductSku,
  panelBindProps,
  copyState,
  copyProductSku,
  searchAllOrders,
} = useSkuHoverActions();

// Card 内部结构：
<Card className="gap-1.5 rounded-lg border-amber-200/90 bg-background/98 p-2 shadow-md backdrop-blur-xs transition-shadow hover:shadow-lg">
  <div className="flex flex-col gap-1.5">
    <Button
      size="sm"
      variant={isCopied ? 'secondary' : isFailed ? 'destructive' : 'default'}
      disabled={!targetProductSku}
      className="h-8 w-full gap-1.5 px-3 text-xs font-medium"
      onClick={() => void copyProductSku()}
    >
      {/* 保持现有复制状态图标与文案 */}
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
```

---

## 4. 验收清单

1. `pnpm compile` 类型检查零错误通过。
2. 在「缺货 (`m10302`)」或「发货成功 (`m10403`)」页面悬停商品时，左侧卡片上下等宽展示 **「复制 SKU」** 与 **「查询全部」** 两个按钮。
3. 点击「查询全部」后，左侧悬浮卡片立即收起，当前页无刷新切换至 `/web/order/all?go=m1-1`，自动激活「搜索 ➔ 平台SKU」，填入对应商品 SKU 并刷出该商品的全部历史订单列表。
4. 当已处于「全部订单」页面时再次悬停某商品点击「查询全部」，无需切换路由，直接更新关键词重新触发查询并平滑滚回顶部。
