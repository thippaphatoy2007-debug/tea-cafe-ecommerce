import { Pool, RowDataPacket } from 'mysql2/promise';

export interface OrderSummaryRecord {
  id: number;
  order_number: string;
  user_id: number;
  status: string;
  pickup_type: string;
  total_satang: number;
  item_count: number;
  created_at: Date;
}

export interface OrderDetailRecord {
  id: number;
  order_number: string;
  user_id: number;
  status: string;
  pickup_type: string;
  subtotal_satang: number;
  discount_satang: number;
  total_satang: number;
  note: string | null;
  created_at: Date;
}

export interface OrderItemRecord {
  id: number;
  product_id: number;
  product_name_snapshot: string;
  unit_total_satang: number;
  quantity: number;
  line_total_satang: number;
  selected_options_snapshot: string;
}

export interface OrdersRepository {
  findOrdersByUserId(userId: number, status?: string): Promise<OrderSummaryRecord[]>;
  findOrderByIdAndUser(orderId: number, userId: number): Promise<OrderDetailRecord | null>;
  findOrderItems(orderId: number): Promise<OrderItemRecord[]>;
}

interface OrderSummaryRow extends RowDataPacket {
  id: number;
  order_number: string;
  user_id: number;
  status: string;
  pickup_type: string;
  total_satang: number;
  item_count: number;
  created_at: Date;
}

interface OrderDetailRow extends RowDataPacket {
  id: number;
  order_number: string;
  user_id: number;
  status: string;
  pickup_type: string;
  subtotal_satang: number;
  discount_satang: number;
  total_satang: number;
  note: string | null;
  created_at: Date;
}

interface OrderItemRow extends RowDataPacket {
  id: number;
  product_id: number;
  product_name_snapshot: string;
  unit_total_satang: number;
  quantity: number;
  line_total_satang: number;
  selected_options_snapshot: string;
}

export class MariaDbOrdersRepository implements OrdersRepository {
  constructor(private readonly dbPool: Pool) {}

  async findOrdersByUserId(userId: number, status?: string): Promise<OrderSummaryRecord[]> {
    const params: Array<string | number> = [userId];
    let statusSql = '';
    if (status) {
      statusSql = 'AND o.status = ?';
      params.push(status);
    }

    // [K2 Security] กรองด้วย o.user_id = ? จาก JWT เท่านั้น เพื่อป้องกัน IDOR
    const [rows] = await this.dbPool.query<OrderSummaryRow[]>(
      `SELECT o.id, o.order_number, o.user_id, o.status, o.pickup_type, o.total_satang, o.created_at,
              COALESCE(SUM(oi.quantity), 0) AS item_count
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       WHERE o.user_id = ? ${statusSql}
       GROUP BY o.id
       ORDER BY o.created_at DESC, o.id DESC`,
      params
    );

    return rows.map((r) => ({
      id: Number(r.id),
      order_number: r.order_number,
      user_id: Number(r.user_id),
      status: r.status,
      pickup_type: r.pickup_type,
      total_satang: Number(r.total_satang),
      item_count: Number(r.item_count),
      created_at: r.created_at,
    }));
  }

  async findOrderByIdAndUser(orderId: number, userId: number): Promise<OrderDetailRecord | null> {
    // [K2 Security] บังคับ WHERE id = ? AND user_id = ? ป้องกันผู้ใช้ A ดูออเดอร์ของ B
    const [rows] = await this.dbPool.query<OrderDetailRow[]>(
      `SELECT id, order_number, user_id, status, pickup_type, subtotal_satang, discount_satang,
              total_satang, note, created_at
       FROM orders
       WHERE id = ? AND user_id = ?
       LIMIT 1`,
      [orderId, userId]
    );

    const row = rows[0];
    if (!row) return null;

    return {
      id: Number(row.id),
      order_number: row.order_number,
      user_id: Number(row.user_id),
      status: row.status,
      pickup_type: row.pickup_type,
      subtotal_satang: Number(row.subtotal_satang),
      discount_satang: Number(row.discount_satang),
      total_satang: Number(row.total_satang),
      note: row.note,
      created_at: row.created_at,
    };
  }

  async findOrderItems(orderId: number): Promise<OrderItemRecord[]> {
    const [rows] = await this.dbPool.query<OrderItemRow[]>(
      `SELECT id, product_id, product_name_snapshot, unit_total_satang, quantity,
              line_total_satang, selected_options_snapshot
       FROM order_items
       WHERE order_id = ?
       ORDER BY id ASC`,
      [orderId]
    );

    return rows.map((r) => ({
      id: Number(r.id),
      product_id: Number(r.product_id),
      product_name_snapshot: r.product_name_snapshot,
      unit_total_satang: Number(r.unit_total_satang),
      quantity: Number(r.quantity),
      line_total_satang: Number(r.line_total_satang),
      selected_options_snapshot: r.selected_options_snapshot,
    }));
  }
}
