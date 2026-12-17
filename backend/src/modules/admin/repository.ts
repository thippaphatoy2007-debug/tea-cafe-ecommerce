import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

export interface AdminOrderRecord {
  id: number;
  order_number: string;
  user_id: number;
  customer_name: string;
  status: string;
  total_satang: number;
  created_at: Date;
}

export interface AdminProductRecord {
  id: number;
  category_id: number;
  name: string;
  slug: string;
  description: string;
  tea_profile: string;
  image_url: string | null;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export interface AdminRepository {
  findAllOrders(status?: string): Promise<AdminOrderRecord[]>;
  updateOrderStatus(orderId: number, status: string): Promise<boolean>;
  findAllProducts(): Promise<AdminProductRecord[]>;
  findProductById(productId: number): Promise<AdminProductRecord | null>;
  productExists(productId: number): Promise<boolean>;
  categoryExists(categoryId: number): Promise<boolean>;
  hasOrderItemsForProduct(productId: number): Promise<boolean>;
  createProduct(input: {
    categoryId: number;
    name: string;
    slug: string;
    description: string;
    teaProfile: string;
    imageUrl: string | null;
    basePriceSatang: number;
    stockQty: number;
    isAvailable: boolean;
  }): Promise<number>;
  updateProduct(
    productId: number,
    fields: {
      categoryId?: number;
      name?: string;
      description?: string;
      teaProfile?: string;
      imageUrl?: string | null;
      basePriceSatang?: number;
      stockQty?: number;
      isAvailable?: boolean;
    }
  ): Promise<boolean>;
  adjustProductStockByDelta(productId: number, delta: number): Promise<'ok' | 'negative' | 'not_found'>;
  softDisableProduct(productId: number): Promise<boolean>;
  deleteProductCompletely(productId: number): Promise<boolean>;
}

interface OrderRow extends RowDataPacket {
  id: number;
  order_number: string;
  user_id: number;
  customer_name: string;
  status: string;
  total_satang: number;
  created_at: Date;
}

interface ProductRow extends RowDataPacket {
  id: number;
  category_id: number;
  name: string;
  slug: string;
  description: string;
  tea_profile: string;
  image_url: string | null;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export class MariaDbAdminRepository implements AdminRepository {
  constructor(private readonly dbPool: Pool) {}

  async findAllOrders(status?: string): Promise<AdminOrderRecord[]> {
    const params: string[] = [];
    const whereSql = status ? 'WHERE o.status = ?' : '';
    if (status) params.push(status);

    const [rows] = await this.dbPool.query<OrderRow[]>(
      `SELECT o.id, o.order_number, o.user_id, u.name AS customer_name,
              o.status, o.total_satang, o.created_at
       FROM orders o
       INNER JOIN users u ON u.id = o.user_id
       ${whereSql}
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );

    return rows.map((r) => ({
      id: Number(r.id),
      order_number: r.order_number,
      user_id: Number(r.user_id),
      customer_name: r.customer_name,
      status: r.status,
      total_satang: Number(r.total_satang),
      created_at: r.created_at,
    }));
  }

  async updateOrderStatus(orderId: number, status: string): Promise<boolean> {
    const [res] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE orders SET status = ? WHERE id = ?`,
      [status, orderId]
    );
    return res.affectedRows > 0;
  }

  async findAllProducts(): Promise<AdminProductRecord[]> {
    const [rows] = await this.dbPool.query<ProductRow[]>(
      `SELECT id, category_id, name, slug, description, tea_profile, image_url,
              base_price_satang, stock_qty, is_available
       FROM products
       ORDER BY id DESC`
    );
    return rows.map((r) => ({
      id: Number(r.id),
      category_id: Number(r.category_id),
      name: r.name,
      slug: r.slug,
      description: r.description,
      tea_profile: r.tea_profile,
      image_url: r.image_url,
      base_price_satang: Number(r.base_price_satang),
      stock_qty: Number(r.stock_qty),
      is_available: Number(r.is_available),
    }));
  }

  async findProductById(productId: number): Promise<AdminProductRecord | null> {
    const [rows] = await this.dbPool.query<ProductRow[]>(
      `SELECT id, category_id, name, slug, description, tea_profile, image_url,
              base_price_satang, stock_qty, is_available
       FROM products
       WHERE id = ?
       LIMIT 1`,
      [productId]
    );
    const r = rows[0];
    if (!r) return null;
    return {
      id: Number(r.id),
      category_id: Number(r.category_id),
      name: r.name,
      slug: r.slug,
      description: r.description,
      tea_profile: r.tea_profile,
      image_url: r.image_url,
      base_price_satang: Number(r.base_price_satang),
      stock_qty: Number(r.stock_qty),
      is_available: Number(r.is_available),
    };
  }

  async productExists(productId: number): Promise<boolean> {
    const [rows] = await this.dbPool.query<RowDataPacket[]>(
      `SELECT id FROM products WHERE id = ? LIMIT 1`,
      [productId]
    );
    return rows.length > 0;
  }

  async categoryExists(categoryId: number): Promise<boolean> {
    const [rows] = await this.dbPool.query<RowDataPacket[]>(
      `SELECT id FROM categories WHERE id = ? AND is_active = 1 LIMIT 1`,
      [categoryId]
    );
    return rows.length > 0;
  }

  async hasOrderItemsForProduct(productId: number): Promise<boolean> {
    const [rows] = await this.dbPool.query<RowDataPacket[]>(
      `SELECT id FROM order_items WHERE product_id = ? LIMIT 1`,
      [productId]
    );
    return rows.length > 0;
  }

  async createProduct(input: {
    categoryId: number;
    name: string;
    slug: string;
    description: string;
    teaProfile: string;
    imageUrl: string | null;
    basePriceSatang: number;
    stockQty: number;
    isAvailable: boolean;
  }): Promise<number> {
    const [res] = await this.dbPool.execute<ResultSetHeader>(
      `INSERT INTO products
       (category_id, name, slug, description, tea_profile, image_url, base_price_satang, stock_qty, is_available)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        input.categoryId,
        input.name,
        input.slug,
        input.description,
        input.teaProfile,
        input.imageUrl,
        input.basePriceSatang,
        input.stockQty,
        input.isAvailable ? 1 : 0,
      ]
    );
    return Number(res.insertId);
  }

  async updateProduct(
    productId: number,
    fields: {
      categoryId?: number;
      name?: string;
      description?: string;
      teaProfile?: string;
      imageUrl?: string | null;
      basePriceSatang?: number;
      stockQty?: number;
      isAvailable?: boolean;
    }
  ): Promise<boolean> {
    const sets: string[] = [];
    const params: Array<string | number | null> = [];

    if (fields.categoryId !== undefined) {
      sets.push('category_id = ?');
      params.push(fields.categoryId);
    }
    if (fields.name !== undefined) {
      sets.push('name = ?');
      params.push(fields.name);
    }
    if (fields.description !== undefined) {
      sets.push('description = ?');
      params.push(fields.description);
    }
    if (fields.teaProfile !== undefined) {
      sets.push('tea_profile = ?');
      params.push(fields.teaProfile);
    }
    if (fields.imageUrl !== undefined) {
      sets.push('image_url = ?');
      params.push(fields.imageUrl);
    }
    if (fields.basePriceSatang !== undefined) {
      sets.push('base_price_satang = ?');
      params.push(fields.basePriceSatang);
    }
    if (fields.stockQty !== undefined) {
      sets.push('stock_qty = ?');
      params.push(fields.stockQty);
    }
    if (fields.isAvailable !== undefined) {
      sets.push('is_available = ?');
      params.push(fields.isAvailable ? 1 : 0);
    }

    if (sets.length === 0) return false;
    params.push(productId);

    const [res] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE products SET ${sets.join(', ')} WHERE id = ?`,
      params
    );
    return res.affectedRows > 0;
  }

  async adjustProductStockByDelta(
    productId: number,
    delta: number
  ): Promise<'ok' | 'negative' | 'not_found'> {
    // อัปเดตแบบ Atomic ใน SQL พร้อมเงื่อนไข stock_qty + delta >= 0 เพื่อกันสต็อกติดลบ
    const [res] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE products
       SET stock_qty = stock_qty + ?
       WHERE id = ? AND stock_qty + ? >= 0`,
      [delta, productId, delta]
    );
    if (res.affectedRows > 0) {
      return 'ok';
    }
    const exists = await this.productExists(productId);
    return exists ? 'negative' : 'not_found';
  }

  async softDisableProduct(productId: number): Promise<boolean> {
    const [res] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE products SET is_available = 0 WHERE id = ?`,
      [productId]
    );
    return res.affectedRows > 0;
  }

  async deleteProductCompletely(productId: number): Promise<boolean> {
    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();
      await conn.execute(`DELETE FROM cart_items WHERE product_id = ?`, [productId]);
      const [res] = await conn.execute<ResultSetHeader>(
        `DELETE FROM products WHERE id = ?`,
        [productId]
      );
      if (res.affectedRows === 0) {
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
}
