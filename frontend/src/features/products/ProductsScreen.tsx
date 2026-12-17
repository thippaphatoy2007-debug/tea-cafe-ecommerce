import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ApiClientError, apiClient } from '../../core/apiClient';
import { formatSatangToBaht } from '../../core/currency';
import { buttonShadow, cardShadow, colors, radius, spacing, touchTarget, typography } from '../../core/theme';
import { ProductDetail, ProductSummary } from './ProductsTypes';
import { useProducts } from './useProducts';

interface ProductsScreenProps {
  isAdmin?: boolean;
  onAddedToCart?: () => void;
  onCartUpdated?: () => void;
  onRequireLogin?: () => void;
  onNavigateAdmin?: () => void;
}

function getShortCategoryLabel(name: string): string {
  if (name.includes('มัทฉะ')) return 'มัทฉะ';
  if (name.includes('ชาไทย')) return 'ชาไทย & ชานม';
  if (name.includes('ชาผลไม้') || name.includes('อู่หลง')) return 'ชาผลไม้ & อู่หลง';
  if (name.includes('กาแฟ')) return 'กาแฟ';
  return name.length > 16 ? `${name.slice(0, 15)}…` : name;
}

function ProductThumbnail({ imageUrl, name }: { imageUrl: string | null; name: string }) {
  const [failed, setFailed] = useState(false);
  const resolved = useMemo(() => apiClient.resolveImageUrl(imageUrl), [imageUrl]);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  if (!resolved || failed) {
    return (
      <View style={styles.thumbPlaceholder} accessibilityLabel={`ภาพเมนู ${name}`}>
        <Ionicons name="cafe-outline" size={30} color={colors.primary} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: resolved }}
      style={styles.thumbImage}
      resizeMode="cover"
      accessibilityLabel={`ภาพเมนู ${name}`}
      onError={() => setFailed(true)}
    />
  );
}

