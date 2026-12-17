import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

export interface CartProductInfo {
  id: number;
  name: string;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export interface CartOptionInfo {
  id: number;
  product_id: number;
  option_group: 'temperature' | 'sweetness' | 'topping';
  option_name: string;
  extra_price_satang: number;
  is_available: number;
}

export interface CartItemRowRecord {
  id: number;
  user_id: number;
  product_id: number;
  quantity: number;
  temperature_option_id: number | null;
  sweetness_option_id: number | null;
  topping_option_ids_csv: string;
  option_signature: string;
  product_name: string;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export interface CartRepository {
  findCartItemsByUserId(userId: number): Promise<CartItemRowRecord[]>;
  findCartItemByIdAndUser(id: number, userId: number): Promise<CartItemRowRecord | null>;
  findProductForCart(productId: number): Promise<CartProductInfo | null>;
  findOptionsByIdsForProduct(productId: number, optionIds: number[]): Promise<CartOptionInfo[]>;
  findExistingBySignature(
    userId: number,
    productId: number,
    signature: string
  ): Promise<CartItemRowRecord | null>;
  insertCartItem(input: {
    userId: number;
    productId: number;
    quantity: number;
    temperatureOptionId: number | null;
    sweetnessOptionId: number | null;
    toppingOptionIdsCsv: string;
    optionSignature: string;
  }): Promise<number>;
  updateCartItemQuantity(id: number, userId: number, quantity: number): Promise<boolean>;
  updateCartItem(input: {
    id: number;
    userId: number;
    quantity: number;
    temperatureOptionId: number | null;
    sweetnessOptionId: number | null;
    toppingOptionIdsCsv: string;
    optionSignature: string;
  }): Promise<boolean>;
  mergeCartItemIntoExisting(input: {
    sourceItemId: number;
    targetItemId: number;
    userId: number;
    mergedQuantity: number;
  }): Promise<boolean>;
  deleteCartItem(id: number, userId: number): Promise<boolean>;
  clearUserCart(userId: number): Promise<void>;
}

interface CartRow extends RowDataPacket {
  id: number;
  user_id: number;
  product_id: number;
  quantity: number;
  temperature_option_id: number | null;
  sweetness_option_id: number | null;
  topping_option_ids_csv: string;
  option_signature: string;
  product_name: string;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

interface ProductRow extends RowDataPacket {
  id: number;
  name: string;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

interface OptionRow extends RowDataPacket {
  id: number;
  product_id: number;
  option_group: string;
  option_name: string;
  extra_price_satang: number;
  is_available: number;
}

function mapCartRow(row: CartRow): CartItemRowRecord {
  return {
    id: Number(row.id),
    user_id: Number(row.user_id),
    product_id: Number(row.product_id),
    quantity: Number(row.quantity),
    temperature_option_id: row.temperature_option_id ? Number(row.temperature_option_id) : null,
    sweetness_option_id: row.sweetness_option_id ? Number(row.sweetness_option_id) : null,
    topping_option_ids_csv: row.topping_option_ids_csv ?? '',
    option_signature: row.option_signature ?? '',
    product_name: row.product_name,
    base_price_satang: Number(row.base_price_satang),
    stock_qty: Number(row.stock_qty),
    is_available: Number(row.is_available),
  };
}

export class MariaDbCartRepository implements CartRepository {
  constructor(private readonly dbPool: Pool) {}

  async findCartItemsByUserId(userId: number): Promise<CartItemRowRecord[]> {
    // [K2 Security] กรองด้วย user_id = ? จาก JWT เท่านั้น เพื่อป้องกัน IDOR
    const [rows] = await this.dbPool.query<CartRow[]>(
      `SELECT ci.id, ci.user_id, ci.product_id, ci.quantity,
              ci.temperature_option_id, ci.sweetness_option_id,
              ci.topping_option_ids_csv, ci.option_signature,
              p.name AS product_name, p.base_price_satang, p.stock_qty, p.is_available
       FROM cart_items ci
       INNER JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = ?
       ORDER BY ci.updated_at DESC, ci.id DESC`,
      [userId]
    );
    return rows.map(mapCartRow);
  }

  async findCartItemByIdAndUser(id: number, userId: number): Promise<CartItemRowRecord | null> {
    const [rows] = await this.dbPool.query<CartRow[]>(
      `SELECT ci.id, ci.user_id, ci.product_id, ci.quantity,
              ci.temperature_option_id, ci.sweetness_option_id,
              ci.topping_option_ids_csv, ci.option_signature,
              p.name AS product_name, p.base_price_satang, p.stock_qty, p.is_available
       FROM cart_items ci
       INNER JOIN products p ON p.id = ci.product_id
       WHERE ci.id = ? AND ci.user_id = ?
       LIMIT 1`,
      [id, userId]
    );
    return rows[0] ? mapCartRow(rows[0]) : null;
  }

  async findProductForCart(productId: number): Promise<CartProductInfo | null> {
    const [rows] = await this.dbPool.query<ProductRow[]>(
      `SELECT id, name, base_price_satang, stock_qty, is_available
       FROM products
       WHERE id = ?
       LIMIT 1`,
      [productId]
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: Number(row.id),
      name: row.name,
      base_price_satang: Number(row.base_price_satang),
      stock_qty: Number(row.stock_qty),
      is_available: Number(row.is_available),
    };
  }

