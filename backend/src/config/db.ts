import mysql, { Pool, RowDataPacket } from 'mysql2/promise';
import { AppEnv } from './env';

let poolInstance: Pool | null = null;

export function createDbPool(env: AppEnv): Pool {
  if (poolInstance) {
    return poolInstance;
  }

  poolInstance = mysql.createPool({
    host: env.DB_HOST,
    port: env.DB_PORT,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: false,
  });

  return poolInstance;
}

export function getDbPool(): Pool {
  if (!poolInstance) {
    throw new Error('Database pool has not been initialized. Call createDbPool(env) first.');
  }
  return poolInstance;
}

export async function checkDatabaseHealth(pool: Pool): Promise<{ ok: boolean; latencyMs: number }> {
  const startedAt = Date.now();
  try {
    const [rows] = await pool.query<RowDataPacket[]>('SELECT 1 AS ok');
    const ok = Array.isArray(rows) && rows.length > 0 && Number(rows[0]?.ok) === 1;
    return { ok, latencyMs: Date.now() - startedAt };
  } catch {
    return { ok: false, latencyMs: Date.now() - startedAt };
  }
}

export async function closeDbPool(): Promise<void> {
  if (poolInstance) {
    await poolInstance.end();
    poolInstance = null;
  }
}
