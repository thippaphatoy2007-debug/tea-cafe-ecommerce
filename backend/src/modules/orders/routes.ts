import { Router } from 'express';
import { Pool } from 'mysql2/promise';
import { AppEnv } from '../../config/env';
import { createAuthMiddleware } from '../../middlewares/authMiddleware';
import { OrdersController } from './controller';
import { MariaDbOrdersRepository } from './repository';
import { OrdersService } from './service';

export function createOrdersRouter(dbPool: Pool, env: AppEnv): Router {
  const router = Router();
  const repository = new MariaDbOrdersRepository(dbPool);
  const service = new OrdersService(repository);
  const controller = new OrdersController(service);
  const authMiddleware = createAuthMiddleware(env.JWT_SECRET);

  router.use(authMiddleware);
  router.get('/', controller.listOrders);
  router.get('/:id', controller.getOrderDetail);

  return router;
}
