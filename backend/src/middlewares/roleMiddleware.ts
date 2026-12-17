import { NextFunction, Request, Response } from 'express';
import { AuthenticatedUser } from './authMiddleware';
import { AppError } from './errorHandler';

export function requireRole(...allowedRoles: Array<AuthenticatedUser['role']>) {
  return function roleMiddleware(req: Request, _res: Response, next: NextFunction): void {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN', 'หน้านี้สำหรับผู้ดูแลร้านเท่านั้น'));
      return;
    }

    next();
  };
}
