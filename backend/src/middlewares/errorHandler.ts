import { NextFunction, Request, Response } from 'express';
import multer from 'multer';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: 'ไม่พบข้อมูลหรือบริการที่ต้องการ',
    },
  });
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const isTooLarge = err.code === 'LIMIT_FILE_SIZE';
    const statusCode = isTooLarge ? 413 : 400;
    const code = isTooLarge ? 'LIMIT_FILE_SIZE' : 'UPLOAD_ERROR';
    const message = isTooLarge
      ? 'ไฟล์รูปภาพต้องมีขนาดไม่เกิน 5 MB'
      : 'อัปโหลดรูปภาพไม่สำเร็จ กรุณาตรวจสอบไฟล์แล้วลองใหม่';
    res.status(statusCode).json({
      error: {
        code,
        message,
      },
    });
    return;
  }

  if (
    err instanceof Error &&
    (err.message.includes('Multipart') || err.message.includes('Unexpected end of form'))
  ) {
    res.status(400).json({
      error: {
        code: 'UPLOAD_ERROR',
        message: 'ข้อมูลรูปภาพที่ส่งมาไม่สมบูรณ์ กรุณาลองใหม่อีกครั้ง',
      },
    });
    return;
  }

  if (err instanceof Error && err.message === 'CORS_NOT_ALLOWED') {
    res.status(403).json({
      error: {
        code: 'CORS_FORBIDDEN',
        message: 'ไม่อนุญาตให้เชื่อมต่อจากแหล่งที่มานี้',
      },
    });
    return;
  }

  // Log server-side only; never expose stack traces or raw SQL errors to clients.
  console.error('[TeaCafeAPI] Unhandled error:', err instanceof Error ? err.message : 'Unknown error');

  res.status(500).json({
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'ระบบขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง',
    },
  });
}
