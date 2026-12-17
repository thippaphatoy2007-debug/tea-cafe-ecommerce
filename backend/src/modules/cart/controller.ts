import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import { CartService } from './service';

export class CartController {
  constructor(private readonly cartService: CartService) {}

  getCart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const cart = await this.cartService.getCart(req.user.id);
      res.status(200).json(cart);
    } catch (err) {
      next(err);
    }
  };

  addItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const body = (req.body ?? {}) as Record<string, unknown>;
      const cart = await this.cartService.addItem(req.user.id, {
        productId: body.productId,
        quantity: body.quantity,
        temperatureOptionId: body.temperatureOptionId,
        sweetnessOptionId: body.sweetnessOptionId,
        toppingOptionIds: body.toppingOptionIds,
      });
      res.status(201).json(cart);
    } catch (err) {
      next(err);
    }
  };

  updateQuantity = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const body = (req.body ?? {}) as Record<string, unknown>;
      const hasOptionUpdate =
        body.temperatureOptionId !== undefined ||
        body.sweetnessOptionId !== undefined ||
        body.toppingOptionIds !== undefined;

      const cart = hasOptionUpdate
        ? await this.cartService.updateItem(req.user.id, req.params.id, {
            quantity: body.quantity,
            temperatureOptionId: body.temperatureOptionId,
            sweetnessOptionId: body.sweetnessOptionId,
            toppingOptionIds: body.toppingOptionIds,
          })
        : await this.cartService.updateQuantity(req.user.id, req.params.id, body.quantity);
      res.status(200).json(cart);
    } catch (err) {
      next(err);
    }
  };

  removeItem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const cart = await this.cartService.removeItem(req.user.id, req.params.id);
      res.status(200).json(cart);
    } catch (err) {
      next(err);
    }
  };

  clearCart = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const cart = await this.cartService.clearCart(req.user.id);
      res.status(200).json(cart);
    } catch (err) {
      next(err);
    }
  };
}
