import cors, { CorsOptions } from 'cors';
import helmet from 'helmet';
import { RequestHandler } from 'express';
import { AppEnv } from './env';

export function buildHelmetMiddleware(): RequestHandler {
  return helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
}

export function buildCorsMiddleware(env: AppEnv): RequestHandler {
  const rawOrigin = env.CORS_ORIGIN;

  if (rawOrigin === '*') {
    const options: CorsOptions = {
      origin: env.NODE_ENV === 'production' ? false : true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
    };
    return cors(options);
  }

  const allowedOrigins = rawOrigin
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const options: CorsOptions = {
    origin: (origin, callback) => {
      // Native mobile apps (Expo Go) may omit the Origin header
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('CORS_NOT_ALLOWED'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  };

  return cors(options);
}
