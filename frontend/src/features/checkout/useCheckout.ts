import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiClientError } from '../../core/apiClient';
import { CartResponse } from '../cart/CartTypes';
import { checkoutRepository } from './CheckoutRepository';
import { CheckoutOrder, CheckoutViewState, PickupType } from './CheckoutTypes';

function createIdempotencyKey(): string {
  return `tc-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function useCheckout() {
  const [viewState, setViewState] = useState<CheckoutViewState>('loading');
  const [cart, setCart] = useState<CartResponse>({
    items: [],
    summary: { totalItems: 0, subtotalSatang: 0 },
  });
  const [pickupType, setPickupType] = useState<PickupType>('pickup');
  const [note, setNote] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [createdOrder, setCreatedOrder] = useState<CheckoutOrder | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const idempotencyKeyRef = useRef<string>(createIdempotencyKey());

  const loadSummary = useCallback(async () => {
    setViewState('loading');
    setErrorMessage(null);
    try {
      const data = await checkoutRepository.getCartSummary();
      setCart(data);
      setViewState(data.items.length === 0 ? 'empty' : 'ready');
    } catch (err: unknown) {
      const msg =
        err instanceof ApiClientError ? err.message : 'ไม่สามารถโหลดสรุปคำสั่งซื้อได้';
      setErrorMessage(msg);
      setViewState('error');
    }
  }, []);

  useEffect(() => {
    void loadSummary();
  }, [loadSummary]);

  const placeOrder = useCallback(async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      const res = await checkoutRepository.submitCheckout(idempotencyKeyRef.current, {
        pickupType,
        note: note.trim() || undefined,
      });
      setCreatedOrder(res.order);
      idempotencyKeyRef.current = createIdempotencyKey();
      setViewState('success');
    } catch (err: unknown) {
      const msg =
        err instanceof ApiClientError ? err.message : 'ไม่สามารถยืนยันคำสั่งซื้อได้';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  }, [isSubmitting, note, pickupType]);

  return {
    viewState,
    cart,
    pickupType,
    setPickupType,
    note,
    setNote,
    isSubmitting,
    createdOrder,
    errorMessage,
    loadSummary,
    placeOrder,
  };
}
