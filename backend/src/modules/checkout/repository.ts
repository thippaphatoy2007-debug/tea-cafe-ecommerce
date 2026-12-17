import { Pool, PoolConnection, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

export interface CheckoutCartRow {
  id: number;
  product_id: number;
  quantity: number;
  temperature_option_id: number | null;
  sweetness_option_id: number | null;
  topping_option_ids_csv: string;
}

export interface LockedProductRow {
  id: number;
  name: string;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export interface CheckoutOptionRow {
  id: number;
  option_group: string;
  option_name: string;
  extra_price_satang: number;
}

export interface IdempotencyRecord {
  id: number;
  status: string;
  response_body: string | null;
}

export interface CheckoutTx {
  findIdempotencyKey(userId: number, key: string): Promise<IdempotencyRecord | null>;
  insertIdempotencyKey(userId: number, key: string, requestHash: string): Promise<number>;
  completeIdempotencyKey(id: number, orderId: number, responseBody: string): Promise<void>;
  findCartItemsForCheckout(userId: number): Promise<CheckoutCartRow[]>;
  lockProductForUpdate(productId: number): Promise<LockedProductRow | null>;
  findOptionsForProduct(productId: number, optionIds: number[]): Promise<CheckoutOptionRow[]>;
  decrementProductStock(productId: number, quantity: number): Promise<boolean>;
  insertOrder(input: {
    orderNumber: string;
    userId: number;
    pickupType: string;
    subtotalSatang: number;
    discountSatang: number;
    totalSatang: number;
    note: string | null;
  }): Promise<number>;
  insertOrderItem(input: {
    orderId: number;
    productId: number;
    productNameSnapshot: string;
    unitBasePriceSatang: number;
    optionsExtraSatang: number;
    unitTotalSatang: number;
    quantity: number;
    lineTotalSatang: number;
    selectedOptionsSnapshot: string;
  }): Promise<void>;
  clearCart(userId: number): Promise<void>;
}

export interface CheckoutRepository {
  runInTransaction<T>(fn: (tx: CheckoutTx) => Promise<T>): Promise<T>;
}

class MariaDbCheckoutTx implements CheckoutTx {
  constructor(private readonly conn: PoolConnection) {}

  async findIdempotencyKey(userId: number, key: string): Promise<IdempotencyRecord | null> {
    const [rows] = await this.conn.query<RowDataPacket[]>(
      `SELECT id, status, response_body
       FROM idempotency_keys
       WHERE user_id = ? AND idempotency_key = ?
       LIMIT 1 FOR UPDATE`,
      [userId, key]
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: Number(row.id),
      status: String(row.status),
      response_body: row.response_body ? String(row.response_body) : null,
    };
  }

  async insertIdempotencyKey(userId: number, key: string, requestHash: string): Promise<number> {
    const [res] = await this.conn.execute<ResultSetHeader>(
      `INSERT INTO idempotency_keys (user_id, idempotency_key, request_hash, status, expires_at)
       VALUES (?, ?, ?, 'processing', DATE_ADD(NOW(), INTERVAL 24 HOUR))`,
      [userId, key, requestHash]
    );
    return Number(res.insertId);
  }

  async completeIdempotencyKey(id: number, orderId: number, responseBody: string): Promise<void> {
    await this.conn.execute(
      `UPDATE idempotency_keys
       SET order_id = ?, status = 'completed', response_body = ?
       WHERE id = ?`,
      [orderId, responseBody, id]
    );
  }

  async findCartItemsForCheckout(userId: number): Promise<CheckoutCartRow[]> {
    const [rows] = await this.conn.query<RowDataPacket[]>(
      `SELECT id, product_id, quantity, temperature_option_id, sweetness_option_id, topping_option_ids_csv
       FROM cart_items
       WHERE user_id = ?
       ORDER BY id ASC`,
      [userId]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      product_id: Number(r.product_id),
      quantity: Number(r.quantity),
      temperature_option_id: r.temperature_option_id ? Number(r.temperature_option_id) : null,
      sweetness_option_id: r.sweetness_option_id ? Number(r.sweetness_option_id) : null,
      topping_option_ids_csv: String(r.topping_option_ids_csv ?? ''),
    }));
  }

  async lockProductForUpdate(productId: number): Promise<LockedProductRow | null> {
    // [K2 Security] ใช้ SELECT ... FOR UPDATE ล็อกแถวสินค้าใน Transaction กัน Race Condition
    const [rows] = await this.conn.query<RowDataPacket[]>(
      `SELECT id, name, base_price_satang, stock_qty, is_available
       FROM products
       WHERE id = ?
       LIMIT 1 FOR UPDATE`,
      [productId]
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: Number(row.id),
      name: String(row.name),
      base_price_satang: Number(row.base_price_satang),
      stock_qty: Number(row.stock_qty),
      is_available: Number(row.is_available),
    };
  }

  async findOptionsForProduct(productId: number, optionIds: number[]): Promise<CheckoutOptionRow[]> {
    if (optionIds.length === 0) return [];
    const placeholders = optionIds.map(() => '?').join(', ');
    const [rows] = await this.conn.query<RowDataPacket[]>(
      `SELECT id, option_group, option_name, extra_price_satang
       FROM product_options
       WHERE product_id = ? AND id IN (${placeholders}) AND is_available = 1`,
      [productId, ...optionIds]
    );
    return rows.map((r) => ({
      id: Number(r.id),
      option_group: String(r.option_group),
      option_name: String(r.option_name),
      extra_price_satang: Number(r.extra_price_satang),
    }));
  }

  async decrementProductStock(productId: number, quantity: number): Promise<boolean> {
    // [K2 Security] ตัดสต็อกแบบมีเงื่อนไข stock_qty >= ? เพื่อป้องกันสต็อกติดลบ
    const [res] = await this.conn.execute<ResultSetHeader>(
      `UPDATE products
       SET stock_qty = stock_qty - ?
       WHERE id = ? AND stock_qty >= ?`,
      [quantity, productId, quantity]
    );
    return res.affectedRows > 0;
  }

  async insertOrder(input: {
    orderNumber: string;
    userId: number;
    pickupType: string;
    subtotalSatang: number;
    discountSatang: number;
    totalSatang: number;
    note: string | null;
  }): Promise<number> {
    const [res] = await this.conn.execute<ResultSetHeader>(
      `INSERT INTO orders
       (order_number, user_id, status, pickup_type, subtotal_satang, discount_satang, total_satang, note)
       VALUES (?, ?, 'pending', ?, ?, ?, ?, ?)`,
      [
        input.orderNumber,
        input.userId,
        input.pickupType,
        input.subtotalSatang,
        input.discountSatang,
        input.totalSatang,
        input.note,
      ]
    );
    return Number(res.insertId);
  }

  async insertOrderItem(input: {
    orderId: number;
    productId: number;
    productNameSnapshot: string;
    unitBasePriceSatang: number;
    optionsExtraSatang: number;
    unitTotalSatang: number;
    quantity: number;
    lineTotalSatang: number;
    selectedOptionsSnapshot: string;
  }): Promise<void> {
    await this.conn.execute(
      `INSERT INTO order_items
       (order_id, product_id, product_name_snapshot, unit_base_price_satang, options_extra_satang,
        unit_total_satang, quantity, line_total_satang, selected_options_snapshot)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.orderId,
        input.productId,
        input.productNameSnapshot,
        input.unitBasePriceSatang,
        input.optionsExtraSatang,
        input.unitTotalSatang,
        input.quantity,
        input.lineTotalSatang,
        input.selectedOptionsSnapshot,
      ]
    );
  }

  async clearCart(userId: number): Promise<void> {
    await this.conn.execute(`DELETE FROM cart_items WHERE user_id = ?`, [userId]);
  }
}

export class MariaDbCheckoutRepository implements CheckoutRepository {
  constructor(private readonly dbPool: Pool) {}

  async runInTransaction<T>(fn: (tx: CheckoutTx) => Promise<T>): Promise<T> {
    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const tx = new MariaDbCheckoutTx(conn);
      const result = await fn(tx);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}
