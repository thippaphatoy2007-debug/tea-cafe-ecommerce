import { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middlewares/errorHandler';
import { AiAssistantService } from './service';

export class AiAssistantController {
  constructor(private readonly service: AiAssistantService) {}

  recommend = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) throw new AppError(401, 'UNAUTHORIZED', 'กรุณาเข้าสู่ระบบ');
      const body = (req.body ?? {}) as Record<string, unknown>;
      const result = await this.service.recommend(req.user.id, body.prompt);
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  };
}
