import { Pool, RowDataPacket } from 'mysql2/promise';

export interface CategoryRecord {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}

export interface ProductRecord {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  slug: string;
  description: string;
  tea_profile: string;
  image_url: string | null;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

export interface ProductOptionRecord {
  id: number;
  product_id: number;
  option_group: 'temperature' | 'sweetness' | 'topping';
  option_name: string;
  extra_price_satang: number;
  is_default: number;
  sort_order: number;
}

export interface ProductFilter {
  categoryId?: number;
  search?: string;
  onlyAvailable?: boolean;
}

export interface ProductsRepository {
  findActiveCategories(): Promise<CategoryRecord[]>;
  findProducts(filter: ProductFilter): Promise<ProductRecord[]>;
  findProductById(id: number): Promise<ProductRecord | null>;
  findOptionsByProductId(productId: number): Promise<ProductOptionRecord[]>;
}

interface CategoryRow extends RowDataPacket {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sort_order: number;
}

interface ProductRow extends RowDataPacket {
  id: number;
  category_id: number;
  category_name: string;
  name: string;
  slug: string;
  description: string;
  tea_profile: string;
  image_url: string | null;
  base_price_satang: number;
  stock_qty: number;
  is_available: number;
}

interface ProductOptionRow extends RowDataPacket {
  id: number;
  product_id: number;
  option_group: string;
  option_name: string;
  extra_price_satang: number;
  is_default: number;
  sort_order: number;
}

export class MariaDbProductsRepository implements ProductsRepository {
  constructor(private readonly dbPool: Pool) {}

  async findActiveCategories(): Promise<CategoryRecord[]> {
    const [rows] = await this.dbPool.query<CategoryRow[]>(
      `SELECT id, name, slug, description, sort_order
       FROM categories
       WHERE is_active = 1
       ORDER BY sort_order ASC, id ASC`
    );

    return rows.map((row) => ({
      id: Number(row.id),
      name: row.name,
      slug: row.slug,
      description: row.description,
      sort_order: Number(row.sort_order),
    }));
  }

  async findProducts(filter: ProductFilter): Promise<ProductRecord[]> {
    const conditions: string[] = [];
    const params: Array<string | number> = [];

    if (filter.onlyAvailable !== false) {
      conditions.push('p.is_available = 1');
    }

    if (filter.categoryId !== undefined) {
      conditions.push('p.category_id = ?');
      params.push(filter.categoryId);
    }

    if (filter.search) {
      // [K2 Security] ใช้ Parameterized Query (?) กับ LIKE เพื่อป้องกัน SQL Injection จากช่องค้นหา
      conditions.push('(p.name LIKE ? OR p.tea_profile LIKE ?)');
      const keyword = `%${filter.search}%`;
      params.push(keyword, keyword);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await this.dbPool.query<ProductRow[]>(
      `SELECT p.id, p.category_id, c.name AS category_name, p.name, p.slug,
              p.description, p.tea_profile, p.image_url,
              p.base_price_satang, p.stock_qty, p.is_available
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       ${whereClause}
       ORDER BY c.sort_order ASC, p.id ASC`,
      params
    );

    return rows.map((row) => ({
      id: Number(row.id),
      category_id: Number(row.category_id),
      category_name: row.category_name,
      name: row.name,
      slug: row.slug,
      description: row.description,
      tea_profile: row.tea_profile,
      image_url: row.image_url,
      base_price_satang: Number(row.base_price_satang),
      stock_qty: Number(row.stock_qty),
      is_available: Number(row.is_available),
    }));
  }

  async findProductById(id: number): Promise<ProductRecord | null> {
    const [rows] = await this.dbPool.query<ProductRow[]>(
      `SELECT p.id, p.category_id, c.name AS category_name, p.name, p.slug,
              p.description, p.tea_profile, p.image_url,
              p.base_price_satang, p.stock_qty, p.is_available
       FROM products p
       INNER JOIN categories c ON c.id = p.category_id
       WHERE p.id = ?
       LIMIT 1`,
      [id]
    );

    const row = rows[0];
    if (!row) return null;

    return {
      id: Number(row.id),
      category_id: Number(row.category_id),
      category_name: row.category_name,
      name: row.name,
      slug: row.slug,
      description: row.description,
      tea_profile: row.tea_profile,
      image_url: row.image_url,
      base_price_satang: Number(row.base_price_satang),
      stock_qty: Number(row.stock_qty),
      is_available: Number(row.is_available),
    };
  }

  async findOptionsByProductId(productId: number): Promise<ProductOptionRecord[]> {
    const [rows] = await this.dbPool.query<ProductOptionRow[]>(
      `SELECT id, product_id, option_group, option_name, extra_price_satang, is_default, sort_order
       FROM product_options
       WHERE product_id = ? AND is_available = 1
       ORDER BY sort_order ASC, id ASC`,
      [productId]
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
      is_default: Number(row.is_default),
      sort_order: Number(row.sort_order),
    }));
  }
}
