import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../src/middlewares/errorHandler';
import {
  OrderDetailRecord,
  OrderItemRecord,
  OrdersRepository,
  OrderSummaryRecord,
} from '../src/modules/orders/repository';
import { OrdersService } from '../src/modules/orders/service';

class InMemoryOrdersRepository implements OrdersRepository {
  private orders: OrderDetailRecord[] = [
    {
      id: 101,
      order_number: 'TC-20261217-1001',
      user_id: 1,
      status: 'pending',
      pickup_type: 'pickup',
      subtotal_satang: 8500,
      discount_satang: 0,
      total_satang: 8500,
      note: null,
      created_at: new Date('2026-12-17T06:00:00Z'),
    },
  ];

  async findOrdersByUserId(userId: number): Promise<OrderSummaryRecord[]> {
    return this.orders
      .filter((o) => o.user_id === userId)
      .map((o) => ({ ...o, item_count: 1 }));
  }

  async findOrderByIdAndUser(orderId: number, userId: number): Promise<OrderDetailRecord | null> {
    return this.orders.find((o) => o.id === orderId && o.user_id === userId) ?? null;
  }

  async findOrderItems(): Promise<OrderItemRecord[]> {
    return [
      {
        id: 1,
        product_id: 1,
        product_name_snapshot: 'Uji Matcha Latte',
        unit_total_satang: 8500,
        quantity: 1,
        line_total_satang: 8500,
        selected_options_snapshot: 'เย็น',
      },
    ];
  }
}

test('orders prevents IDOR when user B tries to view user A order detail', async () => {
  const repo = new InMemoryOrdersRepository();
  const service = new OrdersService(repo);

  const ownerOrder = await service.getOrderDetail(1, 101);
  assert.equal(ownerOrder.orderNumber, 'TC-20261217-1001');

  await assert.rejects(
    () => service.getOrderDetail(2, 101),
    (err: unknown) => err instanceof AppError && err.statusCode === 404 && err.code === 'ORDER_NOT_FOUND'
  );
});
