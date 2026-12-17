import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { ApiClientError } from '../../core/apiClient';
import { authRepository } from './AuthRepository';
import { AuthMode, AuthUser, AuthViewState, AvatarAssetInput } from './AuthTypes';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface UseAuthResult {
  viewState: AuthViewState;
  mode: AuthMode;
  user: AuthUser | null;
  isSubmitting: boolean;
  isAvatarSubmitting: boolean;
  isRefreshing: boolean;
  errorMessage: string | null;
  successBanner: string | null;
  switchMode: (nextMode: AuthMode) => void;
  clearMessages: () => void;
  restoreSession: () => Promise<void>;
  refreshOnPull: () => Promise<void>;
  submitLogin: (email: string, password: string) => Promise<void>;
  submitRegister: (name: string, email: string, password: string, phone: string) => Promise<void>;
  submitUpdateProfile: (name: string, phone: string) => Promise<boolean>;
  submitUploadAvatar: (imageAsset: AvatarAssetInput) => Promise<boolean>;
  submitDeleteAvatar: () => Promise<boolean>;
  submitChangePassword: (currentPassword: string, newPassword: string) => Promise<boolean>;
  requestLogout: () => void;
}

function validateCredentials(email: string, password: string): string | null {
  const trimmedEmail = email.trim().toLowerCase();
  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
    return 'กรุณากรอกอีเมลให้ถูกต้อง';
  }
  if (password.length < 8 || password.length > 128) {
    return 'รหัสผ่านต้องมีความยาว 8 ถึง 128 ตัวอักษร';
  }
  return null;
}

