export type PickupType = 'pickup' | 'delivery';

export interface CheckoutOrder {
  id: number;
  orderNumber: string;
  status: string;
  pickupType: PickupType;
  subtotalSatang: number;
  discountSatang: number;
  totalSatang: number;
  note: string | null;
  createdAt: string;
}

export type CheckoutViewState = 'loading' | 'ready' | 'empty' | 'success' | 'error';
