import { apiClient } from '../../core/apiClient';
import { CartResponse } from './CartTypes';

export const cartRepository = {
  getCart(): Promise<CartResponse> {
    return apiClient.get<CartResponse>('/api/cart');
  },

  updateQuantity(itemId: number, quantity: number): Promise<CartResponse> {
    return apiClient.patch<CartResponse>(`/api/cart/items/${itemId}`, { quantity });
  },

  updateItem(
    itemId: number,
    payload: {
      quantity: number;
      temperatureOptionId: number | null;
      sweetnessOptionId: number | null;
      toppingOptionIds: number[];
    }
  ): Promise<CartResponse> {
    return apiClient.patch<CartResponse>(`/api/cart/items/${itemId}`, payload);
  },

  removeItem(itemId: number): Promise<CartResponse> {
    return apiClient.delete<CartResponse>(`/api/cart/items/${itemId}`);
  },
};
