import { useCallback, useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { ApiClientError } from '../../core/apiClient';
import { productsRepository } from '../products/ProductsRepository';
import { Category } from '../products/ProductsTypes';
import { adminRepository } from './AdminRepository';
import { AdminOrder, AdminProduct, AdminViewState } from './AdminTypes';

export function useAdmin(isAdmin: boolean) {
  const [viewState, setViewState] = useState<AdminViewState>('loading');
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState<boolean>(false);

  const loadAll = useCallback(async () => {
    if (!isAdmin) {
      setViewState('error');
      setErrorMessage('หน้านี้สำหรับผู้ดูแลร้านเท่านั้น');
      return;
    }

    setViewState('loading');
    setErrorMessage(null);
    try {
      const [ord, prod, cats] = await Promise.all([
        adminRepository.getOrders(),
        adminRepository.getProducts(),
        productsRepository.getCategories().catch(() => [] as Category[]),
      ]);
      setOrders(ord);
      setProducts(prod);
      setCategories(cats);
      setViewState(ord.length === 0 && prod.length === 0 ? 'empty' : 'success');
    } catch (err: unknown) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลการจัดการร้านได้ กรุณาลองใหม่อีกครั้ง';
      setErrorMessage(msg);
      setViewState('error');
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const changeOrderStatus = useCallback(
    async (orderId: number, status: string) => {
      setIsBusy(true);
      try {
        await adminRepository.updateOrderStatus(orderId, status);
        await loadAll();
      } catch (err: unknown) {
        Alert.alert('แจ้งเตือน', err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ');
      } finally {
        setIsBusy(false);
      }
    },
    [loadAll]
  );

  const addProduct = useCallback(
    async (input: {
      name: string;
      priceSatangText: string;
      stockText: string;
      imageUrlInput: string;
      pickedImage: { uri: string; mimeType?: string | null; fileName?: string | null } | null;
    }): Promise<boolean> => {
      const basePriceSatang = Number.parseInt(input.priceSatangText, 10);
      const stockQty = Number.parseInt(input.stockText, 10);
      if (
        !input.name.trim() ||
        !Number.isInteger(basePriceSatang) ||
        basePriceSatang < 0 ||
        !Number.isInteger(stockQty) ||
        stockQty < 0
      ) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'กรุณากรอกชื่อเมนู ราคา (สตางค์) และสต็อกให้ถูกต้อง');
        return false;
      }

      const trimmedUrl = input.imageUrlInput.trim();
      if (trimmedUrl && !/^https?:\/\/[^\s]+$/i.test(trimmedUrl)) {
        Alert.alert('ลิงก์รูปภาพไม่ถูกต้อง', 'ลิงก์รูปภาพต้องขึ้นต้นด้วย https:// หรือ http://');
        return false;
      }

      setIsBusy(true);
      try {
        const created = await adminRepository.createProduct({
          categoryId: 1,
          name: input.name.trim(),
          basePriceSatang,
          stockQty,
          imageUrl: trimmedUrl || null,
        });

        if (input.pickedImage) {
          await adminRepository.uploadProductImage(created.id, input.pickedImage);
        }

        await loadAll();
        Alert.alert('สำเร็จ', 'เพิ่มเมนูเครื่องดื่มเรียบร้อยแล้ว');
        return true;
      } catch (err: unknown) {
        Alert.alert('แจ้งเตือน', err instanceof Error ? err.message : 'เพิ่มเมนูไม่สำเร็จ');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [loadAll]
  );

  const uploadImageForExistingProduct = useCallback(
    async (
      productId: number,
      pickedImage: { uri: string; mimeType?: string | null; fileName?: string | null }
    ) => {
      setIsBusy(true);
      try {
        await adminRepository.uploadProductImage(productId, pickedImage);
        await loadAll();
        Alert.alert('สำเร็จ', 'อัปโหลดรูปสินค้าเรียบร้อยแล้ว');
      } catch (err: unknown) {
        Alert.alert('แจ้งเตือน', err instanceof Error ? err.message : 'อัปโหลดรูปสินค้าไม่สำเร็จ');
      } finally {
        setIsBusy(false);
      }
    },
    [loadAll]
  );

  const adjustStockDelta = useCallback(
    async (productId: number, delta: number) => {
      if (delta === 0) return;
      setIsBusy(true);
      try {
        await adminRepository.adjustProductStock(productId, delta);
        await loadAll();
      } catch (err: unknown) {
        Alert.alert('แจ้งเตือน', err instanceof Error ? err.message : 'ปรับสต็อกไม่สำเร็จ');
      } finally {
        setIsBusy(false);
      }
    },
    [loadAll]
  );

  const updateProductDetails = useCallback(
    async (
      productId: number,
      input: {
        name: string;
        description: string;
        teaProfile: string;
        categoryId: number;
        priceBahtText: string;
        stockText: string;
        isAvailable: boolean;
      }
    ): Promise<boolean> => {
      const trimmedName = input.name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 160) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'ชื่อสินค้าต้องมีความยาว 2 ถึง 160 ตัวอักษร');
        return false;
      }

      const baht = Number(input.priceBahtText.trim());
      if (!input.priceBahtText.trim() || !Number.isFinite(baht) || baht < 0) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'กรุณากรอกราคา (หน่วย: บาท) ให้ถูกต้อง เช่น 75 หรือ 75.50');
        return false;
      }
      const basePriceSatang = Math.round(baht * 100);

      const stockQty = Number.parseInt(input.stockText.trim(), 10);
      if (!Number.isInteger(stockQty) || stockQty < 0 || String(stockQty) !== input.stockText.trim()) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'จำนวนสต็อกต้องเป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป');
        return false;
      }

      setIsBusy(true);
      try {
        await adminRepository.updateProduct(productId, {
          name: trimmedName,
          description: input.description.trim() || trimmedName,
          teaProfile: input.teaProfile.trim(),
          categoryId: input.categoryId,
          basePriceSatang,
          stockQty,
          isAvailable: input.isAvailable,
        });
        await loadAll();
        Alert.alert('สำเร็จ', 'บันทึกการแก้ไขข้อมูลสินค้าเรียบร้อยแล้ว');
        return true;
      } catch (err: unknown) {
        Alert.alert('แจ้งเตือน', err instanceof Error ? err.message : 'แก้ไขสินค้าไม่สำเร็จ');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [loadAll]
  );

  const toggleProductAvailability = useCallback(
    async (productId: number, nextAvailable: boolean) => {
      setIsBusy(true);
      try {
        await adminRepository.updateProduct(productId, { isAvailable: nextAvailable });
        await loadAll();
      } catch (err: unknown) {
        Alert.alert('แจ้งเตือน', err instanceof Error ? err.message : 'เปลี่ยนสถานะการขายไม่สำเร็จ');
      } finally {
        setIsBusy(false);
      }
    },
    [loadAll]
  );

  const confirmDeleteProduct = useCallback(
    (productId: number, name: string) => {
      Alert.alert(
        'ยืนยันการลบสินค้า',
        `คุณต้องการลบสินค้า "${name}" ใช่หรือไม่? (หากสินค้านี้เคยถูกสั่งซื้อแล้ว ระบบจะเปลี่ยนเป็นปิดการขายให้แทน)`,
        [
          { text: 'ยกเลิก', style: 'cancel' },
          {
            text: 'ลบสินค้า',
            style: 'destructive',
            onPress: () => {
              void (async () => {
                setIsBusy(true);
                try {
                  const res = await adminRepository.deleteProduct(productId);
                  await loadAll();
                  if (res.message) {
                    Alert.alert('แจ้งเตือน', res.message);
                  }
                } catch (err: unknown) {
                  Alert.alert('แจ้งเตือน', err instanceof Error ? err.message : 'ลบสินค้าไม่สำเร็จ');
                } finally {
                  setIsBusy(false);
                }
              })();
            },
          },
        ]
      );
    },
    [loadAll]
  );

  return {
    viewState,
    orders,
    products,
    categories,
    errorMessage,
    isBusy,
    loadAll,
    changeOrderStatus,
    addProduct,
    uploadImageForExistingProduct,
    adjustStockDelta,
    updateProductDetails,
    toggleProductAvailability,
    confirmDeleteProduct,
  };
}
