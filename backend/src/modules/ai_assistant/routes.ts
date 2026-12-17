import { Router } from 'express';
import { Pool } from 'mysql2/promise';
import { AppEnv } from '../../config/env';
import { createAuthMiddleware } from '../../middlewares/authMiddleware';
import { aiRateLimiter } from '../../middlewares/rateLimiter';
import { AiAssistantController } from './controller';
import { MariaDbAiAssistantRepository } from './repository';
import { AiAssistantService } from './service';

export function createAiAssistantRouter(dbPool: Pool, env: AppEnv): Router {
  const router = Router();
  const repository = new MariaDbAiAssistantRepository(dbPool);
  const service = new AiAssistantService(repository, env.AI_API_KEY);
  const controller = new AiAssistantController(service);
  const authMiddleware = createAuthMiddleware(env.JWT_SECRET);

  router.post('/recommend', authMiddleware, aiRateLimiter, controller.recommend);

  return router;
}
