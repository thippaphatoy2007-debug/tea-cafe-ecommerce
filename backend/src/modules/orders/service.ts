import { AppError } from '../../middlewares/errorHandler';
import { OrdersRepository } from './repository';

const ALLOWED_STATUSES = new Set(['pending', 'preparing', 'ready', 'completed', 'cancelled']);

export interface OrderSummaryDto {
  id: number;
  orderNumber: string;
  status: string;
  pickupType: string;
  totalSatang: number;
  itemCount: number;
  createdAt: string;
}

export interface OrderDetailDto extends OrderSummaryDto {
  subtotalSatang: number;
  discountSatang: number;
  note: string | null;
  items: Array<{
    id: number;
    productId: number;
    productNameSnapshot: string;
    unitTotalSatang: number;
    quantity: number;
    lineTotalSatang: number;
    selectedOptionsSnapshot: string;
  }>;
}

export class OrdersService {
  constructor(private readonly repository: OrdersRepository) {}

  async listOrders(userId: number, rawStatus?: unknown): Promise<OrderSummaryDto[]> {
    let status: string | undefined;
    if (typeof rawStatus === 'string' && rawStatus.trim()) {
      if (!ALLOWED_STATUSES.has(rawStatus.trim())) {
        throw new AppError(400, 'VALIDATION_ERROR', 'สถานะออเดอร์ไม่ถูกต้อง');
      }
      status = rawStatus.trim();
    }

    const rows = await this.repository.findOrdersByUserId(userId, status);
    return rows.map((r) => ({
      id: r.id,
      orderNumber: r.order_number,
      status: r.status,
      pickupType: r.pickup_type,
      totalSatang: r.total_satang,
      itemCount: r.item_count,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async getOrderDetail(userId: number, rawOrderId: unknown): Promise<OrderDetailDto> {
    const orderId = Number(rawOrderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสออเดอร์ไม่ถูกต้อง');
    }

    // [K2 Security] ค้นหาโดยระบุทั้ง orderId และ userId เพื่อกัน IDOR
    const order = await this.repository.findOrderByIdAndUser(orderId, userId);
    if (!order) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'ไม่พบคำสั่งซื้อของคุณ');
    }

    const items = await this.repository.findOrderItems(order.id);
    const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

    return {
      id: order.id,
      orderNumber: order.order_number,
      status: order.status,
      pickupType: order.pickup_type,
      subtotalSatang: order.subtotal_satang,
      discountSatang: order.discount_satang,
      totalSatang: order.total_satang,
      note: order.note,
      itemCount,
      createdAt: new Date(order.created_at).toISOString(),
      items: items.map((i) => ({
        id: i.id,
        productId: i.product_id,
        productNameSnapshot: i.product_name_snapshot,
        unitTotalSatang: i.unit_total_satang,
        quantity: i.quantity,
        lineTotalSatang: i.line_total_satang,
        selectedOptionsSnapshot: i.selected_options_snapshot,
      })),
    };
  }
}
