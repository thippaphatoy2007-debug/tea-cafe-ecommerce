import { apiClient } from '../../core/apiClient';
import { CartResponse } from '../cart/CartTypes';
import { CheckoutOrder, PickupType } from './CheckoutTypes';

export const checkoutRepository = {
  getCartSummary(): Promise<CartResponse> {
    return apiClient.get<CartResponse>('/api/cart');
  },

  submitCheckout(
    idempotencyKey: string,
    payload: { pickupType: PickupType; note?: string }
  ): Promise<{ order: CheckoutOrder }> {
    // [K2 Security] ส่งเฉพาะ idempotencyKey, pickupType, note (ห้ามส่ง totalPrice จากแอป)
    return apiClient.post<{ order: CheckoutOrder }>('/api/checkout', payload, {
      headers: { 'Idempotency-Key': idempotencyKey },
    });
  },
};
