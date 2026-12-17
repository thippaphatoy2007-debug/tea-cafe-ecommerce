import { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';

export type UserRole = 'customer' | 'admin';

export interface UserRecord {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  phone: string | null;
  avatar_url: string | null;
  is_active: number;
}

export interface PublicUserRecord {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  avatar_url: string | null;
  is_active: number;
}

export interface CreateCustomerInput {
  name: string;
  email: string;
  passwordHash: string;
  phone: string | null;
}

export interface AuthRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: number): Promise<UserRecord | null>;
  findPublicById(id: number): Promise<PublicUserRecord | null>;
  createCustomer(input: CreateCustomerInput): Promise<PublicUserRecord>;
  updateProfile(
    id: number,
    input: { name: string; phone: string | null; avatarUrl?: string | null }
  ): Promise<PublicUserRecord | null>;
  updateAvatarUrl(id: number, avatarUrl: string | null): Promise<PublicUserRecord | null>;
  updatePasswordHash(id: number, passwordHash: string): Promise<boolean>;
}

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: number;
}

interface PublicUserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: number;
}

function normalizeRole(role: string): UserRole {
  return role === 'admin' ? 'admin' : 'customer';
}

export class MariaDbAuthRepository implements AuthRepository {
  constructor(private readonly dbPool: Pool) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    // [K2 Security] ใช้ Parameterized Query (?) 100% เพื่อป้องกัน SQL Injection
    const [rows] = await this.dbPool.query<UserRow[]>(
      `SELECT id, name, email, password_hash, role, phone, avatar_url, is_active
       FROM users
       WHERE email = ?
       LIMIT 1`,
      [email]
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      password_hash: row.password_hash,
      role: normalizeRole(row.role),
      phone: row.phone,
      avatar_url: row.avatar_url ?? null,
      is_active: Number(row.is_active),
    };
  }

  async findById(id: number): Promise<UserRecord | null> {
    const [rows] = await this.dbPool.query<UserRow[]>(
      `SELECT id, name, email, password_hash, role, phone, avatar_url, is_active
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      password_hash: row.password_hash,
      role: normalizeRole(row.role),
      phone: row.phone,
      avatar_url: row.avatar_url ?? null,
      is_active: Number(row.is_active),
    };
  }

  async findPublicById(id: number): Promise<PublicUserRecord | null> {
    // [K2 Security] ไม่ SELECT คอลัมน์ password_hash เมื่อดึงข้อมูลโปรไฟล์ผู้ใช้
    const [rows] = await this.dbPool.query<PublicUserRow[]>(
      `SELECT id, name, email, role, phone, avatar_url, is_active
       FROM users
       WHERE id = ?
       LIMIT 1`,
      [id]
    );

    const row = rows[0];
    if (!row) {
      return null;
    }

    return {
      id: Number(row.id),
      name: row.name,
      email: row.email,
      role: normalizeRole(row.role),
      phone: row.phone,
      avatar_url: row.avatar_url ?? null,
      is_active: Number(row.is_active),
    };
  }

  async createCustomer(input: CreateCustomerInput): Promise<PublicUserRecord> {
    // [K2 Security] บังคับ role = 'customer' ตายตัวในคำสั่ง INSERT เพื่อป้องกัน Mass Assignment
    const [result] = await this.dbPool.execute<ResultSetHeader>(
      `INSERT INTO users (name, email, password_hash, role, phone, is_active)
       VALUES (?, ?, ?, 'customer', ?, 1)`,
      [input.name, input.email, input.passwordHash, input.phone]
    );

    return {
      id: Number(result.insertId),
      name: input.name,
      email: input.email,
      role: 'customer',
      phone: input.phone,
      avatar_url: null,
      is_active: 1,
    };
  }

  async updateProfile(
    id: number,
    input: { name: string; phone: string | null; avatarUrl?: string | null }
  ): Promise<PublicUserRecord | null> {
    // [K2 Security] อนุญาตให้อัปเดตเฉพาะ name, phone (และ avatar_url ที่ผ่านการตรวจแล้ว) โดยอ้างอิง id จาก JWT เท่านั้น
    const updateAvatar = input.avatarUrl !== undefined;
    const sql = updateAvatar
      ? `UPDATE users SET name = ?, phone = ?, avatar_url = ? WHERE id = ? AND is_active = 1`
      : `UPDATE users SET name = ?, phone = ? WHERE id = ? AND is_active = 1`;
    const params = updateAvatar
      ? [input.name, input.phone, input.avatarUrl ?? null, id]
      : [input.name, input.phone, id];

    const [result] = await this.dbPool.execute<ResultSetHeader>(sql, params);
    if (result.affectedRows === 0) {
      return null;
    }
    return this.findPublicById(id);
  }

  async updateAvatarUrl(id: number, avatarUrl: string | null): Promise<PublicUserRecord | null> {
    const [result] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE users
       SET avatar_url = ?
       WHERE id = ? AND is_active = 1`,
      [avatarUrl, id]
    );
    if (result.affectedRows === 0) {
      return null;
    }
    return this.findPublicById(id);
  }

  async updatePasswordHash(id: number, passwordHash: string): Promise<boolean> {
    const [result] = await this.dbPool.execute<ResultSetHeader>(
      `UPDATE users
       SET password_hash = ?
       WHERE id = ? AND is_active = 1`,
      [passwordHash, id]
    );
    return result.affectedRows > 0;
  }
}
