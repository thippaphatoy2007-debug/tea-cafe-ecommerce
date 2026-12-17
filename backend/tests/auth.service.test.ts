import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import bcrypt from 'bcryptjs';
import jwt, { JwtPayload } from 'jsonwebtoken';
import { AppError } from '../src/middlewares/errorHandler';
import { AuthController } from '../src/modules/auth/controller';
import {
  AuthRepository,
  CreateCustomerInput,
  PublicUserRecord,
  UserRecord,
} from '../src/modules/auth/repository';
import { AuthService } from '../src/modules/auth/service';

class InMemoryAuthRepository implements AuthRepository {
  private users: UserRecord[] = [];
  private nextId = 1;
  public lastCreatedRoleAssigned = 'customer';

  async findByEmail(email: string): Promise<UserRecord | null> {
    return this.users.find((user) => user.email === email) ?? null;
  }

  async findById(id: number): Promise<UserRecord | null> {
    return this.users.find((user) => user.id === id) ?? null;
  }

  async findPublicById(id: number): Promise<PublicUserRecord | null> {
    const found = this.users.find((user) => user.id === id);
    if (!found) return null;
    return {
      id: found.id,
      name: found.name,
      email: found.email,
      role: found.role,
      phone: found.phone,
      avatar_url: found.avatar_url,
      is_active: found.is_active,
    };
  }

  async createCustomer(input: CreateCustomerInput): Promise<PublicUserRecord> {
    const created: UserRecord = {
      id: this.nextId++,
      name: input.name,
      email: input.email,
      password_hash: input.passwordHash,
      role: 'customer',
      phone: input.phone,
      avatar_url: null,
      is_active: 1,
    };
    this.users.push(created);
    this.lastCreatedRoleAssigned = created.role;
    return {
      id: created.id,
      name: created.name,
      email: created.email,
      role: created.role,
      phone: created.phone,
      avatar_url: created.avatar_url,
      is_active: created.is_active,
    };
  }

  async updateProfile(
    id: number,
    input: { name: string; phone: string | null; avatarUrl?: string | null }
  ): Promise<PublicUserRecord | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    user.name = input.name;
    user.phone = input.phone;
    if (input.avatarUrl !== undefined) {
      user.avatar_url = input.avatarUrl ?? null;
    }
    return this.findPublicById(id);
  }

  async updateAvatarUrl(id: number, avatarUrl: string | null): Promise<PublicUserRecord | null> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return null;
    user.avatar_url = avatarUrl;
    return this.findPublicById(id);
  }

  async updatePasswordHash(id: number, passwordHash: string): Promise<boolean> {
    const user = this.users.find((u) => u.id === id);
    if (!user) return false;
    user.password_hash = passwordHash;
    return true;
  }
}

const TEST_JWT_SECRET = 'tea-cafe-unit-test-secret-minimum-32-chars';

