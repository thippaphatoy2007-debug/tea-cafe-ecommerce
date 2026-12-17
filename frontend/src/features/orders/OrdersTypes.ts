export interface OrderSummary {
  id: number;
  orderNumber: string;
  status: string;
  pickupType: string;
  totalSatang: number;
  itemCount: number;
  createdAt: string;
}

export interface OrderDetail extends OrderSummary {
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

export type OrdersViewState = 'loading' | 'success' | 'empty' | 'error';
