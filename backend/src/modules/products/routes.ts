import { Router } from 'express';
import { Pool } from 'mysql2/promise';
import { ProductsController } from './controller';
import { MariaDbProductsRepository } from './repository';
import { ProductsService } from './service';

export function createProductsRouter(dbPool: Pool): Router {
  const router = Router();
  const repository = new MariaDbProductsRepository(dbPool);
  const service = new ProductsService(repository);
  const controller = new ProductsController(service);

  router.get('/categories', controller.listCategories);
  router.get('/', controller.listProducts);
  router.get('/:id', controller.getProductDetail);

  return router;
}

