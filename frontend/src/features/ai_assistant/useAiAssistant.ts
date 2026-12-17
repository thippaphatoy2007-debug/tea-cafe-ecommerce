import { useCallback, useState } from 'react';
import { ApiClientError } from '../../core/apiClient';
import { aiAssistantRepository } from './AiAssistantRepository';
import { AiRecommendResponse, AiViewState } from './AiAssistantTypes';

export function useAiAssistant() {
  const [viewState, setViewState] = useState<AiViewState>('empty');
  const [prompt, setPrompt] = useState<string>('');
  const [result, setResult] = useState<AiRecommendResponse | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const askBarista = useCallback(
    async (customPrompt?: string) => {
      const text = (customPrompt ?? prompt).trim();
      if (!text) {
        setErrorMessage('กรุณาพิมพ์ความต้องการ เช่น "ไม่หวาน สดชื่น คาเฟอีนน้อย"');
        setViewState('error');
        return;
      }

      setViewState('loading');
      setErrorMessage(null);
      try {
        const res = await aiAssistantRepository.recommend(text);
        setResult(res);
        setViewState(res.recommendations.length === 0 ? 'empty' : 'success');
      } catch (err: unknown) {
        const msg =
          err instanceof ApiClientError ? err.message : 'ไม่สามารถติดต่อผู้ช่วยบาริสต้า AI ได้';
        setErrorMessage(msg);
        setViewState('error');
      }
    },
    [prompt]
  );

  return {
    viewState,
    prompt,
    setPrompt,
    result,
    errorMessage,
    askBarista,
  };
}
