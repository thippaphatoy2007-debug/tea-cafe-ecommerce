import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { apiClient } from '../../core/apiClient';
import { buttonShadow, cardShadow, colors, radius, spacing, touchTarget, typography } from '../../core/theme';
import { AuthUser } from './AuthTypes';
import { useAuth } from './useAuth';

interface ProfileAvatarProps {
  name: string;
  avatarUrl?: string | null;
  localUri?: string | null;
  size?: number;
}

function ProfileAvatar({ name, avatarUrl, localUri, size = 64 }: ProfileAvatarProps) {
  const [imageFailed, setImageFailed] = useState(false);
  const resolvedUri = useMemo(() => {
    if (localUri) return localUri;
    return apiClient.resolveImageUrl(avatarUrl);
  }, [avatarUrl, localUri]);

  useEffect(() => {
    setImageFailed(false);
  }, [resolvedUri]);

  const initial = name.trim().charAt(0).toUpperCase() || 'T';
  const fontSize = Math.round(size * 0.38);

  if (resolvedUri && !imageFailed) {
    return (
      <Image
        source={{ uri: resolvedUri }}
        style={[
          styles.avatarImage,
          { width: size, height: size, borderRadius: size / 2 },
        ]}
        resizeMode="cover"
        accessibilityLabel={`รูปโปรไฟล์ของ ${name}`}
        onError={() => setImageFailed(true)}
      />
    );
  }

  return (
    <View
      style={[
        styles.avatarCircle,
        { width: size, height: size, borderRadius: size / 2 },
      ]}
    >
      <Text style={[styles.avatarInitial, { fontSize }]}>{initial}</Text>
    </View>
  );
}

interface AuthScreenProps {
  onUserChanged?: (user: AuthUser | null) => void;
  onNavigateOrders?: () => void;
  onNavigateAdmin?: () => void;
}

