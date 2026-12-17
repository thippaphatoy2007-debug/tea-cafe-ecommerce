import { Router } from 'express';
import multer from 'multer';
import { Pool } from 'mysql2/promise';
import { AppEnv } from '../../config/env';
import { createAuthMiddleware } from '../../middlewares/authMiddleware';
import { AppError } from '../../middlewares/errorHandler';
import { requireRole } from '../../middlewares/roleMiddleware';
import { AdminController } from './controller';
import { MariaDbAdminRepository } from './repository';
import { AdminService } from './service';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);

const uploadProductImageMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // จำกัดขนาดไฟล์ไม่เกิน 5 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype.toLowerCase())) {
      cb(
        new AppError(
          400,
          'INVALID_FILE_TYPE',
          'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP เท่านั้น'
        )
      );
      return;
    }
    cb(null, true);
  },
});

export function createAdminRouter(dbPool: Pool, env: AppEnv): Router {
  const router = Router();
  const repository = new MariaDbAdminRepository(dbPool);
  const service = new AdminService(repository);
  const controller = new AdminController(service);
  const authMiddleware = createAuthMiddleware(env.JWT_SECRET);

  // [K2 Security] บังคับ authMiddleware + requireRole('admin') ทุก Route (ไม่ใช่ admin คืน 403 Forbidden)
  router.use(authMiddleware, requireRole('admin'));

  router.get('/orders', controller.listOrders);
  router.patch('/orders/:id/status', controller.updateOrderStatus);
  router.get('/products', controller.listProducts);
  router.post('/products', controller.createProduct);
  router.patch('/products/:id', controller.updateProduct);
  router.patch('/products/:id/stock', controller.adjustProductStock);
  router.post(
    '/products/:id/image',
    uploadProductImageMiddleware.single('image'),
    controller.uploadProductImage
  );
  router.delete('/products/:id', controller.deleteProduct);

  return router;
}
