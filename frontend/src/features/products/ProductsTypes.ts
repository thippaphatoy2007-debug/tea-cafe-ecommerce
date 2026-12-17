export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
}

export interface ProductSummary {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  slug: string;
  description: string;
  teaProfile: string;
  imageUrl: string | null;
  basePriceSatang: number;
  stockQty: number;
  isAvailable: boolean;
}

export interface ProductOption {
  id: number;
  optionName: string;
  extraPriceSatang: number;
  isDefault: boolean;
}

export interface ProductDetail extends ProductSummary {
  options: {
    temperature: ProductOption[];
    sweetness: ProductOption[];
    topping: ProductOption[];
  };
}

export type ProductsViewState = 'loading' | 'success' | 'empty' | 'error';
