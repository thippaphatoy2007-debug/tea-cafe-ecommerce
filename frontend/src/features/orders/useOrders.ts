import { useCallback, useEffect, useState } from 'react';
import { ApiClientError } from '../../core/apiClient';
import { ordersRepository } from './OrdersRepository';
import { OrderDetail, OrderSummary, OrdersViewState } from './OrdersTypes';

export function useOrders() {
  const [viewState, setViewState] = useState<OrdersViewState>('loading');
  const [orders, setOrders] = useState<OrderSummary[]>([]);
  const [selectedOrder, setSelectedOrder] = useState<OrderDetail | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadOrders = useCallback(async () => {
    setViewState('loading');
    setErrorMessage(null);
    try {
      const list = await ordersRepository.getOrders();
      setOrders(list);
      setViewState(list.length === 0 ? 'empty' : 'success');
    } catch (err: unknown) {
      const msg = err instanceof ApiClientError ? err.message : 'ไม่สามารถโหลดประวัติออเดอร์ได้';
      setErrorMessage(msg);
      setViewState('error');
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const openOrderDetail = useCallback(async (id: number) => {
    try {
      const detail = await ordersRepository.getOrderDetail(id);
      setSelectedOrder(detail);
    } catch (err: unknown) {
      const msg = err instanceof ApiClientError ? err.message : 'ไม่สามารถโหลดรายละเอียดออเดอร์ได้';
      setErrorMessage(msg);
    }
  }, []);

  const closeOrderDetail = useCallback(() => {
    setSelectedOrder(null);
  }, []);

  return {
    viewState,
    orders,
    selectedOrder,
    errorMessage,
    loadOrders,
    openOrderDetail,
    closeOrderDetail,
  };
}
