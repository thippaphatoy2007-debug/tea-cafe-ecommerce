import crypto from 'node:crypto';
import fsSync from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import { AppError } from '../../middlewares/errorHandler';
import { AuthRepository, PublicUserRecord, UserRecord, UserRole } from './repository';

export interface PublicUserDto {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  avatar_url: string | null;
}

export interface AuthResult {
  user: PublicUserDto;
  token: string;
}

export interface RegisterRequestInput {
  name?: unknown;
  email?: unknown;
  password?: unknown;
  phone?: unknown;
}

export interface LoginRequestInput {
  email?: unknown;
  password?: unknown;
}

export interface UpdateProfileInput {
  name?: unknown;
  phone?: unknown;
  avatar_url?: unknown;
}

export interface AvatarUploadFile {
  buffer: Buffer;
  mimetype: string;
  originalname?: string;
}

export interface ChangePasswordInput {
  currentPassword?: unknown;
  newPassword?: unknown;
}

const BCRYPT_COST = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// [K2 Security] เตรียม Dummy Hash เพื่อให้เวลาตอบสนองเมื่อไม่พบอีเมลใกล้เคียงกับตอนตรวจรหัสผ่านจริง
const DUMMY_BCRYPT_HASH = '$2a$10$Bdw.XVUzraL5RTSmhAujCuS8tFr80ySjcdpPW/YyBTccGayDq9DyO';
const GENERIC_LOGIN_ERROR_MESSAGE = 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
const DEFAULT_UPLOADS_AVATARS_DIR = path.resolve(__dirname, '../../../uploads/avatars');

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

function toPublicUserDto(user: PublicUserRecord | UserRecord): PublicUserDto {
  // [K2 Security] คัดเลือกเฉพาะฟิลด์ที่ปลอดภัย เพื่อรับประกันว่า password_hash จะไม่ถูกส่งกลับ Client
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    phone: user.phone ?? null,
    avatar_url: user.avatar_url ?? null,
  };
}

export function validateSafeAvatarUrl(rawUrl: unknown): string | null {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') {
    return null;
  }
  if (typeof rawUrl !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'ลิงก์รูปโปรไฟล์ไม่ถูกต้อง');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 500) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ลิงก์รูปโปรไฟล์ยาวเกิน 500 ตัวอักษร');
  }
  // [K2 Security] อนุญาตเฉพาะ URL แบบ https://, http:// หรือ /uploads/avatars/ เท่านั้น (ป้องกัน javascript: / data:)
  const isHttp = /^https?:\/\/[^\s]+$/i.test(trimmed);
  const isLocalUpload = /^\/uploads\/avatars\/[a-zA-Z0-9._-]+$/.test(trimmed);
  if (!isHttp && !isLocalUpload) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'ลิงก์รูปโปรไฟล์ต้องขึ้นต้นด้วย https://, http:// หรือ /uploads/avatars/ เท่านั้น'
    );
  }
  return trimmed;
}

function detectImageExtensionFromBuffer(
  buffer: Buffer,
  mimeType: string,
  originalname?: string
): string | null {
  const expectedExt = ALLOWED_IMAGE_MIME_TO_EXT[mimeType.toLowerCase()];
  if (!expectedExt || buffer.length < 12) {
    return null;
  }

  if (originalname) {
    const ext = path.extname(originalname).toLowerCase();
    if (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      return null;
    }
  }

  // [K2 Security] ตรวจสอบ Magic Bytes ของไฟล์จริง ป้องกันการปลอมแปลง MIME/นามสกุลไฟล์
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if (expectedExt === 'jpg' && isJpeg) return 'jpg';
  if (expectedExt === 'png' && isPng) return 'png';
  if (expectedExt === 'webp' && isWebp) return 'webp';
  return null;
}

async function safeDeleteLocalAvatarFile(
  avatarUrl: string | null | undefined,
  avatarsDir: string
): Promise<void> {
  if (!avatarUrl || !avatarUrl.startsWith('/uploads/avatars/')) {
    return;
  }
  const filename = avatarUrl.slice('/uploads/avatars/'.length);
  if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    return;
  }
  const resolvedDir = path.resolve(avatarsDir);
  const resolvedTarget = path.resolve(resolvedDir, filename);
  // [K2 Security] ยืนยันว่าไฟล์ที่ลบอยู่ภายในโฟลเดอร์ avatars เท่านั้น กัน Path Traversal
  if (!resolvedTarget.startsWith(`${resolvedDir}${path.sep}`)) {
    return;
  }
  try {
    await fs.unlink(resolvedTarget);
  } catch {
    // ไม่ต้องล้มเหลวหากไฟล์เก่าไม่มีอยู่แล้ว
  }
}