export function AuthScreen({
  onUserChanged,
  onNavigateOrders,
  onNavigateAdmin,
}: AuthScreenProps) {
  const {
    viewState,
    mode,
    user,
    isSubmitting,
    isAvatarSubmitting,
    isRefreshing,
    errorMessage,
    successBanner,
    switchMode,
    clearMessages,
    restoreSession,
    refreshOnPull,
    submitLogin,
    submitRegister,
    submitUpdateProfile,
    submitUploadAvatar,
    submitDeleteAvatar,
    submitChangePassword,
    requestLogout,
  } = useAuth(onUserChanged);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Modal แก้ไขข้อมูลส่วนตัว
  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [pendingAvatarUri, setPendingAvatarUri] = useState<string | null>(null);

  // Modal เปลี่ยนรหัสผ่าน
  const [changePassOpen, setChangePassOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (editProfileOpen) {
        setEditProfileOpen(false);
        return true;
      }
      if (changePassOpen) {
        setChangePassOpen(false);
        return true;
      }
      if (viewState === 'unauthenticated' && mode === 'register') {
        switchMode('login');
        return true;
      }
      return false;
    });

    return () => subscription.remove();
  }, [changePassOpen, editProfileOpen, mode, switchMode, viewState]);

  const handleSubmitAuth = () => {
    if (isSubmitting) return;
    if (mode === 'login') {
      void submitLogin(email, password);
      return;
    }
    void submitRegister(name, email, password, phone);
  };

  const openEditProfile = () => {
    if (!user) return;
    setEditName(user.name);
    setEditPhone(user.phone ?? '');
    setPendingAvatarUri(null);
    setEditProfileOpen(true);
  };

  const handleSaveProfile = async () => {
    if (isSubmitting || isAvatarSubmitting) return;
    const ok = await submitUpdateProfile(editName, editPhone);
    if (ok) {
      setEditProfileOpen(false);
    }
  };

  const handlePickAvatar = async () => {
    if (isSubmitting || isAvatarSubmitting) return;
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'ต้องการสิทธิ์เข้าถึงคลังภาพ',
        'กรุณาอนุญาตสิทธิ์การเข้าถึงรูปภาพในการตั้งค่าเครื่อง เพื่อเลือกรูปโปรไฟล์ของคุณ'
      );
      return;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.6,
    });

    if (res.canceled || !res.assets[0]) {
      return;
    }

    const asset = res.assets[0];
    setPendingAvatarUri(asset.uri);
    await submitUploadAvatar({
      uri: asset.uri,
      mimeType: asset.mimeType,
      fileName: asset.fileName,
    });
    setPendingAvatarUri(null);
  };

  const handleConfirmDeleteAvatar = () => {
    if (isSubmitting || isAvatarSubmitting || !user?.avatar_url) return;
    Alert.alert('ยืนยันลบรูปโปรไฟล์', 'คุณต้องการลบรูปโปรไฟล์ปัจจุบันใช่หรือไม่?', [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ลบรูปโปรไฟล์',
        style: 'destructive',
        onPress: () => {
          void submitDeleteAvatar();
        },
      },
    ]);
  };

  const openChangePassword = () => {
    setCurrentPassword('');
    setNewPassword('');
    setChangePassOpen(true);
  };

  const handleSavePassword = async () => {
    const ok = await submitChangePassword(currentPassword, newPassword);
    if (ok) {
      setChangePassOpen(false);
      setCurrentPassword('');
      setNewPassword('');
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 12 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        refreshControl={
          viewState === 'authenticated' ? (
            <RefreshControl
              refreshing={isRefreshing}
              onRefresh={() => void refreshOnPull()}
              colors={[colors.primary]}
            />
          ) : undefined
        }
      >
        <View style={styles.headerBlock}>
          <Text style={styles.pageTitle}>
            {viewState === 'authenticated' ? 'บัญชีของฉัน' : 'สมาชิก Tea Cafe'}
          </Text>
          <Text style={styles.pageSubtitle}>
            {viewState === 'authenticated'
              ? user?.role === 'admin'
                ? 'จัดการข้อมูลส่วนตัวและดูแลร้าน Tea Cafe ของคุณ'
                : 'จัดการข้อมูลส่วนตัวและตรวจสอบประวัติการสั่งซื้อของคุณ'
              : 'เข้าสู่ระบบหรือสมัครสมาชิกเพื่อสะสมออเดอร์และสั่งเครื่องดื่มแก้วโปรด'}
          </Text>
        </View>

        {viewState === 'loading' && (
          <View style={styles.card}>
            <View style={styles.centerState}>
              <ActivityIndicator size="large" color={colors.primary} />
              <Text style={styles.stateTitle}>กำลังโหลดข้อมูลบัญชี...</Text>
            </View>
          </View>
        )}

        {viewState === 'error' && (
          <View style={styles.card}>
            <View style={styles.errorBanner}>
              <Text style={styles.errorBannerTitle}>ไม่สามารถโหลดข้อมูลบัญชีได้</Text>
              <Text style={styles.errorBannerText}>
                {errorMessage ?? 'กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่อีกครั้ง'}
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="ลองโหลดข้อมูลบัญชีใหม่อีกครั้ง"
              onPress={() => void restoreSession()}
              style={({ pressed }) => [styles.accentButton, pressed && styles.pressed]}
            >
              <Text style={styles.accentButtonText}>ลองใหม่อีกครั้ง</Text>
            </Pressable>
          </View>
        )}

        {viewState === 'authenticated' && user && (
          <>
            {successBanner && (
              <View style={styles.successBanner}>
                <Ionicons name="checkmark-circle" size={20} color={colors.success} />
                <Text style={styles.successBannerText}>{successBanner}</Text>
              </View>
            )}

            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            )}

            {/* Profile Card */}
            <View style={styles.profileCard}>
              <View style={styles.profileRow}>
                <ProfileAvatar name={user.name} avatarUrl={user.avatar_url} size={64} />
                <View style={styles.profileInfo}>
                  <Text style={styles.profileName}>{user.name}</Text>
                  <Text style={styles.profileEmail}>{user.email}</Text>
                  <View style={styles.profileMetaRow}>
                    <View style={[styles.roleBadge, user.role === 'admin' && styles.roleBadgeAdmin]}>
                      <Text
                        style={[
                          styles.roleBadgeText,
                          user.role === 'admin' && styles.roleBadgeAdminText,
                        ]}
                      >
                        {user.role === 'admin' ? 'ผู้ดูแลร้าน' : 'สมาชิก'}
                      </Text>
                    </View>
                    <Text style={styles.phoneText}>
                      {user.phone ? `โทร ${user.phone}` : 'ยังไม่ระบุเบอร์โทร'}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Menu List */}
            <View style={styles.menuCard}>
              {user.role === 'admin' && onNavigateAdmin && (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="จัดการร้านค้า"
                    onPress={onNavigateAdmin}
                    style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed]}
                  >
                    <View style={[styles.menuIconWrap, styles.menuIconAdmin]}>
                      <Ionicons name="storefront-outline" size={20} color={colors.onPrimary} />
                    </View>
                    <View style={styles.menuTextWrap}>
                      <Text style={styles.menuTitle}>จัดการร้านค้า</Text>
                      <Text style={styles.menuSub}>จัดการเมนู รูปภาพ สต็อก และสถานะออเดอร์</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                  </Pressable>
                  <View style={styles.menuDivider} />
                </>
              )}

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="แก้ไขข้อมูลส่วนตัว"
                onPress={openEditProfile}
                style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed]}
              >
                <View style={styles.menuIconWrap}>
                  <Ionicons name="person-outline" size={20} color={colors.primary} />
                </View>
                <View style={styles.menuTextWrap}>
                  <Text style={styles.menuTitle}>แก้ไขข้อมูลส่วนตัว</Text>
                  <Text style={styles.menuSub}>เปลี่ยนรูปโปรไฟล์ ชื่อ-นามสกุล และเบอร์โทรศัพท์</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
              </Pressable>

              {user.role !== 'admin' && (
                <>
                  <View style={styles.menuDivider} />

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="ประวัติคำสั่งซื้อ"
                    onPress={onNavigateOrders}
                    style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed]}
                  >
                    <View style={styles.menuIconWrap}>
                      <Ionicons name="receipt-outline" size={20} color={colors.primary} />
                    </View>
                    <View style={styles.menuTextWrap}>
                      <Text style={styles.menuTitle}>ประวัติคำสั่งซื้อ</Text>
                      <Text style={styles.menuSub}>ติดตามสถานะเครื่องดื่มและออเดอร์ที่ผ่านมา</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
                  </Pressable>
                </>
              )}

              <View style={styles.menuDivider} />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="เปลี่ยนรหัสผ่าน"
                onPress={openChangePassword}
                style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed]}
              >
                <View style={styles.menuIconWrap}>
                  <Ionicons name="lock-closed-outline" size={20} color={colors.primary} />
                </View>
                <View style={styles.menuTextWrap}>
                  <Text style={styles.menuTitle}>เปลี่ยนรหัสผ่าน</Text>
                  <Text style={styles.menuSub}>อัปเดตรหัสผ่านเพื่อความปลอดภัยของบัญชี</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={colors.textSecondary} />
              </Pressable>

              <View style={styles.menuDivider} />

              <Pressable
                accessibilityRole="button"
                accessibilityLabel="ออกจากระบบ"
                disabled={isSubmitting}
                onPress={requestLogout}
                style={({ pressed }) => [styles.menuItem, pressed && styles.menuPressed]}
              >
                <View style={[styles.menuIconWrap, styles.menuIconDanger]}>
                  <Ionicons name="log-out-outline" size={20} color={colors.error} />
                </View>
                <View style={styles.menuTextWrap}>
                  <Text style={[styles.menuTitle, styles.dangerText]}>ออกจากระบบ</Text>
                </View>
              </Pressable>
            </View>
          </>
        )}

        {viewState === 'unauthenticated' && (
          <View style={styles.card}>
            <View style={styles.tabRow}>
              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="เข้าสู่ระบบ"
                accessibilityState={{ selected: mode === 'login' }}
                onPress={() => switchMode('login')}
                style={({ pressed }) => [
                  styles.tabButton,
                  mode === 'login' && styles.tabButtonActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>
                  เข้าสู่ระบบ
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="tab"
                accessibilityLabel="สมัครสมาชิก"
                accessibilityState={{ selected: mode === 'register' }}
                onPress={() => switchMode('register')}
                style={({ pressed }) => [
                  styles.tabButton,
                  mode === 'register' && styles.tabButtonActive,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.tabText, mode === 'register' && styles.tabTextActive]}>
                  สมัครสมาชิก
                </Text>
              </Pressable>
            </View>

            {successBanner && (
              <View style={styles.successBanner}>
                <Text style={styles.successBannerText}>{successBanner}</Text>
              </View>
            )}

            {errorMessage && (
              <View style={styles.errorBanner}>
                <Text style={styles.errorBannerText}>{errorMessage}</Text>
              </View>
            )}

            {mode === 'register' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>ชื่อ-นามสกุล</Text>
                <TextInput
                  accessibilityLabel="ช่องกรอกชื่อ-นามสกุล"
                  style={styles.input}
                  placeholder="เช่น ณิชา ชาไทย"
                  placeholderTextColor={colors.textSecondary}
                  value={name}
                  onChangeText={(text) => {
                    setName(text);
                    if (errorMessage) clearMessages();
                  }}
                  autoCapitalize="words"
                  editable={!isSubmitting}
                  returnKeyType="next"
                />
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>อีเมล</Text>
              <TextInput
                accessibilityLabel="ช่องกรอกอีเมล"
                style={styles.input}
                placeholder="name@example.com"
                placeholderTextColor={colors.textSecondary}
                value={email}
                onChangeText={(text) => {
                  setEmail(text);
                  if (errorMessage) clearMessages();
                }}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!isSubmitting}
                returnKeyType="next"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>รหัสผ่าน</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  accessibilityLabel="ช่องกรอกรหัสผ่าน"
                  style={[styles.input, styles.passwordInput]}
                  placeholder="อย่างน้อย 8 ตัวอักษร"
                  placeholderTextColor={colors.textSecondary}
                  value={password}
                  onChangeText={(text) => {
                    setPassword(text);
                    if (errorMessage) clearMessages();
                  }}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  editable={!isSubmitting}
                  returnKeyType={mode === 'register' ? 'next' : 'done'}
                  onSubmitEditing={mode === 'login' ? handleSubmitAuth : undefined}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={({ pressed }) => [styles.togglePasswordBtn, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color={colors.textPrimary}
                  />
                </Pressable>
              </View>
            </View>

            {mode === 'register' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>เบอร์โทรศัพท์ (ไม่บังคับ)</Text>
                <TextInput
                  accessibilityLabel="ช่องกรอกเบอร์โทรศัพท์"
                  style={styles.input}
                  placeholder="0812345678"
                  placeholderTextColor={colors.textSecondary}
                  value={phone}
                  onChangeText={(text) => {
                    setPhone(text);
                    if (errorMessage) clearMessages();
                  }}
                  keyboardType="phone-pad"
                  editable={!isSubmitting}
                  returnKeyType="done"
                  onSubmitEditing={handleSubmitAuth}
                />
              </View>
            )}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
              disabled={isSubmitting}
              onPress={handleSubmitAuth}
              style={({ pressed }) => [
                styles.primaryButton,
                isSubmitting && styles.disabledButton,
                pressed && styles.pressed,
              ]}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color={colors.onPrimary} />
              ) : (
                <Text style={styles.primaryButtonText}>
                  {mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}
                </Text>
              )}
            </Pressable>
          </View>
        )}
      </ScrollView>

      {/* Modal: แก้ไขข้อมูลส่วนตัว */}
      <Modal
        visible={editProfileOpen}
        animationType="slide"
        transparent
        onRequestClose={() => {
          if (!isSubmitting && !isAvatarSubmitting) setEditProfileOpen(false);
        }}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>แก้ไขข้อมูลส่วนตัว</Text>

            {user && (
              <View style={styles.avatarEditorBlock}>
                <View style={styles.avatarPreviewWrap}>
                  <ProfileAvatar
                    name={editName || user.name}
                    avatarUrl={user.avatar_url}
                    localUri={pendingAvatarUri}
                    size={88}
                  />
                  {isAvatarSubmitting && (
                    <View style={styles.avatarLoadingOverlay}>
                      <ActivityIndicator size="small" color={colors.onPrimary} />
                    </View>
                  )}
                </View>

                <View style={styles.avatarButtonsRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="เลือกรูปโปรไฟล์"
                    disabled={isSubmitting || isAvatarSubmitting}
                    onPress={() => void handlePickAvatar()}
                    style={({ pressed }) => [
                      styles.avatarPickBtn,
                      (isSubmitting || isAvatarSubmitting) && styles.disabledButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons name="camera-outline" size={18} color={colors.primary} />
                    <Text style={styles.avatarPickBtnText}>เลือกรูปโปรไฟล์</Text>
                  </Pressable>

                  {Boolean(user.avatar_url) && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="ลบรูปโปรไฟล์"
                      disabled={isSubmitting || isAvatarSubmitting}
                      onPress={handleConfirmDeleteAvatar}
                      style={({ pressed }) => [
                        styles.avatarDeleteBtn,
                        (isSubmitting || isAvatarSubmitting) && styles.disabledButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons name="trash-outline" size={18} color={colors.error} />
                      <Text style={styles.avatarDeleteBtnText}>ลบรูปโปรไฟล์</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>ชื่อ-นามสกุล</Text>
              <TextInput
                accessibilityLabel="แก้ไขชื่อ-นามสกุล"
                style={styles.input}
                value={editName}
                onChangeText={setEditName}
                placeholder="ระบุชื่อของคุณ"
                editable={!isSubmitting && !isAvatarSubmitting}
              />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>เบอร์โทรศัพท์</Text>
              <TextInput
                accessibilityLabel="แก้ไขเบอร์โทรศัพท์"
                style={styles.input}
                value={editPhone}
                onChangeText={setEditPhone}
                placeholder="0812345678"
                keyboardType="phone-pad"
                editable={!isSubmitting && !isAvatarSubmitting}
              />
            </View>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="ยกเลิกการแก้ไขข้อมูล"
                disabled={isSubmitting || isAvatarSubmitting}
                onPress={() => setEditProfileOpen(false)}
                style={[styles.cancelButton, (isSubmitting || isAvatarSubmitting) && styles.disabledButton]}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="บันทึกข้อมูลส่วนตัว"
                disabled={isSubmitting || isAvatarSubmitting}
                onPress={() => void handleSaveProfile()}
                style={[
                  styles.primaryButton,
                  styles.flex1,
                  (isSubmitting || isAvatarSubmitting) && styles.disabledButton,
                ]}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>บันทึก</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Modal: เปลี่ยนรหัสผ่าน */}
      <Modal
        visible={changePassOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setChangePassOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        >
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>เปลี่ยนรหัสผ่าน</Text>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>รหัสผ่านเดิม</Text>
              <TextInput
                accessibilityLabel="รหัสผ่านเดิม"
                style={styles.input}
                value={currentPassword}
                onChangeText={setCurrentPassword}
                secureTextEntry
                placeholder="กรอกรหัสผ่านปัจจุบัน"
                editable={!isSubmitting}
              />
            </View>
            <View style={styles.fieldGroup}>
              <Text style={styles.label}>รหัสผ่านใหม่ (8 ตัวอักษรขึ้นไป)</Text>
              <TextInput
                accessibilityLabel="รหัสผ่านใหม่"
                style={styles.input}
                value={newPassword}
                onChangeText={setNewPassword}
                secureTextEntry
                placeholder="กรอกรหัสผ่านใหม่"
                editable={!isSubmitting}
              />
            </View>
            <View style={styles.modalActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="ยกเลิกเปลี่ยนรหัสผ่าน"
                disabled={isSubmitting}
                onPress={() => setChangePassOpen(false)}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelButtonText}>ยกเลิก</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="ยืนยันเปลี่ยนรหัสผ่าน"
                disabled={isSubmitting}
                onPress={() => void handleSavePassword()}
                style={[styles.primaryButton, styles.flex1, isSubmitting && styles.disabledButton]}
              >
                {isSubmitting ? (
                  <ActivityIndicator size="small" color={colors.onPrimary} />
                ) : (
                  <Text style={styles.primaryButtonText}>บันทึกรหัสผ่าน</Text>
                )}
              </Pressable>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: {
    flexGrow: 1,
    padding: spacing.md,
    gap: spacing.md,
  },
  headerBlock: {
    paddingTop: spacing.xs,
    gap: spacing.xs,
  },
  pageTitle: {
    color: colors.primary,
    fontSize: typography.title,
    fontWeight: '700',
  },
  pageSubtitle: {
    color: colors.textSecondary,
    fontSize: typography.body,
    lineHeight: 21,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    ...cardShadow,
  },
  profileCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...cardShadow,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatarInitial: {
    color: colors.onPrimary,
    fontSize: typography.title,
    fontWeight: '700',
  },
  avatarEditorBlock: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  avatarPreviewWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLoadingOverlay: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  avatarPickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  avatarPickBtnText: {
    color: colors.primary,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  avatarDeleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.errorSurface,
    borderWidth: 1,
    borderColor: colors.error,
  },
  avatarDeleteBtnText: {
    color: colors.error,
    fontSize: typography.caption,
    fontWeight: '700',
  },
  profileInfo: {
    flex: 1,
    gap: 4,
  },
  profileName: {
    color: colors.textPrimary,
    fontSize: typography.subtitle,
    fontWeight: '700',
  },
  profileEmail: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  profileMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: 4,
  },
  roleBadge: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  roleBadgeAdmin: {
    backgroundColor: colors.accentSoft,
  },
  roleBadgeText: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
  },
  roleBadgeAdminText: {
    color: colors.accent,
  },
  phoneText: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  menuCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...cardShadow,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.md,
    minHeight: 60,
    gap: spacing.md,
  },
  menuPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  menuIconWrap: {
    width: 40,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconAdmin: {
    backgroundColor: colors.primary,
  },
  menuIconDanger: {
    backgroundColor: colors.errorSurface,
  },
  menuTextWrap: {
    flex: 1,
    gap: 2,
  },
  menuTitle: {
    color: colors.textPrimary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  menuSub: {
    color: colors.textSecondary,
    fontSize: typography.caption,
  },
  menuDivider: {
    height: 1,
    backgroundColor: colors.border,
    marginHorizontal: spacing.md,
  },
  dangerText: {
    color: colors.error,
  },
  centerState: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  stateTitle: {
    color: colors.textSecondary,
    fontSize: typography.body,
    fontWeight: '600',
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceMuted,
    borderRadius: radius.sm,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  tabButton: {
    flex: 1,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabButtonActive: {
    backgroundColor: colors.primary,
    ...buttonShadow,
  },
  tabText: {
    color: colors.textPrimary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  tabTextActive: {
    color: colors.onPrimary,
  },
  fieldGroup: {
    gap: spacing.xs,
  },
  label: {
    color: colors.textPrimary,
    fontSize: typography.body,
    fontWeight: '600',
  },
  input: {
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    color: colors.textPrimary,
    fontSize: typography.body,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  passwordInput: {
    flex: 1,
  },
  togglePasswordBtn: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.surfaceMuted,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButton: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    ...buttonShadow,
  },
  primaryButtonText: {
    color: colors.onPrimary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  accentButton: {
    minWidth: touchTarget.minWidth,
    minHeight: touchTarget.minHeight,
    backgroundColor: colors.accent,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    ...buttonShadow,
  },
  accentButtonText: {
    color: colors.onAccent,
    fontSize: typography.body,
    fontWeight: '700',
  },
  cancelButton: {
    minWidth: 96,
    minHeight: touchTarget.minHeight,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  cancelButtonText: {
    color: colors.textPrimary,
    fontSize: typography.body,
    fontWeight: '700',
  },
  disabledButton: {
    opacity: 0.6,
  },
  pressed: {
    opacity: 0.85,
  },
  errorBanner: {
    backgroundColor: colors.errorSurface,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radius.sm,
    padding: spacing.md,
    gap: spacing.xs,
  },
  errorBannerTitle: {
    color: colors.error,
    fontSize: typography.body,
    fontWeight: '700',
  },
  errorBannerText: {
    color: colors.error,
    fontSize: typography.body,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.successSurface,
    borderWidth: 1,
    borderColor: colors.success,
    borderRadius: radius.sm,
    padding: spacing.md,
  },
  successBannerText: {
    color: colors.success,
    fontSize: typography.body,
    fontWeight: '600',
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: typography.subtitle,
    fontWeight: '700',
  },
  modalActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  flex1: {
    flex: 1,
  },
});
