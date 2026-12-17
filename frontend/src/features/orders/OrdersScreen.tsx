import { Ionicons } from '@expo/vector-icons';
import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { formatSatangToBaht } from '../../core/currency';
import { buttonShadow, cardShadow, colors, radius, spacing, touchTarget, typography } from '../../core/theme';
import { OrderSummary } from './OrdersTypes';
import { useOrders } from './useOrders';

const STATUS_LABEL: Record<string, string> = {
  pending: 'รอทำ',
  preparing: 'กำลังทำ',
  ready: 'พร้อมรับ',
  completed: 'สำเร็จ',
  cancelled: 'ยกเลิก',
};

const PICKUP_LABEL: Record<string, string> = {
  pickup: 'รับที่ร้าน',
  delivery: 'จัดส่ง',
};

export function OrdersScreen() {
  const {
    viewState,
    orders,
    selectedOrder,
    errorMessage,
    loadOrders,
    openOrderDetail,
    closeOrderDetail,
  } = useOrders();

  useEffect(() => {
    if (!selectedOrder) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeOrderDetail();
      return true;
    });
    return () => sub.remove();
  }, [closeOrderDetail, selectedOrder]);

  const renderOrder = ({ item }: { item: OrderSummary }) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`ดูรายละเอียดออเดอร์ ${item.orderNumber}`}
      onPress={() => void openOrderDetail(item.id)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.rowBetween}>
        <Text style={styles.orderNum}>{item.orderNumber}</Text>
        <Text style={styles.statusBadge}>{STATUS_LABEL[item.status] ?? item.status}</Text>
      </View>
      <View style={styles.rowBetween}>
        <Text style={styles.metaText}>
          {item.itemCount} แก้ว • {PICKUP_LABEL[item.pickupType] ?? item.pickupType}
        </Text>
        <Text style={styles.priceText}>{formatSatangToBaht(item.totalSatang)}</Text>
      </View>
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <View style={styles.headerBlock}>
        <Text style={styles.pageTitle}>ประวัติคำสั่งซื้อ</Text>
      </View>

      {viewState === 'loading' && (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>กำลังโหลดประวัติคำสั่งซื้อ...</Text>
        </View>
      )}

      {viewState === 'error' && (
        <View style={styles.centerBox}>
          <Ionicons name="receipt-outline" size={44} color={colors.textSecondary} />
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable onPress={() => void loadOrders()} style={styles.retryBtn}>
            <Text style={styles.retryBtnText}>ลองใหม่อีกครั้ง</Text>
          </Pressable>
        </View>
      )}

      {viewState === 'empty' && (
        <View style={styles.centerBox}>
          <Ionicons name="receipt-outline" size={48} color={colors.textSecondary} />
          <Text style={styles.stateText}>คุณยังไม่มีประวัติคำสั่งซื้อ</Text>
        </View>
      )}

      {viewState === 'success' && (
        <FlatList
          data={orders}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderOrder}
          contentContainerStyle={styles.listContent}
        />
      )}

      <Modal
        visible={Boolean(selectedOrder)}
        animationType="slide"
        transparent
        onRequestClose={closeOrderDetail}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {selectedOrder && (
              <ScrollView>
                <Text style={styles.modalTitle}>{selectedOrder.orderNumber}</Text>
                <Text style={styles.metaText}>
                  สถานะ: {STATUS_LABEL[selectedOrder.status] ?? selectedOrder.status}
                </Text>
                <View style={styles.divider} />
                {selectedOrder.items.map((item) => (
                  <View key={item.id} style={styles.itemBlock}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.itemName}>
                        {item.productNameSnapshot} x{item.quantity}
                      </Text>
                      <Text style={styles.itemPrice}>
                        {formatSatangToBaht(item.lineTotalSatang)}
                      </Text>
                    </View>
                    <Text style={styles.metaText}>{item.selectedOptionsSnapshot}</Text>
                  </View>
                ))}
                <View style={styles.divider} />
                <View style={styles.rowBetween}>
                  <Text style={styles.totalLabel}>ยอดสุทธิ</Text>
                  <Text style={styles.priceText}>{formatSatangToBaht(selectedOrder.totalSatang)}</Text>
                </View>
                <Pressable onPress={closeOrderDetail} style={styles.closeBtn}>
                  <Text style={styles.closeBtnText}>ปิด</Text>
                </Pressable>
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
  headerBlock: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
  pageTitle: { color: colors.primary, fontSize: typography.title, fontWeight: '700' },
  listContent: { padding: spacing.md, gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.xs,
    ...cardShadow,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderNum: { color: colors.textPrimary, fontSize: typography.subtitle, fontWeight: '700' },
  statusBadge: {
    backgroundColor: colors.primarySoft,
    color: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  metaText: { color: colors.textSecondary, fontSize: typography.caption },
  priceText: { color: colors.primary, fontSize: typography.subtitle, fontWeight: '700' },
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
    maxHeight: '80%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  modalTitle: { color: colors.textPrimary, fontSize: typography.title, fontWeight: '700', marginBottom: spacing.xs },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: spacing.sm },
  itemBlock: { marginBottom: spacing.sm },
  itemName: { color: colors.textPrimary, fontSize: typography.body, fontWeight: '600' },
  itemPrice: { color: colors.textPrimary, fontSize: typography.body, fontWeight: '700' },
  totalLabel: { color: colors.textPrimary, fontSize: typography.subtitle, fontWeight: '700' },
  closeBtn: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.lg,
    ...buttonShadow,
  },
  closeBtnText: { color: colors.onPrimary, fontWeight: '700' },
  pressed: { opacity: 0.85 },
});
