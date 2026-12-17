import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import { AuthService } from './service';

export class AuthController {
  constructor(private readonly authService: AuthService) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      // [K2 Security] เลือกส่งเฉพาะฟิลด์ที่อนุญาตเท่านั้น ป้องกัน Mass Assignment (เช่น field role จากผู้โจมตี)
      const result = await this.authService.register({
        name: body.name,
        email: body.email,
        password: body.password,
        phone: body.phone,
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await this.authService.login({
        email: body.email,
        password: body.password,
      });

      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };

  me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนดำเนินการ');
      }

      const user = await this.authService.getCurrentUser(req.user.id);
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนดำเนินการ');
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      // [K2 Security] ดึง userId จาก JWT (req.user.id) เท่านั้น และส่งต่อเฉพาะ name/phone/avatar_url กัน Mass Assignment
      const user = await this.authService.updateProfile(req.user.id, {
        name: body.name,
        phone: body.phone,
        avatar_url: body.avatar_url,
      });
      res.status(200).json({ user });
    } catch (err) {
      next(err);
    }
  };

  uploadAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนดำเนินการ');
      }

      const file = req.file
        ? {
            buffer: req.file.buffer,
            mimetype: req.file.mimetype,
            originalname: req.file.originalname,
          }
        : undefined;
      // [K2 Security] ใช้ userId จาก JWT เท่านั้น ห้ามรับ userId จาก params หรือ body เพื่อกัน IDOR
      const user = await this.authService.uploadAvatar(req.user.id, file);
      res.status(200).json({ user, avatar_url: user.avatar_url });
    } catch (err) {
      next(err);
    }
  };

  deleteAvatar = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนดำเนินการ');
      }

      const user = await this.authService.deleteAvatar(req.user.id);
      res.status(200).json({ user, ok: true });
    } catch (err) {
      next(err);
    }
  };

  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบก่อนดำเนินการ');
      }

      const body = (req.body ?? {}) as Record<string, unknown>;
      await this.authService.changePassword(req.user.id, {
        currentPassword: body.currentPassword,
        newPassword: body.newPassword,
      });
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  };
}
