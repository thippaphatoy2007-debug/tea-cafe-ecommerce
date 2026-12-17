import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AppError } from '../../middlewares/errorHandler';
import { AdminRepository } from './repository';

const ALLOWED_ORDER_STATUSES = new Set([
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled',
]);

const ALLOWED_IMAGE_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const UPLOADS_PRODUCTS_DIR = path.resolve(__dirname, '../../../uploads/products');

async function safeDeleteLocalProductImage(imageUrl: string | null | undefined): Promise<void> {
  if (!imageUrl || !imageUrl.startsWith('/uploads/products/')) {
    return;
  }
  const filename = imageUrl.slice('/uploads/products/'.length);
  if (!filename || filename.includes('/') || filename.includes('\\') || filename.includes('..')) {
    return;
  }
  const resolvedDir = path.resolve(UPLOADS_PRODUCTS_DIR);
  const resolvedTarget = path.resolve(resolvedDir, filename);
  // [K2 Security] ตรวจสอบ resolved path ว่าอยู่ภายในโฟลเดอร์ products เท่านั้น กัน Path Traversal
  if (!resolvedTarget.startsWith(`${resolvedDir}${path.sep}`)) {
    return;
  }
  try {
    await fs.unlink(resolvedTarget);
  } catch {
    // ไม่ต้องล้มเหลวหากไฟล์ไม่มีอยู่จริง
  }
}

function parsePriceToSatang(rawSatang: unknown, rawBaht: unknown): number | undefined {
  if (rawSatang !== undefined) {
    const satang = Number(rawSatang);
    if (!Number.isInteger(satang) || satang < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ราคาต้องเป็นจำนวนเต็มหน่วยสตางค์ที่ไม่ติดลบ');
    }
    return satang;
  }
  if (rawBaht !== undefined) {
    const baht = typeof rawBaht === 'string' ? Number(rawBaht.trim()) : Number(rawBaht);
    if (!Number.isFinite(baht) || baht < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ราคา (บาท) ต้องเป็นตัวเลขที่ไม่ติดลบ');
    }
    return Math.round(baht * 100);
  }
  return undefined;
}

export function validateSafeImageUrl(rawUrl: unknown): string | null {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') {
    return null;
  }
  if (typeof rawUrl !== 'string') {
    throw new AppError(400, 'VALIDATION_ERROR', 'ลิงก์รูปภาพไม่ถูกต้อง');
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }
  if (trimmed.length > 500) {
    throw new AppError(400, 'VALIDATION_ERROR', 'ลิงก์รูปภาพยาวเกิน 500 ตัวอักษร');
  }
  // [K2 Security] อนุญาตเฉพาะ URL แบบ https://, http:// หรือ path /uploads/products/ เท่านั้น (ป้องกัน javascript: / data:)
  const isHttp = /^https?:\/\/[^\s]+$/i.test(trimmed);
  const isLocalUpload = /^\/uploads\/products\/[a-zA-Z0-9._-]+$/.test(trimmed);
  if (!isHttp && !isLocalUpload) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'ลิงก์รูปภาพต้องขึ้นต้นด้วย https:// หรือ http:// เท่านั้น'
    );
  }
  return trimmed;
}

