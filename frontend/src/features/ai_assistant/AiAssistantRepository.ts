import { apiClient } from '../../core/apiClient';
import { AiRecommendResponse } from './AiAssistantTypes';

export const aiAssistantRepository = {
  recommend(prompt: string): Promise<AiRecommendResponse> {
    return apiClient.post<AiRecommendResponse>('/api/ai_assistant/recommend', { prompt });
  },
};