export function ProductsScreen({
  isAdmin = false,
  onAddedToCart,
  onCartUpdated,
  onRequireLogin,
  onNavigateAdmin,
}: ProductsScreenProps) {
  const {
    viewState,
    categories,
    products,
    selectedCategoryId,
    searchText,
    setSearchText,
    errorMessage,
    detailLoading,
    selectedProduct,
    detailError,
    loadProducts,
    selectCategory,
    submitSearch,
    openProductDetail,
    closeProductDetail,
  } = useProducts();

  const [selectedTempId, setSelectedTempId] = useState<number | null>(null);
  const [selectedSweetId, setSelectedSweetId] = useState<number | null>(null);
  const [selectedToppingIds, setSelectedToppingIds] = useState<number[]>([]);
  const [addingToCart, setAddingToCart] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const didMountSearchRef = useRef(false);

  // ค้นหาแบบเรียลไทม์อย่างนุ่มนวล (Debounce 350ms) โดยไม่ยิงซ้ำตอนเปิดหน้าแรก
  useEffect(() => {
    if (!didMountSearchRef.current) {
      didMountSearchRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      submitSearch(searchText);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchText, submitSearch]);

  useEffect(() => {
    if (!selectedProduct) return;
    const defTemp =
      selectedProduct.options.temperature.find((o) => o.isDefault) ??
      selectedProduct.options.temperature[0];
    const defSweet =
      selectedProduct.options.sweetness.find((o) => o.isDefault) ??
      selectedProduct.options.sweetness[0];
    setSelectedTempId(defTemp ? defTemp.id : null);
    setSelectedSweetId(defSweet ? defSweet.id : null);
    setSelectedToppingIds([]);
  }, [selectedProduct]);

  useEffect(() => {
    if (!selectedProduct) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeProductDetail();
      return true;
    });
    return () => sub.remove();
  }, [closeProductDetail, selectedProduct]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadProducts(selectedCategoryId, searchText);
    } finally {
      setRefreshing(false);
    }
  };

  const toggleTopping = (id: number) => {
    setSelectedToppingIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const calculateEstimatedSatang = (product: ProductDetail): number => {
    const tempExtra =
      product.options.temperature.find((o) => o.id === selectedTempId)?.extraPriceSatang ?? 0;
    const sweetExtra =
      product.options.sweetness.find((o) => o.id === selectedSweetId)?.extraPriceSatang ?? 0;
    const toppingExtra = product.options.topping
      .filter((o) => selectedToppingIds.includes(o.id))
      .reduce((sum, o) => sum + o.extraPriceSatang, 0);
    return product.basePriceSatang + tempExtra + sweetExtra + toppingExtra;
  };

  const handleAddToCart = async (product: ProductDetail) => {
    if (product.stockQty <= 0 || !product.isAvailable || addingToCart) return;
    setAddingToCart(true);
    try {
      await apiClient.post('/api/cart/items', {
        productId: product.id,
        quantity: 1,
        temperatureOptionId: selectedTempId,
        sweetnessOptionId: selectedSweetId,
        toppingOptionIds: selectedToppingIds,
      });
      onCartUpdated?.();
      closeProductDetail();
      Alert.alert('เพิ่มลงตะกร้าแล้ว', `เพิ่ม "${product.name}" ลงตะกร้าเรียบร้อยแล้ว`, [
        { text: 'เลือกเมนูต่อ', style: 'cancel' },
        { text: 'ดูตะกร้า', onPress: () => onAddedToCart?.() },
      ]);
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.status === 401) {
        closeProductDetail();
        Alert.alert('กรุณาเข้าสู่ระบบ', 'เข้าสู่ระบบก่อนเพิ่มเครื่องดื่มลงตะกร้า', [
          { text: 'ยกเลิก', style: 'cancel' },
          { text: 'ไปหน้าบัญชี', onPress: () => onRequireLogin?.() },
        ]);
        return;
      }
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเพิ่มลงตะกร้าได้';
      Alert.alert('แจ้งเตือน', msg);
    } finally {
      setAddingToCart(false);
    }
  };

  const renderProductCard = ({ item }: { item: ProductSummary }) => {
    const outOfStock = item.stockQty <= 0 || !item.isAvailable;
    const lowStock = !outOfStock && item.stockQty < 10;

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`ดูรายละเอียดเมนู ${item.name}`}
        onPress={() => void openProductDetail(item.id)}
        style={({ pressed }) => [styles.productCard, pressed && styles.pressed]}
      >
        <ProductThumbnail imageUrl={item.imageUrl} name={item.name} />

        <View style={styles.productInfo}>
          <View style={styles.titleRow}>
            <Text style={styles.productName} numberOfLines={1}>
              {item.name}
            </Text>
            {outOfStock && (
              <View style={styles.outBadge}>
                <Text style={styles.outBadgeText}>หมดชั่วคราว</Text>
              </View>
            )}
            {lowStock && (
              <View style={styles.lowBadge}>
                <Text style={styles.lowBadgeText}>ใกล้หมด</Text>
              </View>
            )}
          </View>

          <Text style={styles.teaProfile} numberOfLines={2}>
            {item.teaProfile || item.description}
          </Text>

          <View style={styles.bottomRow}>
            <Text style={styles.priceText}>{formatSatangToBaht(item.basePriceSatang)}</Text>
            {isAdmin ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`แก้ไขเมนู ${item.name} ในหน้าจัดการร้าน`}
                onPress={() => onNavigateAdmin?.()}
                style={({ pressed }) => [styles.quickAddBtn, pressed && styles.pressed]}
              >
                <Ionicons name="create-outline" size={20} color={colors.onPrimary} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`เลือกตัวเลือกและเพิ่ม ${item.name} ลงตะกร้า`}
                disabled={outOfStock}
                onPress={() => void openProductDetail(item.id)}
                style={({ pressed }) => [
                  styles.quickAddBtn,
                  outOfStock && styles.quickAddBtnDisabled,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={outOfStock ? 'ban-outline' : 'add'}
                  size={22}
                  color={outOfStock ? colors.textSecondary : colors.onPrimary}
                />
              </Pressable>
            )}
          </View>
        </View>
      </Pressable>
    );
  };

  const categoryChips = useMemo(
    () => [
      { id: null as number | null, label: 'ทั้งหมด', accessibilityLabel: 'แสดงทุกหมวดหมู่' },
      ...categories.map((cat) => ({
        id: cat.id as number | null,
        label: getShortCategoryLabel(cat.name),
        accessibilityLabel: `กรองหมวดหมู่ ${cat.name}`,
      })),
    ],
    [categories]
  );

  const renderCategoryChip = (chip: {
    id: number | null;
    label: string;
    accessibilityLabel: string;
  }) => {
    const active = selectedCategoryId === chip.id;
    return (
      <Pressable
        key={chip.id === null ? 'all' : String(chip.id)}
        accessibilityRole="button"
        accessibilityLabel={chip.accessibilityLabel}
        onPress={() => selectCategory(chip.id)}
        style={[styles.chip, active && styles.chipActive]}
      >
        <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>
          {chip.label}
        </Text>
      </Pressable>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerArea}>
        <Text style={styles.brandTitle}>Tea Cafe</Text>
        <Text style={styles.brandSub}>คัดสรรใบชาคุณภาพ ชงสดใหม่ทุกแก้ว</Text>

        <View style={styles.searchWrap}>
          <Ionicons name="search-outline" size={20} color={colors.textSecondary} />
          <TextInput
            accessibilityLabel="ค้นหาเมนูชา"
            style={styles.searchInput}
            placeholder="ค้นหาเมนูชา เช่น มัทฉะ, ชาไทย..."
            placeholderTextColor={colors.textSecondary}
            value={searchText}
            maxLength={80}
            onChangeText={setSearchText}
            returnKeyType="search"
            onSubmitEditing={() => submitSearch(searchText)}
          />
          {searchText.length > 0 && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ล้างคำค้นหา"
              onPress={() => setSearchText('')}
              style={styles.clearSearchBtn}
            >
              <Ionicons name="close-circle" size={20} color={colors.textSecondary} />
            </Pressable>
          )}
        </View>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.categoryRow}
        style={styles.categoryScroll}
      >
        {categoryChips.map(renderCategoryChip)}
      </ScrollView>

      {viewState === 'loading' && (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>กำลังเตรียมเมนูเครื่องดื่ม...</Text>
        </View>
      )}

      {viewState === 'error' && (
        <View style={styles.centerBox}>
          <Ionicons name="cloud-offline-outline" size={44} color={colors.textSecondary} />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ลองโหลดเมนูใหม่อีกครั้ง"
            onPress={() => void loadProducts(selectedCategoryId, searchText)}
            style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
          >
            <Text style={styles.retryBtnText}>ลองใหม่อีกครั้ง</Text>
          </Pressable>
        </View>
      )}

      {viewState === 'empty' && (
        <View style={styles.centerBox}>
          <Ionicons name="cafe-outline" size={44} color={colors.textSecondary} />
          <Text style={styles.stateText}>ไม่พบเมนูเครื่องดื่มที่ตรงกับคำค้นหา</Text>
        </View>
      )}

      {viewState === 'success' && (
        <FlatList
          data={products}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderProductCard}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshing={refreshing}
          onRefresh={() => void handleRefresh()}
        />
      )}

      <Modal
        visible={Boolean(selectedProduct) || detailLoading || Boolean(detailError)}
        animationType="slide"
        transparent
        onRequestClose={closeProductDetail}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {detailLoading && (
              <View style={styles.centerBox}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text style={styles.stateText}>กำลังโหลดตัวเลือกเครื่องดื่ม...</Text>
              </View>
            )}

            {detailError && (
              <View style={styles.centerBox}>
                <Text style={styles.errorText}>{detailError}</Text>
                <Pressable onPress={closeProductDetail} style={styles.retryBtn}>
                  <Text style={styles.retryBtnText}>ปิด</Text>
                </Pressable>
              </View>
            )}

            {selectedProduct && !detailLoading && (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={styles.modalHeaderRow}>
                  <ProductThumbnail imageUrl={selectedProduct.imageUrl} name={selectedProduct.name} />
                  <View style={styles.modalHeaderInfo}>
                    <Text style={styles.modalTitle}>{selectedProduct.name}</Text>
                    <Text style={styles.modalBasePrice}>
                      เริ่มต้น {formatSatangToBaht(selectedProduct.basePriceSatang)}
                    </Text>
                  </View>
                </View>

                <Text style={styles.modalDesc}>{selectedProduct.description}</Text>

                <Text style={styles.optionGroupTitle}>รูปแบบ (ร้อน / เย็น / ปั่น)</Text>
                <View style={styles.optionWrap}>
                  {selectedProduct.options.temperature.map((opt) => {
                    const active = selectedTempId === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        accessibilityRole="button"
                        accessibilityLabel={`เลือก ${opt.optionName}`}
                        onPress={() => setSelectedTempId(opt.id)}
                        style={[styles.optionChip, active && styles.optionChipActive]}
                      >
                        <Text style={[styles.optionText, active && styles.optionTextActive]}>
                          {opt.optionName}{' '}
                          {opt.extraPriceSatang > 0
                            ? `+${formatSatangToBaht(opt.extraPriceSatang)}`
                            : ''}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.optionGroupTitle}>ระดับความหวาน</Text>
                <View style={styles.optionWrap}>
                  {selectedProduct.options.sweetness.map((opt) => {
                    const active = selectedSweetId === opt.id;
                    return (
                      <Pressable
                        key={opt.id}
                        accessibilityRole="button"
                        accessibilityLabel={`เลือกระดับความหวาน ${opt.optionName}`}
                        onPress={() => setSelectedSweetId(opt.id)}
                        style={[styles.optionChip, active && styles.optionChipActive]}
                      >
                        <Text style={[styles.optionText, active && styles.optionTextActive]}>
                          {opt.optionName}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Text style={styles.optionGroupTitle}>ท็อปปิ้งเพิ่มเติม</Text>
                <View style={styles.optionWrap}>
                  {selectedProduct.options.topping.map((opt) => {
                    const active = selectedToppingIds.includes(opt.id);
                    return (
                      <Pressable
                        key={opt.id}
                        accessibilityRole="button"
                        accessibilityLabel={`เลือกท็อปปิ้ง ${opt.optionName}`}
                        onPress={() => toggleTopping(opt.id)}
                        style={[styles.optionChip, active && styles.optionChipActive]}
                      >
                        <Text style={[styles.optionText, active && styles.optionTextActive]}>
                          {opt.optionName} +{formatSatangToBaht(opt.extraPriceSatang)}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.modalFooter}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="ปิดหน้ารายละเอียดเมนู"
                    onPress={closeProductDetail}
                    style={styles.cancelBtn}
                  >
                    <Text style={styles.cancelBtnText}>ปิด</Text>
                  </Pressable>
                  {isAdmin ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="ไปหน้าจัดการร้านค้า"
                      onPress={() => {
                        closeProductDetail();
                        onNavigateAdmin?.();
                      }}
                      style={styles.addBtn}
                    >
                      <Text style={styles.addBtnText}>จัดการในหน้าจัดการร้าน</Text>
                    </Pressable>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="เพิ่มเมนูลงตะกร้า"
                      disabled={
                        selectedProduct.stockQty <= 0 || !selectedProduct.isAvailable || addingToCart
                      }
                      onPress={() => void handleAddToCart(selectedProduct)}
                      style={[
                        styles.addBtn,
                        (selectedProduct.stockQty <= 0 ||
                          !selectedProduct.isAvailable ||
                          addingToCart) &&
                          styles.disabledBtn,
                      ]}
                    >
                      <Text style={styles.addBtnText}>
                        {selectedProduct.stockQty <= 0 || !selectedProduct.isAvailable
                          ? 'หมดชั่วคราว'
                          : `เพิ่มลงตะกร้า • ${formatSatangToBaht(
                              calculateEstimatedSatang(selectedProduct)
                            )}`}
                      </Text>
                    </Pressable>
                  )}
                </View>
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerArea: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  brandTitle: {
    color: colors.primary,
    fontSize: typography.title,
    fontWeight: '700',
  },
  brandSub: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    marginBottom: spacing.xs,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    minHeight: touchTarget.minHeight,
    gap: spacing.sm,
    ...cardShadow,
  },
  searchInput: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: typography.body,
    paddingVertical: spacing.sm,
  },
  clearSearchBtn: {
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryScroll: { flexGrow: 0, marginTop: spacing.sm },
  categoryRow: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    gap: spacing.sm,
    alignItems: 'center',
  },
  chip: {
    minHeight: 40,
    minWidth: 72,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.textPrimary, fontSize: typography.caption, fontWeight: '600' },
  chipTextActive: { color: colors.onPrimary },
  listContent: { padding: spacing.md, gap: spacing.sm },
  productCard: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    alignItems: 'center',
    ...cardShadow,
  },
  thumbImage: {
    width: 88,
    height: 88,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
  },
  thumbPlaceholder: {
    width: 88,
    height: 88,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: {
    flex: 1,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.xs,
  },
  productName: {
    flex: 1,
    color: colors.textPrimary,
    fontSize: 16,
    fontWeight: '700',
  },
  lowBadge: {
    backgroundColor: colors.warningSurface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  lowBadgeText: {
    color: colors.warning,
    fontSize: 11,
    fontWeight: '700',
  },
  outBadge: {
    backgroundColor: colors.errorSurface,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  outBadgeText: {
    color: colors.error,
    fontSize: 11,
    fontWeight: '700',
  },
  teaProfile: {
    color: colors.textSecondary,
    fontSize: typography.caption,
    lineHeight: 18,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  priceText: {
    color: colors.primary,
    fontSize: 17,
    fontWeight: '700',
  },
  quickAddBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...buttonShadow,
  },
  quickAddBtnDisabled: {
    backgroundColor: colors.surfaceMuted,
  },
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
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'flex-end' },
  modalCard: {
    maxHeight: '86%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    gap: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  modalHeaderInfo: {
    flex: 1,
    gap: 4,
  },
  modalTitle: { color: colors.textPrimary, fontSize: 20, fontWeight: '700' },
  modalBasePrice: { color: colors.primary, fontSize: typography.subtitle, fontWeight: '700' },
  modalDesc: { color: colors.textSecondary, fontSize: typography.body, marginBottom: spacing.md },
  optionGroupTitle: {
    color: colors.textPrimary,
    fontSize: typography.body,
    fontWeight: '700',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
  },
  optionWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.sm },
  optionChip: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    justifyContent: 'center',
  },
  optionChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { color: colors.textPrimary, fontSize: typography.caption, fontWeight: '600' },
  optionTextActive: { color: colors.onPrimary },
  modalFooter: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  cancelBtn: {
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelBtnText: { color: colors.textPrimary, fontWeight: '700' },
  addBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    ...buttonShadow,
  },
  addBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: typography.body },
  disabledBtn: { opacity: 0.5 },
  pressed: { opacity: 0.88 },
});
