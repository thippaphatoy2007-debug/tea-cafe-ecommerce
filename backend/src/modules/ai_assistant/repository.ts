import { Pool, RowDataPacket } from 'mysql2/promise';

export interface AiProductCandidate {
  id: number;
  name: string;
  description: string;
  tea_profile: string;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export interface AiLogInsert {
  userId: number;
  userPrompt: string;
  sanitizedPrompt: string;
  recommendedProductIds: string;
  aiResponse: string;
  isBlocked: boolean;
  blockReason: string | null;
  latencyMs: number;
}

export interface AiAssistantRepository {
  findAvailableProducts(): Promise<AiProductCandidate[]>;
  findValidProductsByIds(ids: number[]): Promise<AiProductCandidate[]>;
  insertAiLog(log: AiLogInsert): Promise<void>;
}

interface ProductRow extends RowDataPacket {
  id: number;
  name: string;
  description: string;
  tea_profile: string;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export class MariaDbAiAssistantRepository implements AiAssistantRepository {
  constructor(private readonly dbPool: Pool) {}

  async findAvailableProducts(): Promise<AiProductCandidate[]> {
    const [rows] = await this.dbPool.query<ProductRow[]>(
      `SELECT id, name, description, tea_profile, base_price_satang, stock_qty, is_available
       FROM products
       WHERE is_available = 1 AND stock_qty > 0
       ORDER BY id ASC`
    );
    return rows.map((r) => ({
      id: Number(r.id),
      name: r.name,
      description: r.description,
      tea_profile: r.tea_profile,
      base_price_satang: Number(r.base_price_satang),
      stock_qty: Number(r.stock_qty),
      is_available: Number(r.is_available),
    }));
  }

  async findValidProductsByIds(ids: number[]): Promise<AiProductCandidate[]> {
    if (ids.length === 0) return [];
    const placeholders = ids.map(() => '?').join(', ');
    // [K3 Anti-Hallucination] ตรวจสอบว่า productId ที่ AI แนะนำมีอยู่จริงและพร้อมขายใน DB เสมอ
    const [rows] = await this.dbPool.query<ProductRow[]>(
      `SELECT id, name, description, tea_profile, base_price_satang, stock_qty, is_available
       FROM products
       WHERE id IN (${placeholders}) AND is_available = 1 AND stock_qty > 0`,
      ids
    );
    return rows.map((r) => ({
      id: Number(r.id),
      name: r.name,
      description: r.description,
      tea_profile: r.tea_profile,
      base_price_satang: Number(r.base_price_satang),
      stock_qty: Number(r.stock_qty),
      is_available: Number(r.is_available),
    }));
  }

  async insertAiLog(log: AiLogInsert): Promise<void> {
    await this.dbPool.execute(
      `INSERT INTO ai_logs
       (user_id, user_prompt, sanitized_prompt, recommended_product_ids, ai_response, is_blocked, block_reason, latency_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        log.userId,
        log.userPrompt,
        log.sanitizedPrompt,
        log.recommendedProductIds,
        log.aiResponse,
        log.isBlocked ? 1 : 0,
        log.blockReason,
        log.latencyMs,
      ]
    );
  }
}
