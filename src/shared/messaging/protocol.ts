import type {
  LocalServerHealth,
  OrderSyncMode,
  Sync1688State,
} from '@/shared/contracts/order-sync';

// Content Script / Popup 与 Background 之间的强类型消息通信协议

export interface RuntimeMessageMap {
  OPEN_OR_FOCUS_TAB: {
    request: { url: string; matchSubstring?: string };
    response: { ok: boolean; tabId?: number; error?: string };
  };
  SYNC_1688_ORDERS_NOW: {
    request: { mode?: OrderSyncMode };
    response: { ok: boolean; state?: Sync1688State; error?: string };
  };
  CHECK_LOCAL_SERVER: {
    request: Record<string, never>;
    response: LocalServerHealth;
  };
}

export type MessageType = keyof RuntimeMessageMap;

export interface RuntimeEnvelope<T extends MessageType = MessageType> {
  type: T;
  payload: RuntimeMessageMap[T]['request'];
}

/**
 * 发送强类型消息到 Background Service Worker
 */
export async function sendRuntimeMessage<T extends MessageType>(
  type: T,
  payload: RuntimeMessageMap[T]['request'],
): Promise<RuntimeMessageMap[T]['response']> {
  return browser.runtime.sendMessage({ type, payload });
}

/**
 * 在 Background 中注册强类型消息处理器映射表
 */
export function registerRuntimeMessageHandlers(handlers: {
  [K in MessageType]: (
    payload: RuntimeMessageMap[K]['request'],
  ) => Promise<RuntimeMessageMap[K]['response']>;
}): void {
  browser.runtime.onMessage.addListener((raw: unknown, _sender, sendResponse) => {
    const msg = raw as Partial<RuntimeEnvelope> | undefined;
    if (!msg?.type || !(msg.type in handlers)) {
      return false;
    }

    const handler = handlers[msg.type] as (p: unknown) => Promise<unknown>;

    handler(msg.payload)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));

    return true;
  });
}
