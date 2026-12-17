export interface AiRecommendation {
  productId: number;
  name: string;
  basePriceSatang: number;
  reason: string;
  suggestedTemperature: string;
  suggestedSweetness: string;
}

export interface AiRecommendResponse {
  reply: string;
  mode: 'ai' | 'fallback';
  recommendations: AiRecommendation[];
}

export type AiViewState = 'empty' | 'loading' | 'success' | 'error';
