import { apiClient } from '../../core/apiClient';
import { clearAuthToken, getAuthToken, saveAuthToken } from '../../core/secureStorage';
import {
  AuthResponse,
  AuthUser,
  AvatarAssetInput,
  ChangePasswordPayload,
  LoginPayload,
  MeResponse,
  RegisterPayload,
  UpdateProfilePayload,
} from './AuthTypes';

export const authRepository = {
  async login(payload: LoginPayload): Promise<AuthUser> {
    const response = await apiClient.post<AuthResponse>('/api/auth/login', payload, {
      skipAuth: true,
    });
    // [K2 Security] บันทึก JWT Token ลง expo-secure-store (Android Keystore) เท่านั้น ห้ามใช้ AsyncStorage
    await saveAuthToken(response.token);
    return response.user;
  },

  async register(payload: RegisterPayload): Promise<AuthUser> {
    const response = await apiClient.post<AuthResponse>('/api/auth/register', payload, {
      skipAuth: true,
    });
    await saveAuthToken(response.token);
    return response.user;
  },

  async getCurrentUser(): Promise<AuthUser> {
    const response = await apiClient.get<MeResponse>('/api/auth/me');
    return response.user;
  },

  async updateProfile(payload: UpdateProfilePayload): Promise<AuthUser> {
    const response = await apiClient.patch<MeResponse>('/api/auth/me', payload);
    return response.user;
  },

  async uploadAvatar(imageAsset: AvatarAssetInput): Promise<AuthUser> {
    const response = await apiClient.uploadMultipart<MeResponse>(
      '/api/auth/me/avatar',
      imageAsset,
      'avatar'
    );
    return response.user;
  },

  async deleteAvatar(): Promise<AuthUser> {
    const response = await apiClient.delete<MeResponse>('/api/auth/me/avatar');
    return response.user;
  },

  async changePassword(payload: ChangePasswordPayload): Promise<void> {
    await apiClient.patch<{ ok: boolean }>('/api/auth/password', payload);
  },

  async hasStoredToken(): Promise<boolean> {
    const token = await getAuthToken();
    return Boolean(token);
  },

  async logout(): Promise<void> {
    await clearAuthToken();
  },
};
