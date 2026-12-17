import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { formatSatangToBaht } from '../../core/currency';
import { buttonShadow, cardShadow, colors, radius, spacing, touchTarget, typography } from '../../core/theme';
import { useCheckout } from './useCheckout';

interface CheckoutScreenProps {
  onOrderCompleted?: () => void;
  onBackToCart?: () => void;
}

export function CheckoutScreen({ onOrderCompleted, onBackToCart }: CheckoutScreenProps) {
  const {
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
  } = useCheckout();

  useEffect(() => {
    if (!onBackToCart) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBackToCart();
      return true;
    });
    return () => sub.remove();
  }, [onBackToCart]);

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.topBar}>
        {onBackToCart && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="กลับไปหน้าตะกร้า"
            onPress={onBackToCart}
            style={styles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color={colors.primary} />
          </Pressable>
        )}
        <Text style={styles.pageTitle}>ยืนยันคำสั่งซื้อ</Text>
      </View>

      {viewState === 'loading' && (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>กำลังโหลดสรุปคำสั่งซื้อ...</Text>
        </View>
      )}

      {viewState === 'error' && (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable onPress={() => void loadSummary()} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>ลองใหม่อีกครั้ง</Text>
          </Pressable>
        </View>
      )}

      {viewState === 'empty' && (
        <View style={styles.centerBox}>
          <Text style={styles.stateText}>ไม่มีสินค้าในตะกร้าสำหรับสั่งซื้อ</Text>
          {onBackToCart && (
            <Pressable onPress={onBackToCart} style={styles.primaryBtn}>
              <Text style={styles.primaryBtnText}>กลับไปหน้าตะกร้า</Text>
            </Pressable>
          )}
        </View>
      )}

      {viewState === 'success' && createdOrder && (
        <View style={styles.centerBox}>
          <View style={styles.successCard}>
            <Ionicons name="checkmark-circle" size={52} color={colors.success} />
            <Text style={styles.successTitle}>สั่งซื้อสำเร็จ!</Text>
            <Text style={styles.stateText}>เลขที่ออเดอร์: {createdOrder.orderNumber}</Text>
            <Text style={styles.stateText}>
              ยอดชำระสุทธิ: {formatSatangToBaht(createdOrder.totalSatang)}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ดูประวัติคำสั่งซื้อ"
              onPress={onOrderCompleted}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>ดูประวัติออเดอร์</Text>
            </Pressable>
          </View>
        </View>
      )}

      {viewState === 'ready' && (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>วิธีรับเครื่องดื่ม</Text>
            <View style={styles.rowGap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="รับที่ร้าน"
                onPress={() => setPickupType('pickup')}
                style={[styles.optionBtn, pickupType === 'pickup' && styles.optionBtnActive]}
              >
                <Text
                  style={[styles.optionText, pickupType === 'pickup' && styles.optionTextActive]}
                >
                  รับที่ร้าน
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="จัดส่ง"
                onPress={() => setPickupType('delivery')}
                style={[styles.optionBtn, pickupType === 'delivery' && styles.optionBtnActive]}
              >
                <Text
                  style={[styles.optionText, pickupType === 'delivery' && styles.optionTextActive]}
                >
                  จัดส่ง
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>สรุปรายการ ({cart.summary.totalItems} แก้ว)</Text>
            {cart.items.map((item) => (
              <View key={item.id} style={styles.itemRow}>
                <Text style={styles.itemName}>
                  {item.productName} x{item.quantity}
                </Text>
                <Text style={styles.itemPrice}>{formatSatangToBaht(item.lineTotalSatang)}</Text>
              </View>
            ))}
            <View style={styles.divider} />
            <View style={styles.itemRow}>
              <Text style={styles.totalLabel}>ยอดรวม</Text>
              <Text style={styles.totalValue}>
                {formatSatangToBaht(cart.summary.subtotalSatang)}
              </Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>หมายเหตุถึงร้าน (ถ้ามี)</Text>
            <TextInput
              accessibilityLabel="หมายเหตุถึงร้าน"
              style={styles.input}
              placeholder="เช่น แยกน้ำแข็ง ไม่ใส่หลอด..."
              placeholderTextColor={colors.textSecondary}
              value={note}
              maxLength={500}
              onChangeText={setNote}
              editable={!isSubmitting}
            />
          </View>

          {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="ยืนยันคำสั่งซื้อ"
            disabled={isSubmitting}
            onPress={() => void placeOrder()}
            style={[styles.primaryBtn, isSubmitting && styles.disabled]}
          >
            {isSubmitting ? (
              <ActivityIndicator size="small" color={colors.onPrimary} />
            ) : (
              <Text style={styles.primaryBtnText}>
                ยืนยันคำสั่งซื้อ ({formatSatangToBaht(cart.summary.subtotalSatang)})
              </Text>
            )}
          </Pressable>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  pageTitle: { color: colors.primary, fontSize: typography.title, fontWeight: '700' },
  scrollContent: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    ...cardShadow,
  },
  sectionTitle: { color: colors.textPrimary, fontSize: typography.subtitle, fontWeight: '700' },
  rowGap: { flexDirection: 'row', gap: spacing.sm },
  optionBtn: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surfaceMuted,
  },
  optionBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  optionText: { color: colors.textPrimary, fontWeight: '700' },
  optionTextActive: { color: colors.onPrimary },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemName: { color: colors.textPrimary, fontSize: typography.body, flex: 1 },
  itemPrice: { color: colors.textPrimary, fontSize: typography.body, fontWeight: '600' },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.xs },
  totalLabel: { color: colors.textPrimary, fontSize: typography.subtitle, fontWeight: '700' },
  totalValue: { color: colors.primary, fontSize: typography.title, fontWeight: '700' },
  input: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
  },
  primaryBtn: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    ...buttonShadow,
  },
  primaryBtnText: { color: colors.onPrimary, fontSize: typography.body, fontWeight: '700' },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  successCard: {
    width: '100%',
    backgroundColor: colors.successSurface,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
    alignItems: 'center',
  },
  successTitle: { color: colors.success, fontSize: typography.title, fontWeight: '700' },
  stateText: { color: colors.textPrimary, fontSize: typography.body, textAlign: 'center' },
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
  disabled: { opacity: 0.6 },
});
