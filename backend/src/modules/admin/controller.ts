import { NextFunction, Request, Response } from 'express';
import { AdminService } from './service';

export class AdminController {
  constructor(private readonly service: AdminService) {}

  listOrders = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const orders = await this.service.listOrders(req.query.status);
      res.status(200).json({ orders });
    } catch (err) {
      next(err);
    }
  };

  updateOrderStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      await this.service.updateOrderStatus(req.params.id, body.status);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  };

  listProducts = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const products = await this.service.listProducts();
      res.status(200).json({ products });
    } catch (err) {
      next(err);
    }
  };

  createProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const created = await this.service.createProduct(body);
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  };

  updateProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      await this.service.updateProduct(req.params.id, body);
      res.status(200).json({ ok: true });
    } catch (err) {
      next(err);
    }
  };

  adjustProductStock = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await this.service.adjustProductStock(req.params.id, {
        delta: body.delta,
        stock: body.stock,
        stockQty: body.stockQty,
      });
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  };

  deleteProduct = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.service.deleteProduct(req.params.id);
      res.status(200).json({ ok: true, ...result });
    } catch (err) {
      next(err);
    }
  };

  uploadProductImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const file = req.file
        ? { buffer: req.file.buffer, mimetype: req.file.mimetype }
        : undefined;
      const result = await this.service.uploadProductImage(req.params.id, file);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
