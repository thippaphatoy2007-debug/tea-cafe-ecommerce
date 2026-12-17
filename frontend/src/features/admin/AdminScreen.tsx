import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiClient } from '../../core/apiClient';
import { formatSatangToBaht } from '../../core/currency';
import { buttonShadow, cardShadow, colors, radius, spacing, touchTarget, typography } from '../../core/theme';
import { AdminProduct } from './AdminTypes';
import { useAdmin } from './useAdmin';

interface AdminScreenProps {
  isAdmin: boolean;
  onBackToMenu: () => void;
}

const ORDER_STATUS_THAI: Record<string, string> = {
  pending: 'รอทำ',
  preparing: 'กำลังทำ',
  ready: 'พร้อมรับ',
  completed: 'สำเร็จ',
  cancelled: 'ยกเลิก',
};

export function AdminScreen({ isAdmin, onBackToMenu }: AdminScreenProps) {
  const {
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
  } = useAdmin(isAdmin);

  const [newName, setNewName] = useState('');
  const [newPriceSatang, setNewPriceSatang] = useState('7500');
  const [newStock, setNewStock] = useState('20');
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [pickedImage, setPickedImage] = useState<{
    uri: string;
    mimeType?: string | null;
    fileName?: string | null;
  } | null>(null);

  // Modal แก้ไขข้อมูลสินค้า
  const [editingProduct, setEditingProduct] = useState<AdminProduct | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editTeaProfile, setEditTeaProfile] = useState('');
  const [editCategoryId, setEditCategoryId] = useState<number>(1);
  const [editPriceBaht, setEditPriceBaht] = useState('');
  const [editStock, setEditStock] = useState('');
  const [editIsAvailable, setEditIsAvailable] = useState<boolean>(true);

  useEffect(() => {
    if (!editingProduct) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isBusy) setEditingProduct(null);
      return true;
    });
    return () => sub.remove();
  }, [editingProduct, isBusy]);

  const openEditProduct = (product: AdminProduct) => {
    setEditingProduct(product);
    setEditName(product.name);
    setEditDesc(product.description);
    setEditTeaProfile(product.teaProfile);
    setEditCategoryId(product.categoryId);
    const bahtValue = product.basePriceSatang / 100;
    setEditPriceBaht(Number.isInteger(bahtValue) ? String(bahtValue) : bahtValue.toFixed(2));
    setEditStock(String(product.stockQty));
    setEditIsAvailable(product.isAvailable);
  };

  const handleSaveEditProduct = async () => {
    if (!editingProduct || isBusy) return;
    const ok = await updateProductDetails(editingProduct.id, {
      name: editName,
      description: editDesc,
      teaProfile: editTeaProfile,
      categoryId: editCategoryId,
      priceBahtText: editPriceBaht,
      stockText: editStock,
      isAvailable: editIsAvailable,
    });
    if (ok) {
      setEditingProduct(null);
    }
  };

  // การป้องกันฝั่ง Frontend: หากไม่ใช่ผู้ดูแลร้าน ให้แสดงข้อความภาษาไทยพร้อมปุ่มกลับหน้าเมนู (ไม่มีปุ่ม Retry)
  if (!isAdmin) {
    return (
      <View style={styles.centerBox}>
        <Ionicons name="lock-closed-outline" size={48} color={colors.primary} />
        <Text style={styles.guardTitle}>หน้านี้สำหรับผู้ดูแลร้านเท่านั้น</Text>
        <Text style={styles.stateText}>บัญชีสมาชิกทั่วไปไม่สามารถเข้าถึงส่วนจัดการร้านค้าได้</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="กลับหน้าเมนู"
          onPress={onBackToMenu}
          style={styles.primaryBtn}
        >
          <Text style={styles.primaryBtnText}>กลับหน้าเมนู</Text>
        </Pressable>
      </View>
    );
  }

  const pickImageFromLibrary = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('ต้องการสิทธิ์เข้าถึงรูปภาพ', 'กรุณาอนุญาตสิทธิ์คลังรูปภาพเพื่อเลือกรูปสินค้า');
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
    });

    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      setPickedImage({
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileName: asset.fileName,
      });
    }
  };

  const pickAndUploadForProduct = async (productId: number) => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('ต้องการสิทธิ์เข้าถึงรูปภาพ', 'กรุณาอนุญาตสิทธิ์คลังรูปภาพเพื่อเลือกรูปสินค้า');
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
    });

    if (!res.canceled && res.assets[0]) {
      const asset = res.assets[0];
      await uploadImageForExistingProduct(productId, {
        uri: asset.uri,
        mimeType: asset.mimeType,
        fileName: asset.fileName,
      });
    }
  };

  const previewUri = pickedImage?.uri || apiClient.resolveImageUrl(imageUrlInput) || null;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      {viewState === 'loading' && (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.stateText}>กำลังโหลดระบบจัดการร้าน...</Text>
        </View>
      )}

      {viewState === 'error' && (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{errorMessage}</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="กลับหน้าเมนู"
            onPress={onBackToMenu}
            style={styles.primaryBtn}
          >
            <Text style={styles.primaryBtnText}>กลับหน้าเมนู</Text>
          </Pressable>
        </View>
      )}

      {(viewState === 'success' || viewState === 'empty') && (
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Text style={styles.pageTitle}>จัดการร้าน Tea Cafe</Text>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>เพิ่มเมนูใหม่</Text>
            <TextInput
              accessibilityLabel="ชื่อเมนูใหม่"
              style={styles.input}
              placeholder="ชื่อเมนู เช่น มัทฉะลาเต้"
              placeholderTextColor={colors.textSecondary}
              value={newName}
              onChangeText={setNewName}
            />
            <View style={styles.rowGap}>
              <TextInput
                accessibilityLabel="ราคาหน่วยสตางค์"
                style={[styles.input, styles.flex1]}
                placeholder="ราคาสตางค์ (เช่น 7500)"
                placeholderTextColor={colors.textSecondary}
                keyboardType="numeric"
                value={newPriceSatang}
                onChangeText={setNewPriceSatang}
              />
              <TextInput
                accessibilityLabel="จำนวนสต็อกเริ่มต้น"
                style={[styles.input, styles.flex1]}
                placeholder="สต็อก"
                placeholderTextColor={colors.textSecondary}
                keyboardType="numeric"
                value={newStock}
                onChangeText={setNewStock}
              />
            </View>

            <TextInput
              accessibilityLabel="ลิงก์รูปสินค้า"
              style={styles.input}
              placeholder="วางลิงก์รูปสินค้า (https://...) หรือเลือกรูปจากเครื่อง"
              placeholderTextColor={colors.textSecondary}
              autoCapitalize="none"
              value={imageUrlInput}
              onChangeText={setImageUrlInput}
            />

            <View style={styles.rowGap}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="เลือกรูปสินค้าจากเครื่อง"
                onPress={() => void pickImageFromLibrary()}
                style={styles.outlineBtn}
              >
                <Ionicons name="image-outline" size={18} color={colors.primary} />
                <Text style={styles.outlineBtnText}>เลือกรูปจากเครื่อง</Text>
              </Pressable>
              {pickedImage && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="ล้างรูปที่เลือก"
                  onPress={() => setPickedImage(null)}
                  style={styles.dangerSmallBtn}
                >
                  <Text style={styles.dangerSmallText}>ลบรูปที่เลือก</Text>
                </Pressable>
              )}
            </View>

            {previewUri && (
              <View style={styles.previewWrap}>
                <Text style={styles.metaText}>ตัวอย่างรูปสินค้า:</Text>
                <Image source={{ uri: previewUri }} style={styles.previewImage} resizeMode="cover" />
              </View>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="บันทึกเมนูใหม่"
              disabled={isBusy}
              onPress={() => {
                void (async () => {
                  const ok = await addProduct({
                    name: newName,
                    priceSatangText: newPriceSatang,
                    stockText: newStock,
                    imageUrlInput,
                    pickedImage,
                  });
                  if (ok) {
                    setNewName('');
                    setImageUrlInput('');
                    setPickedImage(null);
                  }
                })();
              }}
              style={[styles.primaryBtn, isBusy && styles.disabled]}
            >
              {isBusy ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryBtnText}>เพิ่มเมนู</Text>
              )}
            </Pressable>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>จัดการออเดอร์ ({orders.length})</Text>
            {orders.length === 0 ? (
              <Text style={styles.metaText}>ยังไม่มีออเดอร์ในระบบ</Text>
            ) : (
              orders.map((ord) => (
                <View key={ord.id} style={styles.itemBox}>
                  <Text style={styles.itemTitle}>
                    {ord.orderNumber} • {ord.customerName} (
                    {ORDER_STATUS_THAI[ord.status] ?? ord.status})
                  </Text>
                  <Text style={styles.metaText}>{formatSatangToBaht(ord.totalSatang)}</Text>
                  <View style={styles.rowGap}>
                    <Pressable
                      onPress={() => void changeOrderStatus(ord.id, 'preparing')}
                      style={styles.smallBtn}
                    >
                      <Text style={styles.smallBtnText}>กำลังทำ</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void changeOrderStatus(ord.id, 'ready')}
                      style={styles.smallBtn}
                    >
                      <Text style={styles.smallBtnText}>พร้อมรับ</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => void changeOrderStatus(ord.id, 'completed')}
                      style={styles.smallBtn}
                    >
                      <Text style={styles.smallBtnText}>สำเร็จ</Text>
                    </Pressable>
                  </View>
                </View>
              ))
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>จัดการเมนู รูปภาพ และสต็อก ({products.length})</Text>
            {products.map((p) => {
              const resolved = apiClient.resolveImageUrl(p.imageUrl);
              return (
                <View key={p.id} style={styles.itemBox}>
                  <View style={styles.productHeaderRow}>
                    {resolved ? (
                      <Image source={{ uri: resolved }} style={styles.miniThumb} resizeMode="cover" />
                    ) : (
                      <View style={styles.miniThumbPlaceholder}>
                        <Ionicons name="cafe-outline" size={20} color={colors.primary} />
                      </View>
                    )}
                    <View style={styles.flex1}>
                      <Text style={styles.itemTitle}>
                        {p.name} • {formatSatangToBaht(p.basePriceSatang)}
                      </Text>
                      <View style={styles.statusMetaRow}>
                        <Text style={styles.metaText}>สต็อก: {p.stockQty}</Text>
                        <View
                          style={[
                            styles.statusBadge,
                            p.isAvailable ? styles.statusBadgeOpen : styles.statusBadgeClosed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              p.isAvailable
                                ? styles.statusBadgeTextOpen
                                : styles.statusBadgeTextClosed,
                            ]}
                          >
                            {p.isAvailable ? 'เปิดขาย' : 'ปิดการขาย'}
                          </Text>
                        </View>
                      </View>
                    </View>
                  </View>

                  {/* ปรับสต็อกเร็ว */}
                  <View style={styles.rowGap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`ลดสต็อก ${p.name} 5 ชิ้น`}
                      disabled={isBusy || p.stockQty < 5}
                      onPress={() => void adjustStockDelta(p.id, -5)}
                      style={[styles.smallBtn, (isBusy || p.stockQty < 5) && styles.disabled]}
                    >
                      <Text style={styles.smallBtnText}>-5 สต็อก</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`ลดสต็อก ${p.name} 1 ชิ้น`}
                      disabled={isBusy || p.stockQty < 1}
                      onPress={() => void adjustStockDelta(p.id, -1)}
                      style={[styles.smallBtn, (isBusy || p.stockQty < 1) && styles.disabled]}
                    >
                      <Text style={styles.smallBtnText}>-1</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`เพิ่มสต็อก ${p.name} 5 ชิ้น`}
                      disabled={isBusy}
                      onPress={() => void adjustStockDelta(p.id, 5)}
                      style={[styles.smallBtn, isBusy && styles.disabled]}
                    >
                      <Text style={styles.smallBtnText}>+5 สต็อก</Text>
                    </Pressable>
                  </View>

                  {/* จัดการเมนู */}
                  <View style={styles.rowGap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`แก้ไขข้อมูล ${p.name}`}
                      disabled={isBusy}
                      onPress={() => openEditProduct(p)}
                      style={[styles.editSmallBtn, isBusy && styles.disabled]}
                    >
                      <Ionicons name="create-outline" size={16} color={colors.primary} />
                      <Text style={styles.editSmallText}>แก้ไข</Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`เปลี่ยนรูปสินค้า ${p.name}`}
                      disabled={isBusy}
                      onPress={() => void pickAndUploadForProduct(p.id)}
                      style={[styles.smallBtn, isBusy && styles.disabled]}
                    >
                      <Ionicons name="image-outline" size={16} color={colors.textPrimary} />
                      <Text style={styles.smallBtnText}>เปลี่ยนรูปสินค้า</Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        p.isAvailable ? `ปิดการขาย ${p.name}` : `เปิดขาย ${p.name}`
                      }
                      disabled={isBusy}
                      onPress={() => void toggleProductAvailability(p.id, !p.isAvailable)}
                      style={[
                        p.isAvailable ? styles.dangerSmallBtn : styles.successSmallBtn,
                        isBusy && styles.disabled,
                      ]}
                    >
                      <Text
                        style={
                          p.isAvailable ? styles.dangerSmallText : styles.successSmallText
                        }
                      >
                        {p.isAvailable ? 'ปิดการขาย' : 'เปิดขาย'}
                      </Text>
                    </Pressable>

                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`ลบสินค้า ${p.name}`}
                      disabled={isBusy}
                      onPress={() => confirmDeleteProduct(p.id, p.name)}
                      style={[styles.deleteProductBtn, isBusy && styles.disabled]}
                    >
                      <Ionicons name="trash-outline" size={15} color={colors.error} />
                      <Text style={styles.dangerSmallText}>ลบสินค้า</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

      {/* Modal: แก้ไขข้อมูลสินค้า */}
      <Modal
        visible={Boolean(editingProduct)}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!isBusy) setEditingProduct(null);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>แก้ไขข้อมูลสินค้า</Text>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>ชื่อสินค้า</Text>
                <TextInput
                  accessibilityLabel="แก้ไขชื่อสินค้า"
                  style={styles.input}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="ชื่อเมนูเครื่องดื่ม"
                  editable={!isBusy}
                />
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>คำอธิบายสินค้า</Text>
                <TextInput
                  accessibilityLabel="แก้ไขคำอธิบายสินค้า"
                  style={[styles.input, styles.multilineInput]}
                  value={editDesc}
                  onChangeText={setEditDesc}
                  placeholder="รายละเอียดเครื่องดื่ม"
                  multiline
                  editable={!isBusy}
                />
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>โปรไฟล์รสชาติชา</Text>
                <TextInput
                  accessibilityLabel="แก้ไขโปรไฟล์รสชาติชา"
                  style={styles.input}
                  value={editTeaProfile}
                  onChangeText={setEditTeaProfile}
                  placeholder="เช่น หอมมัทฉะ กลมกล่อม"
                  editable={!isBusy}
                />
              </View>

              {categories.length > 0 && (
                <View style={styles.modalField}>
                  <Text style={styles.modalLabel}>หมวดหมู่</Text>
                  <View style={styles.rowGap}>
                    {categories.map((cat) => {
                      const active = editCategoryId === cat.id;
                      return (
                        <Pressable
                          key={cat.id}
                          accessibilityRole="button"
                          accessibilityLabel={`เลือกหมวดหมู่ ${cat.name}`}
                          disabled={isBusy}
                          onPress={() => setEditCategoryId(cat.id)}
                          style={[styles.catChip, active && styles.catChipActive]}
                        >
                          <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                            {cat.name}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              )}

              <View style={styles.rowGap}>
                <View style={[styles.modalField, styles.flex1]}>
                  <Text style={styles.modalLabel}>ราคา (หน่วย: บาท)</Text>
                  <TextInput
                    accessibilityLabel="แก้ไขราคาเป็นบาท"
                    style={styles.input}
                    value={editPriceBaht}
                    onChangeText={setEditPriceBaht}
                    placeholder="เช่น 75 หรือ 75.50"
                    keyboardType="decimal-pad"
                    editable={!isBusy}
                  />
                  <Text style={styles.helperText}>หน่วย: บาท (เช่น 75 หรือ 75.50)</Text>
                </View>

                <View style={[styles.modalField, styles.flex1]}>
                  <Text style={styles.modalLabel}>จำนวนสต็อก</Text>
                  <TextInput
                    accessibilityLabel="แก้ไขจำนวนสต็อก"
                    style={styles.input}
                    value={editStock}
                    onChangeText={setEditStock}
                    placeholder="จำนวนเต็ม >= 0"
                    keyboardType="number-pad"
                    editable={!isBusy}
                  />
                  <Text style={styles.helperText}>จำนวนเต็มตั้งแต่ 0 ขึ้นไป</Text>
                </View>
              </View>

              <View style={styles.modalField}>
                <Text style={styles.modalLabel}>สถานะการขาย</Text>
                <View style={styles.rowGap}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="ตั้งสถานะเปิดขาย"
                    disabled={isBusy}
                    onPress={() => setEditIsAvailable(true)}
                    style={[styles.catChip, editIsAvailable && styles.catChipActive]}
                  >
                    <Text style={[styles.catChipText, editIsAvailable && styles.catChipTextActive]}>
                      เปิดขาย
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="ตั้งสถานะปิดการขาย"
                    disabled={isBusy}
                    onPress={() => setEditIsAvailable(false)}
                    style={[styles.catChip, !editIsAvailable && styles.catChipClosedActive]}
                  >
                    <Text style={[styles.catChipText, !editIsAvailable && styles.catChipTextActive]}>
                      ปิดการขาย
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.modalFooter}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="ยกเลิกแก้ไขสินค้า"
                  disabled={isBusy}
                  onPress={() => setEditingProduct(null)}
                  style={[styles.modalCancelBtn, isBusy && styles.disabled]}
                >
                  <Text style={styles.modalCancelText}>ยกเลิก</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="บันทึกการแก้ไขสินค้า"
                  disabled={isBusy}
                  onPress={() => void handleSaveEditProduct()}
                  style={[styles.primaryBtn, styles.flex1, isBusy && styles.disabled]}
                >
                  {isBusy ? (
                    <ActivityIndicator size="small" color={colors.onPrimary} />
                  ) : (
                    <Text style={styles.primaryBtnText}>บันทึกการแก้ไข</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { padding: spacing.md, gap: spacing.md },
  pageTitle: { color: colors.primary, fontSize: typography.title, fontWeight: '700' },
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
  input: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
  },
  rowGap: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap', alignItems: 'center' },
  flex1: { flex: 1 },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touchTarget.minHeight,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  outlineBtnText: { color: colors.primary, fontWeight: '700', fontSize: typography.caption },
  previewWrap: { gap: spacing.xs, alignItems: 'flex-start' },
  previewImage: {
    width: 96,
    height: 96,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceMuted,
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
  primaryBtnText: { color: colors.onPrimary, fontWeight: '700' },
  itemBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
  },
  productHeaderRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  miniThumb: { width: 48, height: 48, borderRadius: radius.sm },
  miniThumbPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemTitle: { color: colors.textPrimary, fontWeight: '700' },
  metaText: { color: colors.textSecondary, fontSize: typography.caption },
  statusMetaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, marginTop: 2 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill },
  statusBadgeOpen: { backgroundColor: colors.successSurface },
  statusBadgeClosed: { backgroundColor: colors.errorSurface },
  statusBadgeText: { fontSize: 11, fontWeight: '700' },
  statusBadgeTextOpen: { color: colors.success },
  statusBadgeTextClosed: { color: colors.error },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  smallBtnText: { color: colors.textPrimary, fontSize: typography.caption, fontWeight: '700' },
  editSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    justifyContent: 'center',
  },
  editSmallText: { color: colors.primary, fontSize: typography.caption, fontWeight: '700' },
  successSmallBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  successSmallText: { color: colors.primary, fontSize: typography.caption, fontWeight: '700' },
  dangerSmallBtn: {
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.error,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteProductBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    backgroundColor: colors.errorSurface,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.error,
    justifyContent: 'center',
  },
  dangerSmallText: { color: colors.error, fontSize: typography.caption, fontWeight: '700' },
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
    gap: spacing.md,
  },
  guardTitle: {
    color: colors.textPrimary,
    fontSize: typography.subtitle,
    fontWeight: '700',
    textAlign: 'center',
  },
  stateText: { color: colors.textSecondary, fontSize: typography.body, textAlign: 'center' },
  errorText: { color: colors.error, fontSize: typography.body, textAlign: 'center' },
  disabled: { opacity: 0.55 },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    maxHeight: '88%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: 20,
    fontWeight: '700',
    marginBottom: spacing.sm,
  },
  modalField: {
    gap: 4,
    marginBottom: spacing.sm,
  },
  modalLabel: {
    color: colors.textPrimary,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  multilineInput: {
    minHeight: 72,
    paddingVertical: spacing.sm,
    textAlignVertical: 'top',
  },
  helperText: {
    color: colors.textSecondary,
    fontSize: 11,
  },
  catChip: {
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  catChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  catChipClosedActive: {
    backgroundColor: colors.error,
    borderColor: colors.error,
  },
  catChipText: {
    color: colors.textPrimary,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  catChipTextActive: {
    color: colors.onPrimary,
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
});
