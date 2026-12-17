import { Router } from 'express';
import { Pool } from 'mysql2/promise';
import { AppEnv } from '../../config/env';
import { createAuthMiddleware } from '../../middlewares/authMiddleware';
import { checkoutRateLimiter } from '../../middlewares/rateLimiter';
import { CheckoutController } from './controller';
import { MariaDbCheckoutRepository } from './repository';
import { CheckoutService } from './service';

export function createCheckoutRouter(dbPool: Pool, env: AppEnv): Router {
  const router = Router();
  const repository = new MariaDbCheckoutRepository(dbPool);
  const service = new CheckoutService(repository);
  const controller = new CheckoutController(service);
  const authMiddleware = createAuthMiddleware(env.JWT_SECRET);

  router.post('/', authMiddleware, checkoutRateLimiter, controller.checkout);

  return router;
}