test('register rejects password shorter than 8 characters or longer than 128 characters', async () => {
  const repo = new InMemoryAuthRepository();
  const service = new AuthService(repo, TEST_JWT_SECRET, '24h');

  await assert.rejects(
    () =>
      service.register({
        name: 'Nicha',
        email: 'short@teacafe.dev',
        password: '1234567',
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );

  await assert.rejects(
    () =>
      service.register({
        name: 'Nicha',
        email: 'long@teacafe.dev',
        password: 'a'.repeat(129),
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );
});

test('register enforces default customer role (mass assignment prevention) and omits password_hash', async () => {
  const repo = new InMemoryAuthRepository();
  const service = new AuthService(repo, TEST_JWT_SECRET, '24h');
  const controller = new AuthController(service);

  let statusCode = 0;
  let jsonBody: Record<string, unknown> | null = null;

  const mockReq = {
    body: {
      name: 'Attacker User',
      email: 'attacker@teacafe.dev',
      password: 'StrongPassword123!',
      role: 'admin',
      is_active: 0,
    },
  } as Parameters<typeof controller.register>[0];

  const mockRes = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(payload: Record<string, unknown>) {
      jsonBody = payload;
      return this;
    },
  } as unknown as Parameters<typeof controller.register>[1];

  await controller.register(mockReq, mockRes, (err) => {
    if (err) throw err;
  });

  assert.equal(statusCode, 201);
  assert.ok(jsonBody);
  const userObj = (jsonBody as Record<string, unknown>).user as Record<string, unknown>;
  const token = (jsonBody as Record<string, unknown>).token as string;

  assert.equal(userObj.role, 'customer');
  assert.equal(repo.lastCreatedRoleAssigned, 'customer');
  assert.equal('password_hash' in userObj, false);
  assert.equal('passwordHash' in userObj, false);

  const decoded = jwt.verify(token, TEST_JWT_SECRET) as JwtPayload;
  assert.equal(decoded.role, 'customer');
  assert.equal(Number(decoded.exp) - Number(decoded.iat), 24 * 60 * 60);

  const saved = await repo.findByEmail('attacker@teacafe.dev');
  assert.ok(saved);
  assert.ok(saved.password_hash.startsWith('$2a$10$') || saved.password_hash.startsWith('$2b$10$'));
  assert.equal(await bcrypt.compare('StrongPassword123!', saved.password_hash), true);
});

test('login uses generic error message to prevent user enumeration and omits password_hash on success', async () => {
  const repo = new InMemoryAuthRepository();
  const service = new AuthService(repo, TEST_JWT_SECRET, '24h');

  await service.register({
    name: 'Nicha Tea',
    email: 'nicha@teacafe.dev',
    password: 'TeaPassword123!',
    phone: '0812345678',
  });

  await assert.rejects(
    () =>
      service.login({
        email: 'unknown@teacafe.dev',
        password: 'TeaPassword123!',
      }),
    (err: unknown) =>
      err instanceof AppError &&
      err.statusCode === 401 &&
      err.message === 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
  );

  await assert.rejects(
    () =>
      service.login({
        email: 'nicha@teacafe.dev',
        password: 'WrongPassword123!',
      }),
    (err: unknown) =>
      err instanceof AppError &&
      err.statusCode === 401 &&
      err.message === 'อีเมลหรือรหัสผ่านไม่ถูกต้อง'
  );

  const loginResult = await service.login({
    email: 'nicha@teacafe.dev',
    password: 'TeaPassword123!',
  });

  assert.equal('password_hash' in (loginResult.user as unknown as Record<string, unknown>), false);
  assert.equal(loginResult.user.email, 'nicha@teacafe.dev');

  const profile = await service.getCurrentUser(loginResult.user.id);
  assert.equal('password_hash' in (profile as unknown as Record<string, unknown>), false);
  assert.equal(profile.id, loginResult.user.id);
});

test('updateProfile updates only name and phone for authenticated user without changing role', async () => {
  const repo = new InMemoryAuthRepository();
  const service = new AuthService(repo, TEST_JWT_SECRET, '24h');
  const reg = await service.register({
    name: 'Old Name',
    email: 'profile@teacafe.dev',
    password: 'TeaPassword123!',
    phone: '0811111111',
  });

  const updated = await service.updateProfile(reg.user.id, {
    name: 'New Tea Name',
    phone: '0899999999',
  });
  assert.equal(updated.name, 'New Tea Name');
  assert.equal(updated.phone, '0899999999');
  assert.equal(updated.role, 'customer');
});

test('changePassword requires matching currentPassword and hashes new password', async () => {
  const repo = new InMemoryAuthRepository();
  const service = new AuthService(repo, TEST_JWT_SECRET, '24h');
  const reg = await service.register({
    name: 'Pass User',
    email: 'pass@teacafe.dev',
    password: 'OldPassword123!',
  });

  await assert.rejects(
    () =>
      service.changePassword(reg.user.id, {
        currentPassword: 'WrongPassword123!',
        newPassword: 'NewPassword123!',
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 401
  );

  await service.changePassword(reg.user.id, {
    currentPassword: 'OldPassword123!',
    newPassword: 'NewPassword123!',
  });

  const loggedIn = await service.login({
    email: 'pass@teacafe.dev',
    password: 'NewPassword123!',
  });
  assert.equal(loggedIn.user.id, reg.user.id);
});

test('uploadAvatar & deleteAvatar validate file magic bytes, use UUID filenames, and safely clean up old files', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tea-cafe-avatars-'));
  try {
    const repo = new InMemoryAuthRepository();
    const service = new AuthService(repo, TEST_JWT_SECRET, '24h', tmpDir);

    const reg = await service.register({
      name: 'Avatar User',
      email: 'avatar@teacafe.dev',
      password: 'TeaPassword123!',
    });
    assert.equal(reg.user.avatar_url, null);

    // Reject spoofed MIME with invalid magic bytes
    await assert.rejects(
      () =>
        service.uploadAvatar(reg.user.id, {
          buffer: Buffer.from('not-a-real-png-file-at-all'),
          mimetype: 'image/png',
          originalname: 'evil.png',
        }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_FILE_TYPE'
    );

    // Valid PNG magic bytes
    const pngHeader = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const uploaded1 = await service.uploadAvatar(reg.user.id, {
      buffer: pngHeader,
      mimetype: 'image/png',
      originalname: '../../traversal.png',
    });
    assert.ok(uploaded1.avatar_url?.startsWith('/uploads/avatars/'));
    assert.ok(uploaded1.avatar_url?.endsWith('.png'));
    assert.equal(uploaded1.avatar_url?.includes('traversal'), false);

    const firstFile = path.join(tmpDir, path.basename(uploaded1.avatar_url!));
    const stat1 = await fs.stat(firstFile);
    assert.equal(stat1.isFile(), true);

    // Upload second avatar (JPEG) -> old file should be removed
    const jpgHeader = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    const uploaded2 = await service.uploadAvatar(reg.user.id, {
      buffer: jpgHeader,
      mimetype: 'image/jpeg',
      originalname: 'photo.jpg',
    });
    assert.ok(uploaded2.avatar_url?.endsWith('.jpg'));
    assert.notEqual(uploaded2.avatar_url, uploaded1.avatar_url);
    await assert.rejects(() => fs.stat(firstFile));

    const secondFile = path.join(tmpDir, path.basename(uploaded2.avatar_url!));
    await fs.stat(secondFile);

    // Delete avatar -> avatar_url becomes null and file is deleted
    const afterDelete = await service.deleteAvatar(reg.user.id);
    assert.equal(afterDelete.avatar_url, null);
    await assert.rejects(() => fs.stat(secondFile));
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});

test('updateProfile rejects unsafe avatar_url schemes (javascript:/data:) and ignores role mass assignment', async () => {
  const repo = new InMemoryAuthRepository();
  const service = new AuthService(repo, TEST_JWT_SECRET, '24h');
  const controller = new AuthController(service);

  const reg = await service.register({
    name: 'Safe User',
    email: 'safe@teacafe.dev',
    password: 'TeaPassword123!',
  });

  await assert.rejects(
    () =>
      service.updateProfile(reg.user.id, {
        name: 'Safe User',
        phone: '0812345678',
        avatar_url: 'javascript:alert(1)',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
  );

  await assert.rejects(
    () =>
      service.updateProfile(reg.user.id, {
        name: 'Safe User',
        phone: '0812345678',
        avatar_url: 'data:image/png;base64,AAAA',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'VALIDATION_ERROR'
  );

  let jsonBody: Record<string, unknown> | null = null;
  const mockReq = {
    user: { id: reg.user.id, email: reg.user.email, role: 'customer' as const },
    body: {
      name: 'Updated Safe',
      phone: '0811112222',
      role: 'admin',
      id: 999,
    },
  } as unknown as Parameters<typeof controller.updateMe>[0];
  const mockRes = {
    status() {
      return this;
    },
    json(payload: Record<string, unknown>) {
      jsonBody = payload;
      return this;
    },
  } as unknown as Parameters<typeof controller.updateMe>[1];

  await controller.updateMe(mockReq, mockRes, (err) => {
    if (err) throw err;
  });

  const userOut = (jsonBody as Record<string, unknown>).user as Record<string, unknown>;
  assert.equal(userOut.id, reg.user.id);
  assert.equal(userOut.role, 'customer');
  assert.equal(userOut.name, 'Updated Safe');
});
