import { FileSystemUploadType, uploadAsync } from 'expo-file-system/legacy';
import { Platform } from 'react-native';
import { getAuthToken } from './secureStorage';

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  headers?: Record<string, string>;
  timeoutMs?: number;
  skipAuth?: boolean;
}

const DEFAULT_TIMEOUT_MS = 12000;
const UPLOAD_TIMEOUT_MS = 30000;

function getBaseUrl(): string {
  const url = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!url) {
    return 'http://10.0.2.2:4000';
  }
  return url.replace(/\/+$/, '').replace(/\/api$/i, '');
}

function buildApiUrl(path: string): string {
  const normalizedPath = `/${path.replace(/^\/+/, '')}`;
  return `${getBaseUrl()}${normalizedPath}`;
}

export interface UploadImageAsset {
  uri: string;
  mimeType?: string | null;
  fileName?: string | null;
}

const VALID_IMAGE_MIMES: Record<string, { mime: string; ext: string }> = {
  'image/jpeg': { mime: 'image/jpeg', ext: 'jpg' },
  'image/jpg': { mime: 'image/jpeg', ext: 'jpg' },
  'image/png': { mime: 'image/png', ext: 'png' },
  'image/webp': { mime: 'image/webp', ext: 'webp' },
};

export function buildUploadFilePart(
  asset: UploadImageAsset,
  baseName: string
): { uri: string; name: string; type: string } {
  const rawMime = typeof asset.mimeType === 'string' ? asset.mimeType.trim().toLowerCase() : '';
  let resolved = VALID_IMAGE_MIMES[rawMime];

  if (!resolved) {
    const candidate = `${asset.fileName ?? ''} ${asset.uri}`.toLowerCase();
    if (candidate.includes('.png')) {
      resolved = { mime: 'image/png', ext: 'png' };
    } else if (candidate.includes('.webp')) {
      resolved = { mime: 'image/webp', ext: 'webp' };
    } else {
      resolved = { mime: 'image/jpeg', ext: 'jpg' };
    }
  }

  return {
    uri: asset.uri,
    name: `${baseName}.${resolved.ext}`,
    type: resolved.mime,
  };
}

/**
 * แปลง path รูปภาพ (เช่น /uploads/products/xxx.jpg) ให้เป็น URL เต็มโดยใช้ EXPO_PUBLIC_API_URL
 * และกรองเฉพาะโปรโตคอลที่ปลอดภัย (https://, http://, หรือ /uploads/)
 */
export function resolveImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith('/uploads/')) {
    return `${getBaseUrl()}${trimmed}`;
  }
  return null;
}

function mapFriendlyErrorMessage(status: number, rawMessage: unknown): string {
  if (typeof rawMessage === 'string' && rawMessage.trim()) {
    // ป้องกันการโชว์ข้อความภาษาอังกฤษดิบๆ หรือ path API ในหน้าจอ
    const hasAsciiOnly = /^[\x20-\x7E]+$/.test(rawMessage.trim());
    if (!hasAsciiOnly && !rawMessage.includes('/api/')) {
      return rawMessage.trim();
    }
  }
  if (status === 401) {
    return 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
  }
  if (status === 403) {
    return 'หน้านี้สำหรับผู้ดูแลร้านเท่านั้น';
  }
  if (status === 404) {
    return 'ไม่พบข้อมูลที่ต้องการ';
  }
  if (status === 429) {
    return 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่';
  }
  return 'ไม่สามารถเชื่อมต่อบริการได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง';
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS,
    skipAuth = false,
  } = options;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    const requestHeaders: Record<string, string> = {
      Accept: 'application/json',
      ...headers,
    };

    if (body !== undefined && !isFormData) {
      requestHeaders['Content-Type'] = 'application/json';
    }

    if (!skipAuth) {
      const token = await getAuthToken();
      if (token) {
        requestHeaders.Authorization = `Bearer ${token}`;
      }
    }

    const response = await fetch(buildApiUrl(path), {
      method,
      headers: requestHeaders,
      body:
        body === undefined
          ? undefined
          : isFormData
          ? (body as FormData)
          : JSON.stringify(body),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: Record<string, unknown> | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const apiErr = (parsed?.error ?? {}) as Record<string, unknown>;
      const code = typeof apiErr.code === 'string' ? apiErr.code : 'HTTP_ERROR';
      const message = mapFriendlyErrorMessage(response.status, apiErr.message);
      throw new ApiClientError(response.status, code, message);
    }

    return (parsed as T) ?? ({} as T);
  } catch (error: unknown) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiClientError(
        408,
        'REQUEST_TIMEOUT',
        'การเชื่อมต่อใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง'
      );
    }
    throw new ApiClientError(
      0,
      'NETWORK_ERROR',
      'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาตรวจสอบการเชื่อมต่ออินเทอร์เน็ตแล้วลองใหม่'
    );
  } finally {
    clearTimeout(timer);
  }
}

