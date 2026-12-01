import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { serve } from '@hono/node-server';
import { Hono } from 'hono';
import { cors } from 'hono/cors';

import { getExcelStats, upsertOrdersToExcel } from './excel-store.ts';
import type { OrderSyncRequest } from './types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const HOST = process.env.HOST ?? '127.0.0.1';
const PORT = Number(process.env.PORT ?? 3789);
const EXCEL_PATH = path.resolve(
  process.env.EXCEL_PATH ?? path.join(__dirname, '../data/1688-orders.xlsx'),
);
const HELPER_TOKEN = process.env.HELPER_TOKEN ?? '';

const app = new Hono();

// 允许扩展 Service Worker（chrome-extension://）访问本地 127.0.0.1 服务，并处理 Chrome PNA 预检
app.use('*', async (c, next) => {
  c.header('Access-Control-Allow-Private-Network', 'true');
  await next();
});

app.use(
  '*',
  cors({
    origin: '*',
    allowMethods: ['GET', 'POST', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'X-Helper-Token'],
    maxAge: 86400,
  }),
);

// 可选本地令牌校验（若设置了 HELPER_TOKEN 环境变量）
app.use('/api/*', async (c, next) => {
  if (HELPER_TOKEN) {
    const incomingToken = c.req.header('X-Helper-Token') ?? '';
    if (incomingToken !== HELPER_TOKEN) {
      return c.json({ ok: false, errorCode: 'UNAUTHORIZED', error: '无效的本地服务令牌' }, 401);
    }
  }
  await next();
});

app.get('/health', async (c) => {
  try {
    const stats = await getExcelStats(EXCEL_PATH);
    return c.json({
      ok: true,
      service: 'xiong-ecom-local-server',
      excelPath: stats.excelPath,
      totalRows: stats.totalRows,
      uniqueOrders: stats.uniqueOrders,
      updatedAt: stats.updatedAt,
    });
  } catch (err) {
    return c.json(
      {
        ok: false,
        service: 'xiong-ecom-local-server',
        excelPath: EXCEL_PATH,
        error: err instanceof Error ? err.message : String(err),
      },
      500,
    );
  }
});

app.get('/api/orders/stats', async (c) => {
  try {
    const stats = await getExcelStats(EXCEL_PATH);
    return c.json({ ok: true, ...stats });
  } catch (err) {
    return c.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      },
      500,
    );
  }
});

app.post('/api/orders/sync', async (c) => {
  let body: Partial<OrderSyncRequest>;
  try {
    body = await c.req.json<Partial<OrderSyncRequest>>();
  } catch {
    return c.json(
      { ok: false, errorCode: 'INVALID_JSON', error: '请求体不是合法 JSON' },
      400,
    );
  }

  if (!Array.isArray(body.rows)) {
    return c.json(
      { ok: false, errorCode: 'INVALID_PAYLOAD', error: '缺少 rows 数组' },
      400,
    );
  }

  try {
    const result = await upsertOrdersToExcel(
      EXCEL_PATH,
      body.rows,
      body.syncedAt,
    );
    console.log(
      `[1688-sync] 模式=${body.syncMode ?? 'incremental'} 接收=${result.receivedCount} 新增=${result.insertedCount} 更新=${result.updatedCount} 总行数=${result.totalRows}`,
    );
    return c.json({ ok: true, ...result });
  } catch (err) {
    const nodeErr = err as NodeJS.ErrnoException;
    if (nodeErr?.code === 'EBUSY' || nodeErr?.code === 'EPERM') {
      return c.json(
        {
          ok: false,
          errorCode: 'FILE_LOCKED',
          error: `Excel 文件正被其他程序占用，请先关闭后再同步：${EXCEL_PATH}`,
        },
        423,
      );
    }

    return c.json(
      {
        ok: false,
        errorCode: 'WRITE_FAILED',
        error: err instanceof Error ? err.message : String(err),
      },
      500,
    );
  }
});

serve(
  {
    fetch: app.fetch,
    hostname: HOST,
    port: PORT,
  },
  (info) => {
    console.log(
      `[xiong-ecom-local-server] Hono 本地服务已启动: http://${info.address}:${info.port}`,
    );
    console.log(`[xiong-ecom-local-server] Excel 落库路径: ${EXCEL_PATH}`);
  },
);
