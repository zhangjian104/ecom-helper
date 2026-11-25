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
