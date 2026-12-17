import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import { CheckoutService } from './service';

export class CheckoutController {
  constructor(private readonly checkoutService: CheckoutService) {}

  checkout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const body = (req.body ?? {}) as Record<string, unknown>;
      // [K2 Security] ไม่ส่ง totalPrice หรือ subtotal จาก req.body เข้า Service เด็ดขาด
      const result = await this.checkoutService.checkout(
        req.user.id,
        req.headers['idempotency-key'],
        {
          pickupType: body.pickupType,
          note: body.note,
        }
      );
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  };
}