export function useAuth(onUserChanged?: (user: AuthUser | null) => void): UseAuthResult {
  const [viewState, setViewState] = useState<AuthViewState>('loading');
  const [mode, setMode] = useState<AuthMode>('login');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isAvatarSubmitting, setIsAvatarSubmitting] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  const onUserChangedRef = useRef(onUserChanged);
  useEffect(() => {
    onUserChangedRef.current = onUserChanged;
  }, [onUserChanged]);

  const syncUserState = useCallback((nextUser: AuthUser | null) => {
    setUser(nextUser);
    onUserChangedRef.current?.(nextUser);
  }, []);

  const restoreSession = useCallback(async () => {
    setViewState('loading');
    setErrorMessage(null);

    try {
      const hasToken = await authRepository.hasStoredToken();
      if (!hasToken) {
        syncUserState(null);
        setViewState('unauthenticated');
        return;
      }

      const currentUser = await authRepository.getCurrentUser();
      syncUserState(currentUser);
      setViewState('authenticated');
    } catch (err: unknown) {
      if (err instanceof ApiClientError && (err.status === 401 || err.status === 404)) {
        await authRepository.logout();
        syncUserState(null);
        setViewState('unauthenticated');
        return;
      }

      const message =
        err instanceof ApiClientError
          ? err.message
          : 'ไม่สามารถตรวจสอบข้อมูลบัญชีได้ กรุณาลองใหม่อีกครั้ง';
      setErrorMessage(message);
      setViewState('error');
    }
  }, [syncUserState]);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const refreshOnPull = useCallback(async () => {
    setIsRefreshing(true);
    setErrorMessage(null);
    setSuccessBanner(null);
    try {
      const latestUser = await authRepository.getCurrentUser();
      syncUserState(latestUser);
    } catch (err: unknown) {
      if (err instanceof ApiClientError && err.status === 401) {
        await authRepository.logout();
        syncUserState(null);
        setViewState('unauthenticated');
        setErrorMessage('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
        return;
      }
      setErrorMessage(
        err instanceof ApiClientError ? err.message : 'ไม่สามารถอัปเดตข้อมูลบัญชีได้'
      );
    } finally {
      setIsRefreshing(false);
    }
  }, [syncUserState]);

  const switchMode = useCallback((nextMode: AuthMode) => {
    setMode(nextMode);
    setErrorMessage(null);
    setSuccessBanner(null);
  }, []);

  const clearMessages = useCallback(() => {
    setErrorMessage(null);
    setSuccessBanner(null);
  }, []);

  const submitLogin = useCallback(
    async (email: string, password: string) => {
      setErrorMessage(null);
      setSuccessBanner(null);

      const validationError = validateCredentials(email, password);
      if (validationError) {
        setErrorMessage(validationError);
        return;
      }

      setIsSubmitting(true);
      try {
        const loggedInUser = await authRepository.login({
          email: email.trim().toLowerCase(),
          password,
        });
        syncUserState(loggedInUser);
        setSuccessBanner('เข้าสู่ระบบเรียบร้อยแล้ว');
        setViewState('authenticated');
      } catch (err: unknown) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'ไม่สามารถเข้าสู่ระบบได้ กรุณาลองใหม่อีกครั้ง';
        setErrorMessage(message);
      } finally {
        setIsSubmitting(false);
      }
    },
    [syncUserState]
  );

  const submitRegister = useCallback(
    async (name: string, email: string, password: string, phone: string) => {
      setErrorMessage(null);
      setSuccessBanner(null);

      const trimmedName = name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 120) {
        setErrorMessage('ชื่อผู้ใช้งานต้องยาว 2 ถึง 120 ตัวอักษร');
        return;
      }

      const validationError = validateCredentials(email, password);
      if (validationError) {
        setErrorMessage(validationError);
        return;
      }

      const trimmedPhone = phone.trim();
      if (trimmedPhone.length > 32) {
        setErrorMessage('เบอร์โทรศัพท์ต้องยาวไม่เกิน 32 ตัวอักษร');
        return;
      }

      setIsSubmitting(true);
      try {
        const createdUser = await authRepository.register({
          name: trimmedName,
          email: email.trim().toLowerCase(),
          password,
          phone: trimmedPhone || undefined,
        });
        syncUserState(createdUser);
        setSuccessBanner('สมัครสมาชิกสำเร็จ ยินดีต้อนรับสู่ Tea Cafe');
        setViewState('authenticated');
      } catch (err: unknown) {
        const message =
          err instanceof ApiClientError
            ? err.message
            : 'ไม่สามารถสมัครสมาชิกได้ กรุณาลองใหม่อีกครั้ง';
        setErrorMessage(message);
      } finally {
        setIsSubmitting(false);
      }
    },
    [syncUserState]
  );

  const submitUpdateProfile = useCallback(
    async (name: string, phone: string): Promise<boolean> => {
      const trimmedName = name.trim();
      if (trimmedName.length < 2 || trimmedName.length > 120) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'ชื่อ-นามสกุลต้องยาว 2 ถึง 120 ตัวอักษร');
        return false;
      }
      const trimmedPhone = phone.trim();
      if (trimmedPhone.length > 32) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'เบอร์โทรศัพท์ต้องยาวไม่เกิน 32 ตัวอักษร');
        return false;
      }

      setIsSubmitting(true);
      try {
        const updated = await authRepository.updateProfile({
          name: trimmedName,
          phone: trimmedPhone || undefined,
        });
        syncUserState(updated);
        setSuccessBanner('บันทึกข้อมูลส่วนตัวเรียบร้อยแล้ว');
        return true;
      } catch (err: unknown) {
        const msg =
          err instanceof ApiClientError ? err.message : 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่';
        Alert.alert('แจ้งเตือน', msg);
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    [syncUserState]
  );

  const submitUploadAvatar = useCallback(
    async (imageAsset: AvatarAssetInput): Promise<boolean> => {
      if (isAvatarSubmitting || isSubmitting) return false;
      setIsAvatarSubmitting(true);
      try {
        const updated = await authRepository.uploadAvatar(imageAsset);
        // อัปเดต State โดยตรง ไม่กระตุ้น useEffect ดึงข้อมูลซ้ำ
        syncUserState(updated);
        setSuccessBanner('อัปเดตรูปโปรไฟล์เรียบร้อยแล้ว');
        return true;
      } catch (err: unknown) {
        const msg =
          err instanceof ApiClientError
            ? err.message
            : 'ไม่สามารถอัปโหลดรูปโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง';
        Alert.alert('แจ้งเตือน', msg);
        return false;
      } finally {
        setIsAvatarSubmitting(false);
      }
    },
    [isAvatarSubmitting, isSubmitting, syncUserState]
  );

  const submitDeleteAvatar = useCallback(async (): Promise<boolean> => {
    if (isAvatarSubmitting || isSubmitting) return false;
    setIsAvatarSubmitting(true);
    try {
      const updated = await authRepository.deleteAvatar();
      syncUserState(updated);
      setSuccessBanner('ลบรูปโปรไฟล์เรียบร้อยแล้ว');
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof ApiClientError
          ? err.message
          : 'ไม่สามารถลบรูปโปรไฟล์ได้ กรุณาลองใหม่อีกครั้ง';
      Alert.alert('แจ้งเตือน', msg);
      return false;
    } finally {
      setIsAvatarSubmitting(false);
    }
  }, [isAvatarSubmitting, isSubmitting, syncUserState]);

  const submitChangePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<boolean> => {
      if (currentPassword.length < 8 || newPassword.length < 8 || newPassword.length > 128) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'รหัสผ่านต้องมีความยาว 8 ถึง 128 ตัวอักษร');
        return false;
      }
      if (currentPassword === newPassword) {
        Alert.alert('ข้อมูลไม่ถูกต้อง', 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
        return false;
      }

      setIsSubmitting(true);
      try {
        await authRepository.changePassword({ currentPassword, newPassword });
        setSuccessBanner('เปลี่ยนรหัสผ่านเรียบร้อยแล้ว');
        return true;
      } catch (err: unknown) {
        const msg =
          err instanceof ApiClientError ? err.message : 'ไม่สามารถเปลี่ยนรหัสผ่านได้';
        Alert.alert('แจ้งเตือน', msg);
        return false;
      } finally {
        setIsSubmitting(false);
      }
    },
    []
  );

  const performLogout = useCallback(async () => {
    setIsSubmitting(true);
    try {
      await authRepository.logout();
      syncUserState(null);
      setErrorMessage(null);
      setSuccessBanner('ออกจากระบบเรียบร้อยแล้ว');
      setMode('login');
      setViewState('unauthenticated');
    } finally {
      setIsSubmitting(false);
    }
  }, [syncUserState]);

  const requestLogout = useCallback(() => {
    Alert.alert('ยืนยันออกจากระบบ', 'คุณต้องการออกจากระบบบัญชี Tea Cafe ใช่หรือไม่?', [
      { text: 'ยกเลิก', style: 'cancel' },
      {
        text: 'ออกจากระบบ',
        style: 'destructive',
        onPress: () => {
          void performLogout();
        },
      },
    ]);
  }, [performLogout]);

  return {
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
  };
}