function detectImageExtensionFromBuffer(buffer: Buffer, mimeType: string): string | null {
  const expectedExt = ALLOWED_IMAGE_MIME_TO_EXT[mimeType.toLowerCase()];
  if (!expectedExt || buffer.length < 12) {
    return null;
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

export class AdminService {
  constructor(private readonly repository: AdminRepository) {}

  async listOrders(rawStatus?: unknown) {
    let status: string | undefined;
    if (typeof rawStatus === 'string' && rawStatus.trim()) {
      if (!ALLOWED_ORDER_STATUSES.has(rawStatus.trim())) {
        throw new AppError(400, 'VALIDATION_ERROR', 'สถานะออเดอร์ไม่ถูกต้อง');
      }
      status = rawStatus.trim();
    }

    const rows = await this.repository.findAllOrders(status);
    return rows.map((r) => ({
      id: r.id,
      orderNumber: r.order_number,
      userId: r.user_id,
      customerName: r.customer_name,
      status: r.status,
      totalSatang: r.total_satang,
      createdAt: new Date(r.created_at).toISOString(),
    }));
  }

  async updateOrderStatus(rawOrderId: unknown, rawStatus: unknown): Promise<void> {
    const orderId = Number(rawOrderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสออเดอร์ไม่ถูกต้อง');
    }
    if (typeof rawStatus !== 'string' || !ALLOWED_ORDER_STATUSES.has(rawStatus.trim())) {
      throw new AppError(400, 'VALIDATION_ERROR', 'สถานะออเดอร์ที่ระบุไม่ได้รับอนุญาต');
    }

    const updated = await this.repository.updateOrderStatus(orderId, rawStatus.trim());
    if (!updated) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'ไม่พบออเดอร์ที่ต้องการอัปเดต');
    }
  }

  async listProducts() {
    const rows = await this.repository.findAllProducts();
    return rows.map((r) => ({
      id: r.id,
      categoryId: r.category_id,
      name: r.name,
      slug: r.slug,
      description: r.description,
      teaProfile: r.tea_profile,
      imageUrl: r.image_url,
      basePriceSatang: r.base_price_satang,
      stockQty: r.stock_qty,
      isAvailable: r.is_available === 1,
    }));
  }

  async createProduct(input: {
    categoryId?: unknown;
    name?: unknown;
    slug?: unknown;
    description?: unknown;
    teaProfile?: unknown;
    imageUrl?: unknown;
    basePriceSatang?: unknown;
    stockQty?: unknown;
    isAvailable?: unknown;
  }): Promise<{ id: number }> {
    const categoryId = Number(input.categoryId);
    const name = typeof input.name === 'string' ? input.name.trim() : '';
    const slug =
      typeof input.slug === 'string' && input.slug.trim()
        ? input.slug.trim().toLowerCase().slice(0, 191)
        : `tea-${Date.now()}`;
    const description =
      typeof input.description === 'string' && input.description.trim()
        ? input.description.trim()
        : name;
    const teaProfile =
      typeof input.teaProfile === 'string' ? input.teaProfile.trim() : '';
    const imageUrl = validateSafeImageUrl(input.imageUrl);
    const basePriceSatang = Number(input.basePriceSatang);
    const stockQty = Number(input.stockQty);

    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสหมวดหมู่ไม่ถูกต้อง');
    }
    if (name.length < 2 || name.length > 160) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ชื่อเมนูต้องยาว 2 ถึง 160 ตัวอักษร');
    }
    // [K2 Security] บังคับราคาเป็นจำนวนเต็มหน่วยสตางค์และต้องไม่ติดลบ
    if (!Number.isInteger(basePriceSatang) || basePriceSatang < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ราคาต้องเป็นจำนวนเต็มหน่วยสตางค์ที่ไม่ติดลบ');
    }
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'จำนวนสต็อกต้องเป็นจำนวนเต็มที่ไม่ติดลบ');
    }

    const id = await this.repository.createProduct({
      categoryId,
      name,
      slug,
      description,
      teaProfile,
      imageUrl,
      basePriceSatang,
      stockQty,
      isAvailable: input.isAvailable !== false,
    });
    return { id };
  }

  async updateProduct(
    rawProductId: unknown,
    input: {
      categoryId?: unknown;
      category_id?: unknown;
      name?: unknown;
      description?: unknown;
      teaProfile?: unknown;
      tea_profile?: unknown;
      imageUrl?: unknown;
      basePriceSatang?: unknown;
      price_satang?: unknown;
      priceBaht?: unknown;
      price_baht?: unknown;
      stockQty?: unknown;
      stock?: unknown;
      isAvailable?: unknown;
      is_active?: unknown;
    }
  ): Promise<void> {
    const productId = Number(rawProductId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสสินค้าไม่ถูกต้อง');
    }

    const fields: {
      categoryId?: number;
      name?: string;
      description?: string;
      teaProfile?: string;
      imageUrl?: string | null;
      basePriceSatang?: number;
      stockQty?: number;
      isAvailable?: boolean;
    } = {};

    const rawCategoryId = input.categoryId !== undefined ? input.categoryId : input.category_id;
    if (rawCategoryId !== undefined) {
      const categoryId = Number(rawCategoryId);
      if (!Number.isInteger(categoryId) || categoryId <= 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'รหัสหมวดหมู่ไม่ถูกต้อง');
      }
      const catOk = await this.repository.categoryExists(categoryId);
      if (!catOk) {
        throw new AppError(400, 'VALIDATION_ERROR', 'ไม่พบหมวดหมู่สินค้าที่เลือก');
      }
      fields.categoryId = categoryId;
    }

    if (input.name !== undefined) {
      if (
        typeof input.name !== 'string' ||
        input.name.trim().length < 2 ||
        input.name.trim().length > 160
      ) {
        throw new AppError(400, 'VALIDATION_ERROR', 'ชื่อเมนูต้องยาว 2 ถึง 160 ตัวอักษร');
      }
      fields.name = input.name.trim();
    }
    if (input.description !== undefined) {
      if (typeof input.description !== 'string') {
        throw new AppError(400, 'VALIDATION_ERROR', 'คำอธิบายเมนูไม่ถูกต้อง');
      }
      fields.description = input.description.trim();
    }
    const rawTeaProfile = input.teaProfile !== undefined ? input.teaProfile : input.tea_profile;
    if (rawTeaProfile !== undefined) {
      if (typeof rawTeaProfile !== 'string' || rawTeaProfile.trim().length > 255) {
        throw new AppError(400, 'VALIDATION_ERROR', 'ข้อมูลรสชาติชายาวเกิน 255 ตัวอักษร');
      }
      fields.teaProfile = rawTeaProfile.trim();
    }
    if (input.imageUrl !== undefined) {
      fields.imageUrl = validateSafeImageUrl(input.imageUrl);
    }

    const parsedSatang = parsePriceToSatang(
      input.basePriceSatang !== undefined ? input.basePriceSatang : input.price_satang,
      input.priceBaht !== undefined ? input.priceBaht : input.price_baht
    );
    if (parsedSatang !== undefined) {
      fields.basePriceSatang = parsedSatang;
    }

    const rawStock = input.stockQty !== undefined ? input.stockQty : input.stock;
    if (rawStock !== undefined) {
      const qty = Number(rawStock);
      if (!Number.isInteger(qty) || qty < 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'จำนวนสต็อกต้องเป็นจำนวนเต็มที่ไม่ติดลบ');
      }
      fields.stockQty = qty;
    }

    const rawAvailable = input.isAvailable !== undefined ? input.isAvailable : input.is_active;
    if (rawAvailable !== undefined) {
      if (typeof rawAvailable === 'boolean') {
        fields.isAvailable = rawAvailable;
      } else if (rawAvailable === 1 || rawAvailable === 0 || rawAvailable === '1' || rawAvailable === '0') {
        fields.isAvailable = Number(rawAvailable) === 1;
      } else {
        throw new AppError(400, 'VALIDATION_ERROR', 'สถานะการขายไม่ถูกต้อง');
      }
    }

    if (Object.keys(fields).length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'ไม่พบข้อมูลที่ต้องการแก้ไข');
    }

    const updated = await this.repository.updateProduct(productId, fields);
    if (!updated) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบเมนูที่ต้องการแก้ไข');
    }
  }

  async adjustProductStock(
    rawProductId: unknown,
    input: { delta?: unknown; stock?: unknown; stockQty?: unknown }
  ): Promise<{ stockQty: number }> {
    const productId = Number(rawProductId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสสินค้าไม่ถูกต้อง');
    }

    if (input.delta !== undefined) {
      const delta = Number(input.delta);
      if (!Number.isInteger(delta) || delta === 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'จำนวนปรับสต็อกต้องเป็นจำนวนเต็มที่ไม่ใช่ 0');
      }
      const status = await this.repository.adjustProductStockByDelta(productId, delta);
      if (status === 'not_found') {
        throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบเมนูที่ต้องการปรับสต็อก');
      }
      if (status === 'negative') {
        throw new AppError(400, 'VALIDATION_ERROR', 'สต็อกคงเหลือไม่สามารถน้อยกว่า 0 ได้');
      }
      const updated = await this.repository.findProductById(productId);
      return { stockQty: updated?.stock_qty ?? 0 };
    }

    const rawStock = input.stockQty !== undefined ? input.stockQty : input.stock;
    const stockQty = Number(rawStock);
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'จำนวนสต็อกต้องเป็นจำนวนเต็มที่ไม่ติดลบ');
    }
    const ok = await this.repository.updateProduct(productId, { stockQty });
    if (!ok) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบเมนูที่ต้องการปรับสต็อก');
    }
    return { stockQty };
  }

  async uploadProductImage(
    rawProductId: unknown,
    file: { buffer: Buffer; mimetype: string } | undefined
  ): Promise<{ imageUrl: string }> {
    const productId = Number(rawProductId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสสินค้าไม่ถูกต้อง');
    }
    if (!file || !file.buffer || file.buffer.length === 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'กรุณาเลือกรูปภาพที่ต้องการอัปโหลด');
    }

    const ext = detectImageExtensionFromBuffer(file.buffer, file.mimetype);
    if (!ext) {
      throw new AppError(
        400,
        'INVALID_FILE_TYPE',
        'รองรับเฉพาะไฟล์รูปภาพ JPG, PNG หรือ WebP เท่านั้น'
      );
    }

    const exists = await this.repository.productExists(productId);
    if (!exists) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบเมนูที่ต้องการอัปโหลดรูปภาพ');
    }

    // [K2 Security] สุ่มชื่อไฟล์ด้วย UUID เพื่อป้องกัน Path Traversal และไม่ใช้ชื่อไฟล์จากเครื่องผู้ใช้
    const filename = `${crypto.randomUUID()}.${ext}`;
    await fs.mkdir(UPLOADS_PRODUCTS_DIR, { recursive: true });
    await fs.writeFile(path.join(UPLOADS_PRODUCTS_DIR, filename), file.buffer);

    const imageUrl = `/uploads/products/${filename}`;
    await this.repository.updateProduct(productId, { imageUrl });
    return { imageUrl };
  }

  async deleteProduct(
    rawProductId: unknown
  ): Promise<{ deleted: boolean; softDisabled: boolean; message: string }> {
    const productId = Number(rawProductId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสสินค้าไม่ถูกต้อง');
    }

    const product = await this.repository.findProductById(productId);
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบเมนูที่ต้องการลบ');
    }

    const hasOrders = await this.repository.hasOrderItemsForProduct(productId);
    if (hasOrders) {
      await this.repository.softDisableProduct(productId);
      return {
        deleted: false,
        softDisabled: true,
        message: 'สินค้านี้อยู่ในประวัติคำสั่งซื้อแล้ว จึงไม่สามารถลบถาวรได้ ระบบได้เปลี่ยนเป็นปิดการขายให้แทน',
      };
    }

    const removed = await this.repository.deleteProductCompletely(productId);
    if (!removed) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบเมนูที่ต้องการลบ');
    }

    await safeDeleteLocalProductImage(product.image_url);
    return {
      deleted: true,
      softDisabled: false,
      message: 'ลบสินค้าเรียบร้อยแล้ว',
    };
  }
}
