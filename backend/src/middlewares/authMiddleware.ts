import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { AppError } from './errorHandler';

export interface AuthenticatedUser {
  id: number;
  email: string;
  role: 'customer' | 'admin';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

interface TokenClaims extends JwtPayload {
  sub?: string;
  email?: string;
  role?: string;
}

export function createAuthMiddleware(jwtSecret: string) {
  return function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนใช้งาน'));
      return;
    }

    try {
      const decoded = jwt.verify(token, jwtSecret) as TokenClaims;
      const userId = Number(decoded.sub);
      const email = typeof decoded.email === 'string' ? decoded.email : '';
      const role = decoded.role === 'admin' ? 'admin' : decoded.role === 'customer' ? 'customer' : null;

      if (!Number.isInteger(userId) || userId <= 0 || !email || !role) {
        next(new AppError(401, 'INVALID_TOKEN', 'ข้อมูลยืนยันตัวตนไม่ถูกต้อง กรุณาเข้าสู่ระบบใหม่'));
        return;
      }

      req.user = { id: userId, email, role };
      next();
    } catch {
      next(new AppError(401, 'INVALID_TOKEN', 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่'));
    }
  };
}
