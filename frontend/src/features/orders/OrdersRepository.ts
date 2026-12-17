import { apiClient } from '../../core/apiClient';
import { OrderDetail, OrderSummary } from './OrdersTypes';

export const ordersRepository = {
  async getOrders(): Promise<OrderSummary[]> {
    const res = await apiClient.get<{ orders: OrderSummary[] }>('/api/orders');
    return res.orders;
  },

  async getOrderDetail(id: number): Promise<OrderDetail> {
    const res = await apiClient.get<{ order: OrderDetail }>(`/api/orders/${id}`);
    return res.order;
  },
};
