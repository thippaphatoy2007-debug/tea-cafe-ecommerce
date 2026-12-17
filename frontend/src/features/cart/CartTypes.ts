export interface CartSelectedOption {
  id: number;
  name: string;
  extraPriceSatang: number;
}

export interface CartItem {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  stockQty: number;
  unitBasePriceSatang: number;
  optionsExtraSatang: number;
  unitTotalSatang: number;
  lineTotalSatang: number;
  selectedOptions: {
    temperature: CartSelectedOption | null;
    sweetness: CartSelectedOption | null;
    toppings: CartSelectedOption[];
  };
}

export interface CartResponse {
  items: CartItem[];
  summary: {
    totalItems: number;
    subtotalSatang: number;
  };
}

export type CartViewState = 'loading' | 'success' | 'empty' | 'error';
