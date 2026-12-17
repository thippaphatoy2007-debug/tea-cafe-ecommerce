export interface AdminOrder {
  id: number;
  orderNumber: string;
  userId: number;
  customerName: string;
  status: string;
  totalSatang: number;
  createdAt: string;
}

export interface AdminProduct {
  id: number;
  categoryId: number;
  name: string;
  slug: string;
  description: string;
  teaProfile: string;
  imageUrl: string | null;
  basePriceSatang: number;
  stockQty: number;
  isAvailable: boolean;
}

export type AdminViewState = 'loading' | 'success' | 'empty' | 'error';
