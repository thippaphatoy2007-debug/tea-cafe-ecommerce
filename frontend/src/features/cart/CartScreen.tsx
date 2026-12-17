import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { ApiClientError } from '../../core/apiClient';
import { formatSatangToBaht } from '../../core/currency';
import { buttonShadow, cardShadow, colors, radius, spacing, touchTarget, typography } from '../../core/theme';
import { productsRepository } from '../products/ProductsRepository';
import { ProductDetail } from '../products/ProductsTypes';
import { CartItem } from './CartTypes';
import { useCart } from './useCart';

interface CartScreenProps {
  onProceedToCheckout?: () => void;
  onCartCountChanged?: (count: number) => void;
  onGoToMenu?: () => void;
}

export function CartScreen({
  onProceedToCheckout,
  onCartCountChanged,
  onGoToMenu,
}: CartScreenProps) {
  const {
    viewState,
    cart,
    errorMessage,
    busyItemId,
    loadCart,
    changeQuantity,
    editCartItem,
    confirmRemoveItem,
  } = useCart(onCartCountChanged);

  // Modal แก้ไขตัวเลือกและจำนวนสินค้าในตะกร้า
  const [editingItem, setEditingItem] = useState<CartItem | null>(null);
  const [editingProduct, setEditingProduct] = useState<ProductDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [selectedTempId, setSelectedTempId] = useState<number | null>(null);
  const [selectedSweetId, setSelectedSweetId] = useState<number | null>(null);
  const [selectedToppingIds, setSelectedToppingIds] = useState<number[]>([]);
  const [editQty, setEditQty] = useState<number>(1);
  const [savingEdit, setSavingEdit] = useState(false);

  const closeEditModal = () => {
    if (savingEdit) return;
    setEditingItem(null);
    setEditingProduct(null);
    setDetailError(null);
  };

  useEffect(() => {
    if (!editingItem) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeEditModal();
      return true;
    });
    return () => sub.remove();
  }, [editingItem, savingEdit]);

  const openEditModal = async (item: CartItem) => {
    setEditingItem(item);
    setEditingProduct(null);
    setDetailError(null);
    setDetailLoading(true);
    setSelectedTempId(item.selectedOptions.temperature?.id ?? null);
    setSelectedSweetId(item.selectedOptions.sweetness?.id ?? null);
    setSelectedToppingIds(item.selectedOptions.toppings.map((t) => t.id));
    setEditQty(item.quantity);

    try {
      const detail = await productsRepository.getProductDetail(item.productId);
      setEditingProduct(detail);
      if (item.selectedOptions.temperature === null && detail.options.temperature.length > 0) {
        const defTemp =
          detail.options.temperature.find((o) => o.isDefault) ?? detail.options.temperature[0];
        setSelectedTempId(defTemp?.id ?? null);
      }
      if (item.selectedOptions.sweetness === null && detail.options.sweetness.length > 0) {
        const defSweet =
          detail.options.sweetness.find((o) => o.isDefault) ?? detail.options.sweetness[0];
        setSelectedSweetId(defSweet?.id ?? null);
      }
    } catch (err: unknown) {
      setDetailError(
        err instanceof ApiClientError ? err.message : 'ไม่สามารถโหลดตัวเลือกเครื่องดื่มได้'
      );
    } finally {
      setDetailLoading(false);
    }
  };

  const toggleEditTopping = (id: number) => {
    setSelectedToppingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const calculateEditEstimatedSatang = (product: ProductDetail): number => {
    const tempExtra =
      product.options.temperature.find((o) => o.id === selectedTempId)?.extraPriceSatang ?? 0;
    const sweetExtra =
      product.options.sweetness.find((o) => o.id === selectedSweetId)?.extraPriceSatang ?? 0;
    const toppingExtra = product.options.topping
      .filter((o) => selectedToppingIds.includes(o.id))
      .reduce((sum, o) => sum + o.extraPriceSatang, 0);
    return (product.basePriceSatang + tempExtra + sweetExtra + toppingExtra) * editQty;
  };

  const handleSaveEdit = async () => {
    if (!editingItem || savingEdit) return;
    setSavingEdit(true);
    try {
      const ok = await editCartItem(editingItem.id, {
        quantity: editQty,
        temperatureOptionId: selectedTempId,
        sweetnessOptionId: selectedSweetId,
        toppingOptionIds: selectedToppingIds,
      });
      if (ok) {
        setEditingItem(null);
        setEditingProduct(null);
        setDetailError(null);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const renderItem = ({ item }: { item: CartItem }) => {
    const busy = busyItemId === item.id;
    const optionSummary = [
      item.selectedOptions.temperature?.name,
      item.selectedOptions.sweetness?.name,
      ...item.selectedOptions.toppings.map((t) => t.name),
    ]
      .filter(Boolean)
      .join(' • ');

    return (
      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <View style={styles.infoCol}>
            <Text style={styles.productName}>{item.productName}</Text>
            {optionSummary ? <Text style={styles.optionText}>{optionSummary}</Text> : null}
            <Text style={styles.unitPrice}>
              {formatSatangToBaht(item.unitTotalSatang)} / แก้ว
            </Text>
          </View>
          <Text style={styles.lineTotal}>{formatSatangToBaht(item.lineTotalSatang)}</Text>
        </View>

        <View style={styles.actionsRow}>
          <View style={styles.qtyGroup}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`ลดจำนวน ${item.productName}`}
              disabled={busy || item.quantity <= 1}
              onPress={() => void changeQuantity(item.id, item.quantity - 1)}
              style={[styles.qtyBtn, (busy || item.quantity <= 1) && styles.disabled]}
            >
              <Text style={styles.qtyBtnText}>-</Text>
            </Pressable>
            <Text style={styles.qtyValue}>{item.quantity}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`เพิ่มจำนวน ${item.productName}`}
              disabled={busy || item.quantity >= item.stockQty || item.quantity >= 99}
              onPress={() => void changeQuantity(item.id, item.quantity + 1)}
              style={[
                styles.qtyBtn,
                (busy || item.quantity >= item.stockQty || item.quantity >= 99) && styles.disabled,
              ]}
            >
              <Text style={styles.qtyBtnText}>+</Text>
            </Pressable>
          </View>

          <View style={styles.rightBtnsGroup}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`แก้ไข ${item.productName}`}
              disabled={busy}
              onPress={() => void openEditModal(item)}
              style={[styles.editBtn, busy && styles.disabled]}
            >
              <Ionicons name="create-outline" size={16} color={colors.primary} />
              <Text style={styles.editBtnText}>แก้ไข</Text>
            </Pressable>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`ลบ ${item.productName} ออกจากตะกร้า`}
              disabled={busy}
              onPress={() => confirmRemoveItem(item.id, item.productName)}
              style={[styles.deleteBtn, busy && styles.disabled]}
            >
              <Ionicons name="trash-outline" size={16} color={colors.error} />
              <Text style={styles.deleteBtnText}>ลบ</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.headerBlock}>
        <Text style={styles.pageTitle}>ตะกร้าของฉัน</Text>
      </View>

      {viewState === 'loading' && (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>กำลังโหลดตะกร้าสินค้า...</Text>
        </View>
      )}

      {viewState === 'error' && (
        <View style={styles.centerBox}>
          <Ionicons name="bag-handle-outline" size={44} color={colors.textSecondary} />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ลองโหลดตะกร้าใหม่อีกครั้ง"
            onPress={() => void loadCart()}
            style={styles.retryBtn}
          >
            <Text style={styles.retryBtnText}>ลองใหม่อีกครั้ง</Text>
          </Pressable>
        </View>
      )}

      {viewState === 'empty' && (
        <View style={styles.centerBox}>
          <Ionicons name="bag-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.stateText}>ยังไม่มีเครื่องดื่มในตะกร้า</Text>
          {onGoToMenu && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ไปเลือกเมนูเครื่องดื่ม"
              onPress={onGoToMenu}
              style={styles.checkoutBtn}
            >
              <Text style={styles.checkoutBtnText}>เลือกเมนูเครื่องดื่ม</Text>
            </Pressable>
          )}
        </View>
      )}

      {viewState === 'success' && (
        <>
          <FlatList
            data={cart.items}
            keyExtractor={(item) => String(item.id)}
            renderItem={renderItem}
            contentContainerStyle={styles.listContent}
          />
          <View style={styles.summaryBar}>
            <View style={styles.summaryInfo}>
              <Text style={styles.summaryLabel}>
                ยอดโดยประมาณ ({cart.summary.totalItems} แก้ว)
              </Text>
              <Text style={styles.summaryTotal}>
                {formatSatangToBaht(cart.summary.subtotalSatang)}
              </Text>
              <Text style={styles.summaryNote}>ราคาสุทธิยืนยันจากระบบเมื่อสั่งซื้อ</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ชำระเงินและสั่งซื้อ"
              onPress={onProceedToCheckout}
              style={styles.checkoutBtn}
            >
              <Text style={styles.checkoutBtnText}>สั่งซื้อ</Text>
            </Pressable>
          </View>
        </>
      )}

      {/* Modal: แก้ไขตัวเลือกและจำนวนสินค้าในตะกร้า */}
      <Modal
        visible={Boolean(editingItem)}
        animationType="slide"
        transparent
        onRequestClose={closeEditModal}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {detailLoading && (
              <View style={styles.modalCenterBox}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.stateText}>กำลังโหลดตัวเลือกเครื่องดื่ม...</Text>
              </View>
            )}

            {detailError && !detailLoading && (
              <View style={styles.modalCenterBox}>
                <Text style={styles.errorText}>{detailError}</Text>
                <Pressable onPress={closeEditModal} style={styles.retryBtn}>
                  <Text style={styles.retryBtnText}>ปิด</Text>
                </Pressable>
              </View>
            )}

            {editingProduct && !detailLoading && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.modalTitle}>{editingProduct.name}</Text>
                <Text style={styles.modalSubPrice}>
                  ราคาเริ่มต้น {formatSatangToBaht(editingProduct.basePriceSatang)}
                </Text>

                {editingProduct.options.temperature.length > 0 && (
                  <>
                    <Text style={styles.optionGroupTitle}>รูปแบบ (ร้อน / เย็น / ปั่น)</Text>
                    <View style={styles.optionWrap}>
                      {editingProduct.options.temperature.map((opt) => {
                        const active = selectedTempId === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            accessibilityRole="button"
                            accessibilityLabel={`เลือกรูปแบบ ${opt.optionName}`}
                            disabled={savingEdit}
                            onPress={() => setSelectedTempId(opt.id)}
                            style={[styles.optionChip, active && styles.optionChipActive]}
                          >
                            <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                              {opt.optionName}
                              {opt.extraPriceSatang > 0
                                ? ` +${formatSatangToBaht(opt.extraPriceSatang)}`
                                : ''}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}

                {editingProduct.options.sweetness.length > 0 && (
                  <>
                    <Text style={styles.optionGroupTitle}>ระดับความหวาน</Text>
                    <View style={styles.optionWrap}>
                      {editingProduct.options.sweetness.map((opt) => {
                        const active = selectedSweetId === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            accessibilityRole="button"
                            accessibilityLabel={`เลือกระดับความหวาน ${opt.optionName}`}
                            disabled={savingEdit}
                            onPress={() => setSelectedSweetId(opt.id)}
                            style={[styles.optionChip, active && styles.optionChipActive]}
                          >
                            <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                              {opt.optionName}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}

                {editingProduct.options.topping.length > 0 && (
                  <>
                    <Text style={styles.optionGroupTitle}>ท็อปปิ้งเพิ่มเติม</Text>
                    <View style={styles.optionWrap}>
                      {editingProduct.options.topping.map((opt) => {
                        const active = selectedToppingIds.includes(opt.id);
                        return (
                          <Pressable
                            key={opt.id}
                            accessibilityRole="button"
                            accessibilityLabel={`เลือกท็อปปิ้ง ${opt.optionName}`}
                            disabled={savingEdit}
                            onPress={() => toggleEditTopping(opt.id)}
                            style={[styles.optionChip, active && styles.optionChipActive]}
                          >
                            <Text style={[styles.optionChipText, active && styles.optionChipTextActive]}>
                              {opt.optionName} +{formatSatangToBaht(opt.extraPriceSatang)}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </>
                )}

                <Text style={styles.optionGroupTitle}>จำนวนแก้ว (คงเหลือ {editingProduct.stockQty})</Text>
                <View style={styles.qtyGroup}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="ลดจำนวนแก้ว"
                    disabled={savingEdit || editQty <= 1}
                    onPress={() => setEditQty((q) => Math.max(1, q - 1))}
                    style={[styles.qtyBtn, (savingEdit || editQty <= 1) && styles.disabled]}
                  >
                    <Text style={styles.qtyBtnText}>-</Text>
                  </Pressable>
                  <Text style={styles.qtyValue}>{editQty}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="เพิ่มจำนวนแก้ว"
                    disabled={savingEdit || editQty >= editingProduct.stockQty || editQty >= 99}
                    onPress={() =>
                      setEditQty((q) => Math.min(99, editingProduct.stockQty, q + 1))
                    }
                    style={[
                      styles.qtyBtn,
                      (savingEdit || editQty >= editingProduct.stockQty || editQty >= 99) &&
                        styles.disabled,
                    ]}
                  >
                    <Text style={styles.qtyBtnText}>+</Text>
                  </Pressable>
                </View>

                <View style={styles.modalEstimateRow}>
                  <Text style={styles.modalEstimateLabel}>ราคาประเมินรายการนี้</Text>
                  <Text style={styles.modalEstimateValue}>
                    {formatSatangToBaht(calculateEditEstimatedSatang(editingProduct))}
                  </Text>
                </View>

                <View style={styles.modalFooter}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="ยกเลิกการแก้ไขรายการ"
                    disabled={savingEdit}
                    onPress={closeEditModal}
                    style={[styles.modalCancelBtn, savingEdit && styles.disabled]}
                  >
                    <Text style={styles.modalCancelText}>ยกเลิก</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="บันทึกการแก้ไขรายการ"
                    disabled={savingEdit || editingProduct.stockQty < editQty}
                    onPress={() => void handleSaveEdit()}
                    style={[
                      styles.modalSaveBtn,
                      (savingEdit || editingProduct.stockQty < editQty) && styles.disabled,
                    ]}
                  >
                    {savingEdit ? (
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    ) : (
                      <Text style={styles.modalSaveText}>บันทึกการแก้ไข</Text>
                    )}
                  </Pressable>
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerBlock: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  pageTitle: { color: colors.primary, fontSize: typography.title, fontWeight: '700' },
  listContent: { padding: spacing.md, gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    ...cardShadow,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
  infoCol: { flex: 1, gap: spacing.xs },
  productName: { color: colors.textPrimary, fontSize: typography.subtitle, fontWeight: '700' },
  optionText: { color: colors.textSecondary, fontSize: typography.caption },
  unitPrice: { color: colors.textSecondary, fontSize: typography.caption },
  lineTotal: { color: colors.primary, fontSize: typography.subtitle, fontWeight: '700' },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  rightBtnsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  qtyGroup: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  qtyBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyBtnText: { color: colors.textPrimary, fontSize: typography.subtitle, fontWeight: '700' },
  qtyValue: {
    color: colors.textPrimary,
    fontSize: typography.body,
    fontWeight: '700',
    minWidth: 24,
    textAlign: 'center',
  },
  editBtn: {
    flexDirection: 'row',
    gap: 4,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  editBtnText: { color: colors.primary, fontWeight: '700' },
  deleteBtn: {
    flexDirection: 'row',
    gap: 4,
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  deleteBtnText: { color: colors.error, fontWeight: '700' },
  summaryBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.border,
    ...cardShadow,
  },
  summaryInfo: { flex: 1, paddingRight: spacing.sm },
  summaryLabel: { color: colors.textSecondary, fontSize: typography.caption },
  summaryTotal: { color: colors.primary, fontSize: typography.title, fontWeight: '700' },
  summaryNote: { color: colors.textSecondary, fontSize: 11 },
  checkoutBtn: {
    minWidth: 116,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    ...buttonShadow,
  },
  checkoutBtnText: { color: colors.onPrimary, fontSize: typography.body, fontWeight: '700' },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  stateText: { color: colors.textSecondary, fontSize: typography.body, textAlign: 'center' },
  errorText: { color: colors.error, fontSize: typography.body, textAlign: 'center' },
  retryBtn: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    justifyContent: 'center',
    ...buttonShadow,
  },
  retryBtnText: { color: colors.onAccent, fontWeight: '700' },
  disabled: { opacity: 0.45 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    maxHeight: '86%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  modalCenterBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
  },
  modalSubPrice: {
    color: colors.primary,
    fontSize: typography.subtitle,
    fontWeight: '700',
    marginTop: 2,
    marginBottom: spacing.sm,
  },
  optionGroupTitle: {
    color: colors.textPrimary,
    fontSize: typography.body,
    fontWeight: '700',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  optionChip: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    justifyContent: 'center',
  },
  optionChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionChipText: {
    color: colors.textPrimary,
    fontSize: typography.caption,
    fontWeight: '600',
  },
  optionChipTextActive: {
    color: colors.onPrimary,
  },
  modalEstimateRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderColor: colors.border,
  },
  modalEstimateLabel: {
    color: colors.textSecondary,
    fontSize: typography.body,
    fontWeight: '600',
  },
  modalEstimateValue: {
    color: colors.primary,
    fontSize: typography.title,
    fontWeight: '700',
  },
  modalFooter: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  modalCancelBtn: {
    minWidth: 96,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  modalCancelText: {
    color: colors.textPrimary,
    fontWeight: '700',
  },
  modalSaveBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    ...buttonShadow,
  },
  modalSaveText: {
    color: colors.onPrimary,
    fontWeight: '700',
  },
});