  async findOptionsByIdsForProduct(productId: number, optionIds: number[]): Promise<CartOptionInfo[]> {
    if (optionIds.length === 0) return [];
    const placeholders = optionIds.map(() => '?').join(', ');
    const [rows] = await this.dbPool.query<OptionRow[]>(
      `SELECT id, product_id, option_group, option_name, extra_price_satang, is_available
       FROM product_options
       WHERE product_id = ? AND id IN (${placeholders}) AND is_available = 1`,
      [productId, ...optionIds]
    );
    return rows.map((row) => ({
      id: Number(row.id),
      product_id: Number(row.product_id),
      option_group:
        row.option_group === 'temperature' || row.option_group === 'sweetness'
          ? row.option_group
          : 'topping',
      option_name: row.option_name,
      extra_price_satang: Number(row.extra_price_satang),
      is_available: Number(row.is_available),
    }));
  }

  async findExistingBySignature(
    userId: number,
    productId: number,
    signature: string
  ): Promise<CartItemRowRecord | null> {
    const [rows] = await this.dbPool.query<CartRow[]>(
      `SELECT ci.id, ci.user_id, ci.product_id, ci.quantity,
              ci.temperature_option_id, ci.sweetness_option_id,
              ci.topping_option_ids_csv, ci.option_signature,
              p.name AS product_name, p.base_price_satang, p.stock_qty, p.is_available
       FROM cart_items ci
       INNER JOIN products p ON p.id = ci.product_id
       WHERE ci.user_id = ? AND ci.product_id = ? AND ci.option_signature = ?
       LIMIT 1`,
      [userId, productId, signature]
    );
    return rows[0] ? mapCartRow(rows[0]) : null;
  }

  async insertCartItem(input: {
    userId: number;
    productId: number;
    quantity: number;
    temperatureOptionId: number | null;
    sweetnessOptionId: number | null;
    toppingOptionIdsCsv: string;
    optionSignature: string;
  }): Promise<number> {
    const [result] = await this.dbPool.execute<ResultSetHeader>(
      `INSERT INTO cart_items
       (user_id, product_id, quantity, temperature_option_id, sweetness_option_id, topping_option_ids_csv, option_signature)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        input.userId,
        input.productId,
        input.quantity,
        input.temperatureOptionId,
        input.sweetnessOptionId,
        input.toppingOptionIdsCsv,
        input.optionSignature,
      ]
    );
    return Number(result.insertId);
  }

  async updateCartItemQuantity(id: number, userId: number, quantity: number): Promise<boolean> {
    // [K2 Security] บังคับ WHERE id = ? AND user_id = ? ป้องกันการแก้ตะกร้าของผู้อื่น
    const [result] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?`,
      [quantity, id, userId]
    );
    return result.affectedRows > 0;
  }

  async updateCartItem(input: {
    id: number;
    userId: number;
    quantity: number;
    temperatureOptionId: number | null;
    sweetnessOptionId: number | null;
    toppingOptionIdsCsv: string;
    optionSignature: string;
  }): Promise<boolean> {
    // [K2 Security] บังคับ WHERE id = ? AND user_id = ? ป้องกัน IDOR
    const [result] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE cart_items
       SET quantity = ?,
           temperature_option_id = ?,
           sweetness_option_id = ?,
           topping_option_ids_csv = ?,
           option_signature = ?
       WHERE id = ? AND user_id = ?`,
      [
        input.quantity,
        input.temperatureOptionId,
        input.sweetnessOptionId,
        input.toppingOptionIdsCsv,
        input.optionSignature,
        input.id,
        input.userId,
      ]
    );
    return result.affectedRows > 0;
  }

  async mergeCartItemIntoExisting(input: {
    sourceItemId: number;
    targetItemId: number;
    userId: number;
    mergedQuantity: number;
  }): Promise<boolean> {
    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [updateRes] = await conn.execute<ResultSetHeader>(
        `UPDATE cart_items SET quantity = ? WHERE id = ? AND user_id = ?`,
        [input.mergedQuantity, input.targetItemId, input.userId]
      );
      if (updateRes.affectedRows === 0) {
        await conn.rollback();
        return false;
      }
      const [delRes] = await conn.execute<ResultSetHeader>(
        `DELETE FROM cart_items WHERE id = ? AND user_id = ?`,
        [input.sourceItemId, input.userId]
      );
      if (delRes.affectedRows === 0) {
        await conn.rollback();
        return false;
      }
      await conn.commit();
      return true;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async deleteCartItem(id: number, userId: number): Promise<boolean> {
    const [result] = await this.dbPool.execute<ResultSetHeader>(
      `DELETE FROM cart_items WHERE id = ? AND user_id = ?`,
      [id, userId]
    );
    return result.affectedRows > 0;
  }

  async clearUserCart(userId: number): Promise<void> {
    await this.dbPool.execute(`DELETE FROM cart_items WHERE user_id = ?`, [userId]);
  }
}
