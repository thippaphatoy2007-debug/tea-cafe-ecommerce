import { NextFunction, Request, Response } from 'express';
import { ProductsService } from './service';

export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  listCategories = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const categories = await this.productsService.listCategories();
      res.status(200).json({ categories });
    } catch (err) {
      next(err);
    }
  };

  listProducts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const products = await this.productsService.listProducts({
        categoryId: req.query.categoryId,
        search: req.query.search,
        onlyAvailable: req.query.onlyAvailable,
      });
      res.status(200).json({ products });
    } catch (err) {
      next(err);
    }
  };

  getProductDetail = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const product = await this.productsService.getProductDetail(req.params.id);
      res.status(200).json({ product });
    } catch (err) {
      next(err);
    }
  };
}

