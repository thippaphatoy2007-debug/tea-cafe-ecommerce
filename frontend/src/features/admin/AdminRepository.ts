import { apiClient } from '../../core/apiClient';
import { AdminOrder, AdminProduct } from './AdminTypes';

export const adminRepository = {
  async getOrders(): Promise<AdminOrder[]> {
    const res = await apiClient.get<{ orders: AdminOrder[] }>('/api/admin/orders');
    return res.orders;
  },

  async updateOrderStatus(orderId: number, status: string): Promise<void> {
    await apiClient.patch(`/api/admin/orders/${orderId}/status`, { status });
  },

  async getProducts(): Promise<AdminProduct[]> {
    const res = await apiClient.get<{ products: AdminProduct[] }>('/api/admin/products');
    return res.products;
  },

  async createProduct(payload: {
    categoryId: number;
    name: string;
    basePriceSatang: number;
    stockQty: number;
    imageUrl?: string | null;
  }): Promise<{ id: number }> {
    return apiClient.post<{ id: number }>('/api/admin/products', payload);
  },

  async updateProduct(
    productId: number,
    payload: {
      categoryId?: number;
      name?: string;
      description?: string;
      teaProfile?: string;
      basePriceSatang?: number;
      stockQty?: number;
      imageUrl?: string | null;
      isAvailable?: boolean;
    }
  ): Promise<void> {
    await apiClient.patch(`/api/admin/products/${productId}`, payload);
  },

  async adjustProductStock(productId: number, delta: number): Promise<{ stockQty: number }> {
    return apiClient.patch<{ ok: boolean; stockQty: number }>(
      `/api/admin/products/${productId}/stock`,
      { delta }
    );
  },

  async uploadProductImage(
    productId: number,
    imageAsset: { uri: string; mimeType?: string | null; fileName?: string | null }
  ): Promise<{ imageUrl: string }> {
    return apiClient.uploadMultipart<{ imageUrl: string }>(
      `/api/admin/products/${productId}/image`,
      imageAsset,
      'image'
    );
  },

  async deleteProduct(
    productId: number
  ): Promise<{ ok: boolean; deleted: boolean; softDisabled: boolean; message: string }> {
    return apiClient.delete<{
      ok: boolean;
      deleted: boolean;
      softDisabled: boolean;
      message: string;
    }>(`/api/admin/products/${productId}`);
  },
};
