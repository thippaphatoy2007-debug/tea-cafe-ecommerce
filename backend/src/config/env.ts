import 'dotenv/config';

export interface AppEnv {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DB_HOST: string;
  DB_PORT: number;
  DB_USER: string;
  DB_PASSWORD: string;
  DB_NAME: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: string;
  CORS_ORIGIN: string;
  AI_API_KEY: string;
  AI_MODEL: string;
}

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 65535) {
    throw new Error(`Invalid port value: ${raw}`);
  }
  return parsed;
}

function parseNodeEnv(raw: string | undefined): AppEnv['NODE_ENV'] {
  if (raw === 'production' || raw === 'test' || raw === 'development') {
    return raw;
  }
  return 'development';
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const nodeEnv = parseNodeEnv(source.NODE_ENV);
  const jwtSecret = source.JWT_SECRET?.trim() ?? '';

  if (!jwtSecret) {
    throw new Error(
      'Missing JWT_SECRET environment variable. Copy backend/.env.example to backend/.env and set a strong JWT_SECRET.'
    );
  }

  if (nodeEnv === 'production' && jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be at least 32 characters in production.');
  }

  return {
    NODE_ENV: nodeEnv,
    PORT: parsePort(source.PORT, 4000),
    DB_HOST: source.DB_HOST?.trim() || '127.0.0.1',
    DB_PORT: parsePort(source.DB_PORT, 3306),
    DB_USER: source.DB_USER?.trim() || 'root',
    DB_PASSWORD: source.DB_PASSWORD ?? '',
    DB_NAME: source.DB_NAME?.trim() || 'tea_cafe_db',
    JWT_SECRET: jwtSecret,
    JWT_EXPIRES_IN: source.JWT_EXPIRES_IN?.trim() || '24h',
    CORS_ORIGIN: source.CORS_ORIGIN?.trim() || '*',
    AI_API_KEY: source.AI_API_KEY?.trim() || '',
    AI_MODEL: source.AI_MODEL?.trim() || 'gemini-2.5-flash',
  };
}
