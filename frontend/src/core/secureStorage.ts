import * as SecureStore from 'expo-secure-store';

const AUTH_TOKEN_KEY = 'tea_cafe_auth_token';

/**
 * Stores JWT token exclusively in expo-secure-store (backed by Android Keystore).
 * Never use AsyncStorage for sensitive credentials or tokens.
 */
export async function saveAuthToken(token: string): Promise<void> {
  await SecureStore.setItemAsync(AUTH_TOKEN_KEY, token, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

export async function getAuthToken(): Promise<string | null> {
  return SecureStore.getItemAsync(AUTH_TOKEN_KEY);
}

export async function clearAuthToken(): Promise<void> {
  await SecureStore.deleteItemAsync(AUTH_TOKEN_KEY);
}
