import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { ApiClientError } from '../../core/apiClient';
import { cartRepository } from './CartRepository';
import { CartResponse, CartViewState } from './CartTypes';

export function useCart(onCartCountChanged?: (count: number) => void) {
  const [viewState, setViewState] = useState<CartViewState>('loading');
  const [cart, setCart] = useState<CartResponse>({
    items: [],
    summary: { totalItems: 0, subtotalSatang: 0 },
  });
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [busyItemId, setBusyItemId] = useState<number | null>(null);

  const onCartCountChangedRef = useRef(onCartCountChanged);
  useEffect(() => {
    onCartCountChangedRef.current = onCartCountChanged;
  }, [onCartCountChanged]);

  const loadCart = useCallback(async () => {
    setViewState('loading');
    setErrorMessage(null);
    try {
      const data = await cartRepository.getCart();
      setCart(data);
      onCartCountChangedRef.current?.(data.summary.totalItems);
      setViewState(data.items.length === 0 ? 'empty' : 'success');
    } catch (err: unknown) {
      const msg = err instanceof ApiClientError ? err.message : 'ไม่สามารถโหลดตะกร้าสินค้าได้';
      setErrorMessage(msg);
      setViewState('error');
    }
  }, []);

  useEffect(() => {
    void loadCart();
  }, [loadCart]);

  const changeQuantity = useCallback(async (itemId: number, nextQuantity: number) => {
    if (nextQuantity < 1 || nextQuantity > 99) return;
    setBusyItemId(itemId);
    try {
      const updated = await cartRepository.updateQuantity(itemId, nextQuantity);
      setCart(updated);
      onCartCountChangedRef.current?.(updated.summary.totalItems);
      setViewState(updated.items.length === 0 ? 'empty' : 'success');
    } catch (err: unknown) {
      const msg = err instanceof ApiClientError ? err.message : 'อัปเดตจำนวนไม่สำเร็จ';
      Alert.alert('แจ้งเตือน', msg);
    } finally {
      setBusyItemId(null);
    }
  }, []);

  const editCartItem = useCallback(
    async (
      itemId: number,
      payload: {
        quantity: number;
        temperatureOptionId: number | null;
        sweetnessOptionId: number | null;
        toppingOptionIds: number[];
      }
    ): Promise<boolean> => {
      setBusyItemId(itemId);
      try {
        const updated = await cartRepository.updateItem(itemId, payload);
        setCart(updated);
        onCartCountChangedRef.current?.(updated.summary.totalItems);
        setViewState(updated.items.length === 0 ? 'empty' : 'success');
        return true;
      } catch (err: unknown) {
        const msg = err instanceof ApiClientError ? err.message : 'แก้ไขรายการสินค้าไม่สำเร็จ';
        Alert.alert('แจ้งเตือน', msg);
        return false;
      } finally {
        setBusyItemId(null);
      }
    },
    []
  );

  const confirmRemoveItem = useCallback((itemId: number, productName: string) => {
    Alert.alert('ยืนยันการลบสินค้า', `ต้องการลบ "${productName}" ออกจากตะกร้าใช่หรือไม่?`, [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ลบออก',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusyItemId(itemId);
            try {
              const updated = await cartRepository.removeItem(itemId);
              setCart(updated);
              onCartCountChangedRef.current?.(updated.summary.totalItems);
              setViewState(updated.items.length === 0 ? 'empty' : 'success');
            } catch (err: unknown) {
              const msg = err instanceof ApiClientError ? err.message : 'ลบสินค้าไม่สำเร็จ';
              Alert.alert('แจ้งเตือน', msg);
            } finally {
              setBusyItemId(null);
            }
          })();
        },
      },
    ]);
  }, []);

  return {
    viewState,
    cart,
    errorMessage,
    busyItemId,
    loadCart,
    changeQuantity,
    editCartItem,
    confirmRemoveItem,
  };
}