function normalizeEmail(rawEmail: unknown): string {
  if (typeof rawEmail !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'กรุณาระบุอีเมลให้ถูกต้อง');
  }
  const email = rawEmail.trim().toLowerCase();
  if (!email || email.length > 191 || !EMAIL_REGEX.test(email)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'รูปแบบอีเมลไม่ถูกต้อง หรือยาวเกิน 191 ตัวอักษร');
  }
  return email;
}

function validatePassword(rawPassword: unknown): string {
  if (typeof rawPassword !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'กรุณาระบุรหัสผ่าน');
  }
  if (rawPassword.length < 8 || rawPassword.length > 128) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'รหัสผ่านต้องมีความยาวระหว่าง 8 ถึง 128 ตัวอักษร'
    );
  }
  return rawPassword;
}

function normalizeName(rawName: unknown): string {
  if (typeof rawName !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'กรุณาระบุชื่อผู้ใช้งาน');
  }
  const name = rawName.trim();
  if (name.length < 2 || name.length > 120) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ชื่อผู้ใช้งานต้องยาว 2 ถึง 120 ตัวอักษร');
  }
  return name;
}

function normalizePhone(rawPhone: unknown): string | null {
  if (rawPhone === undefined || rawPhone === null || rawPhone === '') {
    return null;
  }
  if (typeof rawPhone !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'รูปแบบเบอร์โทรศัพท์ไม่ถูกต้อง');
  }
  const phone = rawPhone.trim();
  if (phone.length > 32) {
    throw new AppError(400, 'VALIDATION_ERROR', 'เบอร์โทรศัพท์ต้องยาวไม่เกิน 32 ตัวอักษร');
  }
  return phone;
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code?: string }).code === 'ER_DUP_ENTRY'
  );
}

export class AuthService {
  constructor(
    private readonly repository: AuthRepository,
    private readonly jwtSecret: string,
    private readonly jwtExpiresIn: string = '24h',
    private readonly avatarsDir: string = DEFAULT_UPLOADS_AVATARS_DIR
  ) {}

  private signAccessToken(user: PublicUserDto): string {
    const signOptions: SignOptions = {
      expiresIn: (this.jwtExpiresIn || '24h') as SignOptions['expiresIn'],
    };

    return jwt.sign(
      {
        sub: String(user.id),
        email: user.email,
        role: user.role,
      },
      this.jwtSecret,
      signOptions
    );
  }

  async register(input: RegisterRequestInput): Promise<AuthResult> {
    const name = normalizeName(input.name);
    const email = normalizeEmail(input.email);
    const password = validatePassword(input.password);
    const phone = normalizePhone(input.phone);

    // [K2 Security] ตรวจสอบอีเมลซ้ำและ Hash รหัสผ่านด้วย bcryptjs (cost >= 10) เพื่อป้องกัน Rainbow Table
    const existing = await this.repository.findByEmail(email);
    if (existing) {
      throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'อีเมลนี้ถูกใช้งานแล้ว');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_COST);