function mapUploadErrorMessage(status: number, code: string, rawMessage: unknown): string {
  if (status === 401) {
    return 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง';
  }
  if (status === 403) {
    return 'ไม่มีสิทธิ์ดำเนินการอัปโหลดรูปภาพ';
  }
  if (status === 404) {
    return 'ไม่พบระบบอัปโหลด กรุณาตรวจสอบเซิร์ฟเวอร์';
  }
  if (status === 413 || code === 'LIMIT_FILE_SIZE') {
    return 'ขนาดรูปภาพใหญ่เกินไป (สูงสุด 5 MB)';
  }
  if (status === 415 || code === 'INVALID_FILE_TYPE') {
    return 'รูปแบบไฟล์รูปภาพไม่รองรับ (ใช้ได้เฉพาะ JPG, PNG หรือ WebP)';
  }
  if (status === 429) {
    return 'ทำรายการถี่เกินไป กรุณารอสักครู่';
  }
  if (status >= 500) {
    return 'เซิร์ฟเวอร์ขัดข้องชั่วคราว กรุณาลองใหม่อีกครั้ง';
  }
  if (typeof rawMessage === 'string' && rawMessage.trim()) {
    const hasAsciiOnly = /^[\x20-\x7E]+$/.test(rawMessage.trim());
    if (!hasAsciiOnly && !rawMessage.includes('/api/')) {
      return rawMessage.trim();
    }
  }
  if (status === 400) {
    return 'รูปแบบไฟล์รูปภาพไม่รองรับ (ใช้ได้เฉพาะ JPG, PNG หรือ WebP)';
  }
  return 'อัปโหลดรูปภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง';
}

async function uploadMultipart<T>(
  path: string,
  asset: UploadImageAsset,
  fieldName: string,
  timeoutMs: number = UPLOAD_TIMEOUT_MS
): Promise<T> {
  const filePart = buildUploadFilePart(asset, fieldName);
  const url = buildApiUrl(path);

  try {
    const token = await getAuthToken();
    let status = 0;
    let rawText = '';

    if (Platform.OS !== 'web') {
      // ใช้ expo-file-system/legacy uploadAsync (OkHttp MULTIPART เนทีฟ) เพื่อความเสถียรบน Android Expo Go
      const headers: Record<string, string> = {
        Accept: 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const result = await uploadAsync(url, filePart.uri, {
        httpMethod: 'POST',
        uploadType: FileSystemUploadType.MULTIPART,
        fieldName,
        mimeType: filePart.type,
        headers,
      });
      status = result.status;
      rawText = result.body ?? '';
    } else {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const formData = new FormData();
        formData.append(fieldName, filePart as unknown as Blob);
        const headers: Record<string, string> = {
          Accept: 'application/json',
        };
        if (token) {
          headers.Authorization = `Bearer ${token}`;
        }
        const response = await fetch(url, {
          method: 'POST',
          headers,
          body: formData,
          signal: controller.signal,
        });
        status = response.status;
        rawText = await response.text();
      } finally {
        clearTimeout(timer);
      }
    }

    let parsed: Record<string, unknown> | null = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText) as Record<string, unknown>;
      } catch {
        parsed = null;
      }
    }

    if (status < 200 || status >= 300) {
      const apiErr = (parsed?.error ?? {}) as Record<string, unknown>;
      const code = typeof apiErr.code === 'string' ? apiErr.code : 'UPLOAD_ERROR';
      if (typeof __DEV__ !== 'undefined' && __DEV__) {
        console.warn('[TeaCafeUpload] HTTP error:', {
          status,
          responseBody: rawText.slice(0, 300),
          uri: filePart.uri,
          mimeType: filePart.type,
        });
      }
      throw new ApiClientError(
        status,
        code,
        mapUploadErrorMessage(status, code, apiErr.message)
      );
    }

    return (parsed as T) ?? ({} as T);
  } catch (error: unknown) {
    if (error instanceof ApiClientError) {
      throw error;
    }
    if (typeof __DEV__ !== 'undefined' && __DEV__) {
      console.warn('[TeaCafeUpload] Request failed:', {
        message: error instanceof Error ? error.message : String(error),
        uri: filePart.uri,
        mimeType: filePart.type,
      });
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiClientError(
        408,
        'UPLOAD_TIMEOUT',
        'การอัปโหลดรูปภาพใช้เวลานานเกินไป กรุณาลองใหม่อีกครั้ง'
      );
    }
    throw new ApiClientError(
      0,
      'UPLOAD_FAILED',
      'ไม่สามารถส่งไฟล์รูปภาพไปยังเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง'
    );
  }
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  timestamp: string;
  database: {
    connected: boolean;
    latencyMs: number;
  };
}

export const apiClient = {
  getBaseUrl,
  resolveImageUrl,
  get: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'POST', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: Omit<RequestOptions, 'method' | 'body'>) =>
    request<T>(path, { ...options, method: 'DELETE' }),
  uploadMultipart,
  checkHealth: () =>
    request<HealthResponse>('/api/health', { method: 'GET', skipAuth: true }),
};
