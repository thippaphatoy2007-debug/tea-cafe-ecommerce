import path from 'node:path';
import express, { Express, Request, Response } from 'express';
import { Pool } from 'mysql2/promise';
import { checkDatabaseHealth, createDbPool } from './config/db';
import { AppEnv, loadEnv } from './config/env';
import { buildCorsMiddleware, buildHelmetMiddleware } from './config/security';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { apiRateLimiter } from './middlewares/rateLimiter';
import { createAdminRouter } from './modules/admin/routes';
import { createAiAssistantRouter } from './modules/ai_assistant/routes';
import { createAuthRouter } from './modules/auth/routes';
import { createCartRouter } from './modules/cart/routes';
import { createCheckoutRouter } from './modules/checkout/routes';
import { createOrdersRouter } from './modules/orders/routes';
import { createProductsRouter } from './modules/products/routes';

export function createApp(env: AppEnv, dbPool: Pool): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(buildHelmetMiddleware());
  app.use(buildCorsMiddleware(env));
  app.use(express.json({ limit: '100kb' }));

  if (env.NODE_ENV === 'development') {
    app.use((req, res, next) => {
      const startedAt = Date.now();
      res.on('finish', () => {
        console.log(
          `[TeaCafeAPI] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - startedAt}ms)`
        );
      });
      next();
    });
  }

  app.use(apiRateLimiter);

  // เสิร์ฟไฟล์รูปภาพสินค้าและรูปโปรไฟล์ที่อัปโหลดแบบ static ที่ /uploads พร้อม X-Content-Type-Options: nosniff
  app.use(
    '/uploads',
    express.static(path.resolve(__dirname, '../uploads'), {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  app.get('/api/health', async (_req: Request, res: Response) => {
    const dbHealth = await checkDatabaseHealth(dbPool);
    const statusCode = dbHealth.ok ? 200 : 503;

    res.status(statusCode).json({
      status: dbHealth.ok ? 'ok' : 'degraded',
      service: 'tea-cafe-backend',
      timestamp: new Date().toISOString(),
      database: {
        connected: dbHealth.ok,
        latencyMs: dbHealth.latencyMs,
      },
    });
  });

  app.use('/api/auth', createAuthRouter(dbPool, env));
  app.use('/api/products', createProductsRouter(dbPool));
  app.use('/api/cart', createCartRouter(dbPool, env));
  app.use('/api/checkout', createCheckoutRouter(dbPool, env));
  app.use('/api/orders', createOrdersRouter(dbPool, env));
  app.use('/api/ai_assistant', createAiAssistantRouter(dbPool, env));
  app.use('/api/ai-assistant', createAiAssistantRouter(dbPool, env));
  app.use('/api/admin', createAdminRouter(dbPool, env));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

function startServer(): void {
  const env = loadEnv();
  const dbPool = createDbPool(env);
  const app = createApp(env, dbPool);

  app.listen(env.PORT, '0.0.0.0', () => {
    console.log(`[TeaCafeAPI] Listening on http://0.0.0.0:${env.PORT} (${env.NODE_ENV})`);
  });
}

if (require.main === module) {
  startServer();
}
