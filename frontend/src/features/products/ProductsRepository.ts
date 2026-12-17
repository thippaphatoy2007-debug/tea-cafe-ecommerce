import { apiClient } from '../../core/apiClient';
import { Category, ProductDetail, ProductSummary } from './ProductsTypes';

export const productsRepository = {
  async getCategories(): Promise<Category[]> {
    const res = await apiClient.get<{ categories: Category[] }>('/api/products/categories', {
      skipAuth: true,
    });
    return res.categories;
  },

  async getProducts(params: { categoryId?: number | null; search?: string }): Promise<ProductSummary[]> {
    const queryParts: string[] = [];
    if (params.categoryId) {
      queryParts.push(`categoryId=${encodeURIComponent(String(params.categoryId))}`);
    }
    if (params.search && params.search.trim()) {
      queryParts.push(`search=${encodeURIComponent(params.search.trim().slice(0, 80))}`);
    }
    const qs = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';
    const res = await apiClient.get<{ products: ProductSummary[] }>(`/api/products${qs}`, {
      skipAuth: true,
    });
    return res.products;
  },

  async getProductDetail(id: number): Promise<ProductDetail> {
    const res = await apiClient.get<{ product: ProductDetail }>(`/api/products/${id}`, {
      skipAuth: true,
    });
    return res.product;
  },
};
