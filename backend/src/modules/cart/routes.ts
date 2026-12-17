import { Router } from 'express';
import { Pool } from 'mysql2/promise';
import { AppEnv } from '../../config/env';
import { createAuthMiddleware } from '../../middlewares/authMiddleware';
import { CartController } from './controller';
import { MariaDbCartRepository } from './repository';
import { CartService } from './service';

export function createCartRouter(dbPool: Pool, env: AppEnv): Router {
  const router = Router();
  const repository = new MariaDbCartRepository(dbPool);
  const service = new CartService(repository);
  const controller = new CartController(service);
  const authMiddleware = createAuthMiddleware(env.JWT_SECRET);

  router.use(authMiddleware);
  router.get('/', controller.getCart);
  router.post('/items', controller.addItem);
  router.patch('/items/:id', controller.updateQuantity);
  router.delete('/items/:id', controller.removeItem);
  router.delete('/', controller.clearCart);

  return router;
}
