import crypto from 'node:crypto';
import { AppError } from '../../middlewares/errorHandler';
import { CheckoutRepository } from './repository';

export interface CheckoutOrderDto {
  id: number;
  orderNumber: string;
  status: string;
  pickupType: 'pickup' | 'delivery';
  subtotalSatang: number;
  discountSatang: number;
  totalSatang: number;
  note: string | null;
  createdAt: string;
}

export interface CheckoutResponseDto {
  order: CheckoutOrderDto;
}

function parseToppingCsv(csv: string): number[] {
  if (!csv) return [];
  return csv
    .split(',')
    .map((v) => Number.parseInt(v.trim(), 10))
    .filter((n) => Number.isInteger(n) && n > 0);
}

function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const rand = crypto.randomInt(1000, 9999);
  return `TC-${y}${m}${d}-${rand}`;
}

export class CheckoutService {
  constructor(private readonly repository: CheckoutRepository) {}

  async checkout(
    userId: number,
    idempotencyKeyRaw: unknown,
    input: { pickupType?: unknown; note?: unknown }
  ): Promise<CheckoutResponseDto> {
    if (typeof idempotencyKeyRaw !== 'string' || !idempotencyKeyRaw.trim()) {
      throw new AppError(400, 'MISSING_IDEMPOTENCY_KEY', 'กรุณาระบุ Idempotency-Key');
    }
    const idempotencyKey = idempotencyKeyRaw.trim();
    if (idempotencyKey.length > 128) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Idempotency-Key ยาวเกิน 128 ตัวอักษร');
    }

    const pickupType = input.pickupType === 'delivery' ? 'delivery' : 'pickup';
    const note =
      typeof input.note === 'string' && input.note.trim().length > 0
        ? input.note.trim().slice(0, 500)
        : null;

    const requestHash = crypto
      .createHash('sha256')
      .update(JSON.stringify({ userId, pickupType, note }))
      .digest('hex');

    return this.repository.runInTransaction(async (tx) => {
      // [K2 Security] ตรวจสอบ Idempotency-Key เพื่อป้องกันการกดสั่งซื้อซ้ำแล้วเกิดออเดอร์ซ้ำ
      const existingKey = await tx.findIdempotencyKey(userId, idempotencyKey);
      if (existingKey) {
        if (existingKey.status === 'completed' && existingKey.response_body) {
          return JSON.parse(existingKey.response_body) as CheckoutResponseDto;
        }
        throw new AppError(409, 'DUPLICATE_CHECKOUT', 'คำสั่งซื้อนี้กำลังดำเนินการอยู่');
      }

      const keyRecordId = await tx.insertIdempotencyKey(userId, idempotencyKey, requestHash);
      const cartItems = await tx.findCartItemsForCheckout(userId);
      if (cartItems.length === 0) {
        throw new AppError(400, 'EMPTY_CART', 'ไม่มีสินค้าในตะกร้า');
      }

      let subtotalSatang = 0;
      const preparedItems: Array<{
        productId: number;
        productNameSnapshot: string;
        unitBasePriceSatang: number;
        optionsExtraSatang: number;
        unitTotalSatang: number;
        quantity: number;
        lineTotalSatang: number;
        selectedOptionsSnapshot: string;
      }> = [];

      for (const item of cartItems) {
        const product = await tx.lockProductForUpdate(item.product_id);
        if (!product || product.is_available !== 1) {
          throw new AppError(400, 'PRODUCT_UNAVAILABLE', 'มีสินค้าที่ปิดการขายอยู่ในตะกร้า');
        }
        if (product.stock_qty < item.quantity) {
          throw new AppError(
            400,
            'INSUFFICIENT_STOCK',
            `สินค้า "${product.name}" คงเหลือไม่เพียงพอ (เหลือ ${product.stock_qty} แก้ว)`
          );
        }

        const toppingIds = parseToppingCsv(item.topping_option_ids_csv);
        const optionIds = [
          ...(item.temperature_option_id ? [item.temperature_option_id] : []),
          ...(item.sweetness_option_id ? [item.sweetness_option_id] : []),
          ...toppingIds,
        ];
        const options = await tx.findOptionsForProduct(item.product_id, optionIds);

        // [K2 Security] คำนวณราคาทั้งหมดจากฐานข้อมูลฝั่ง Server เท่านั้น ห้ามเชื่อ totalPrice จาก Client
        const optionsExtraSatang = options.reduce((sum, o) => sum + o.extra_price_satang, 0);
        const unitTotalSatang = product.base_price_satang + optionsExtraSatang;
        const lineTotalSatang = unitTotalSatang * item.quantity;
        subtotalSatang += lineTotalSatang;

        const decremented = await tx.decrementProductStock(product.id, item.quantity);
        if (!decremented) {
          throw new AppError(400, 'INSUFFICIENT_STOCK', `ตัดสต็อกสินค้า "${product.name}" ไม่สำเร็จ`);
        }

        preparedItems.push({
          productId: product.id,
          productNameSnapshot: product.name,
          unitBasePriceSatang: product.base_price_satang,
          optionsExtraSatang,
          unitTotalSatang,
          quantity: item.quantity,
          lineTotalSatang,
          selectedOptionsSnapshot: options.map((o) => o.option_name).join(', ') || 'ปกติ',
        });
      }

      const discountSatang = 0;
      const totalSatang = subtotalSatang - discountSatang;
      const orderNumber = generateOrderNumber();

      const orderId = await tx.insertOrder({
        orderNumber,
        userId,
        pickupType,
        subtotalSatang,
        discountSatang,
        totalSatang,
        note,
      });

      for (const line of preparedItems) {
        await tx.insertOrderItem({ orderId, ...line });
      }

      await tx.clearCart(userId);

      const response: CheckoutResponseDto = {
        order: {
          id: orderId,
          orderNumber,
          status: 'pending',
          pickupType,
          subtotalSatang,
          discountSatang,
          totalSatang,
          note,
          createdAt: new Date().toISOString(),
        },
      };

      await tx.completeIdempotencyKey(keyRecordId, orderId, JSON.stringify(response));
      return response;
    });
  }
}
