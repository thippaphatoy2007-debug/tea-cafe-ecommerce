import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import { OrdersService } from './service';

export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  listOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const orders = await this.ordersService.listOrders(req.user.id, req.query.status);
      res.status(200).json({ orders });
    } catch (err) {
      next(err);
    }
  };

  getOrderDetail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const order = await this.ordersService.getOrderDetail(req.user.id, req.params.id);
      res.status(200).json({ order });
    } catch (err) {
      next(err);
    }
  };
}