    try {
      // [K2 Security] ป้องกัน Mass Assignment โดยไม่รับค่า role จาก request body และสร้างเป็น customer เสมอ
      const created = await this.repository.createCustomer({
        name,
        email,
        passwordHash,
        phone,
      });

      const publicUser = toPublicUserDto({
        ...created,
        role: 'customer',
      });

      return {
        user: publicUser,
        token: this.signAccessToken(publicUser),
      };
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) {
        throw new AppError(409, 'EMAIL_ALREADY_EXISTS', 'อีเมลนี้ถูกใช้งานแล้ว');
      }
      throw err;
    }
  }

  async login(input: LoginRequestInput): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const password = validatePassword(input.password);

    const userRecord = await this.repository.findByEmail(email);
    if (!userRecord) {
      // [K2 Security] รัน bcrypt.compare กับ Dummy Hash และคืนข้อความกลางเพื่อกัน User Enumeration
      await bcrypt.compare(password, DUMMY_BCRYPT_HASH);
      throw new AppError(401, 'INVALID_CREDENTIALS', GENERIC_LOGIN_ERROR_MESSAGE);
    }

    const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
    if (!passwordMatches || userRecord.is_active !== 1) {
      // [K2 Security] ใช้ข้อความ Error กลางๆ เดียวกันทั้งกรณีรหัสผิดและไม่พบบัญชี
      throw new AppError(401, 'INVALID_CREDENTIALS', GENERIC_LOGIN_ERROR_MESSAGE);
    }

    const publicUser = toPublicUserDto(userRecord);
    return {
      user: publicUser,
      token: this.signAccessToken(publicUser),
    };
  }

  async getCurrentUser(userId: number): Promise<PublicUserDto> {
    const userRecord = await this.repository.findPublicById(userId);
    if (!userRecord || userRecord.is_active !== 1) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    return toPublicUserDto(userRecord);
  }

  async updateProfile(userId: number, input: UpdateProfileInput): Promise<PublicUserDto> {
    const name = normalizeName(input.name);
    const phone = normalizePhone(input.phone);
    const hasAvatarField = input.avatar_url !== undefined;
    const avatarUrl = hasAvatarField ? validateSafeAvatarUrl(input.avatar_url) : undefined;

    const existing = hasAvatarField ? await this.repository.findPublicById(userId) : null;
    if (hasAvatarField && (!existing || existing.is_active !== 1)) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    // [K2 Security] ใช้ userId จาก JWT เท่านั้น และอัปเดตเฉพาะ name/phone/avatar_url กัน Mass Assignment
    const updated = await this.repository.updateProfile(userId, { name, phone, avatarUrl });
    if (!updated || updated.is_active !== 1) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    if (
      hasAvatarField &&
      existing?.avatar_url &&
      existing.avatar_url !== updated.avatar_url
    ) {
      await safeDeleteLocalAvatarFile(existing.avatar_url, this.avatarsDir);
    }

    return toPublicUserDto(updated);
  }

  async uploadAvatar(userId: number, file: AvatarUploadFile | undefined): Promise<PublicUserDto> {
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'กรุณาเลือกรูปโปรไฟล์ที่ต้องการอัปโหลด');
    }

    const ext = detectImageExtensionFromBuffer(file.buffer, file.mimetype, file.originalname);
    if (!ext) {
      throw new AppError(
        400,
        'INVALID_FILE_TYPE',
        'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP เท่านั้น'
      );
    }

    const existing = await this.repository.findPublicById(userId);
    if (!existing || existing.is_active !== 1) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    // [K2 Security] สุ่มชื่อไฟล์ด้วย UUID เพื่อป้องกัน Path Traversal และไม่ใช้ชื่อไฟล์จากเครื่องผู้ใช้
    const filename = `${crypto.randomUUID()}.${ext}`;
    fsSync.mkdirSync(this.avatarsDir, { recursive: true });
    const targetPath = path.join(this.avatarsDir, filename);
    await fs.writeFile(targetPath, file.buffer);

    const avatarUrl = `/uploads/avatars/${filename}`;
    let updated: PublicUserRecord | null = null;
    try {
      updated = await this.repository.updateAvatarUrl(userId, avatarUrl);
    } catch (err) {
      await safeDeleteLocalAvatarFile(avatarUrl, this.avatarsDir);
      throw err;
    }

    if (!updated || updated.is_active !== 1) {
      await safeDeleteLocalAvatarFile(avatarUrl, this.avatarsDir);
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    if (existing.avatar_url && existing.avatar_url !== avatarUrl) {
      await safeDeleteLocalAvatarFile(existing.avatar_url, this.avatarsDir);
    }

    return toPublicUserDto(updated);
  }

  async deleteAvatar(userId: number): Promise<PublicUserDto> {
    const existing = await this.repository.findPublicById(userId);
    if (!existing || existing.is_active !== 1) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    const updated = await this.repository.updateAvatarUrl(userId, null);
    if (!updated || updated.is_active !== 1) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    await safeDeleteLocalAvatarFile(existing.avatar_url, this.avatarsDir);
    return toPublicUserDto(updated);
  }

  async changePassword(userId: number, input: ChangePasswordInput): Promise<void> {
    const currentPassword = validatePassword(input.currentPassword);
    const newPassword = validatePassword(input.newPassword);

    if (currentPassword === newPassword) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสผ่านเดิม');
    }

    const userRecord = await this.repository.findById(userId);
    if (!userRecord || userRecord.is_active !== 1) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }

    // [K2 Security] ตรวจสอบรหัสผ่านเดิมด้วย bcrypt ก่อนอนุญาตให้เปลี่ยนรหัสผ่านใหม่
    const matches = await bcrypt.compare(currentPassword, userRecord.password_hash);
    if (!matches) {
      throw new AppError(401, 'INVALID_CURRENT_PASSWORD', 'รหัสผ่านเดิมไม่ถูกต้อง');
    }

    const newHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    const updated = await this.repository.updatePasswordHash(userId, newHash);
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'ไม่พบข้อมูลผู้ใช้งาน');
    }
  }
}
