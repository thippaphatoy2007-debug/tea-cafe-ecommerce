import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { Pool } from 'mysql2/promise';
import { AppEnv } from '../../config/env';
import { createAuthMiddleware } from '../../middlewares/authMiddleware';
import { AppError } from '../../middlewares/errorHandler';
import { authRateLimiter } from '../../middlewares/rateLimiter';
import { AuthController } from './controller';
import { MariaDbAuthRepository } from './repository';
import { AuthService } from './service';

const ALLOWED_AVATAR_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const ALLOWED_AVATAR_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

const uploadAvatarMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024, // จำกัดขนาดไฟล์ไม่เกิน 5 MB
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const mimeOk = ALLOWED_AVATAR_MIMES.has(file.mimetype.toLowerCase());
    const ext = path.extname(file.originalname || '').toLowerCase();
    const extOk = !ext || ALLOWED_AVATAR_EXTS.has(ext);
    if (!mimeOk || !extOk) {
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

export function createAuthRouter(dbPool: Pool, env: AppEnv): Router {
  const router = Router();
  const repository = new MariaDbAuthRepository(dbPool);
  const authService = new AuthService(repository, env.JWT_SECRET, env.JWT_EXPIRES_IN);
  const controller = new AuthController(authService);
  const authMiddleware = createAuthMiddleware(env.JWT_SECRET);

  // [K2 Security] จำกัดอัตราการเรียก Route สมัครสมาชิกและเข้าสู่ระบบด้วย authRateLimiter เพื่อกัน Brute-Force
  router.post('/register', authRateLimiter, controller.register);
  router.post('/login', authRateLimiter, controller.login);
  router.get('/me', authMiddleware, controller.me);
  router.patch('/me', authMiddleware, controller.updateMe);
  // [K2 Security] ใช้ authMiddleware เพื่อกัน IDOR และไม่ใช้ authRateLimiter เพื่อไม่ให้กระทบโควต้า login
  router.post(
    '/me/avatar',
    authMiddleware,
    uploadAvatarMiddleware.single('avatar'),
    controller.uploadAvatar
  );
  router.delete('/me/avatar', authMiddleware, controller.deleteAvatar);
  router.patch('/password', authMiddleware, authRateLimiter, controller.changePassword);

  return router;
}
