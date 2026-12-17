import { AppError } from '../../middlewares/errorHandler';
import { CartOptionInfo, CartRepository } from './repository';

export interface CartItemDto {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  stockQty: number;
  unitBasePriceSatang: number;
  optionsExtraSatang: number;
  unitTotalSatang: number;
  lineTotalSatang: number;
  selectedOptions: {
    temperature: { id: number; name: string; extraPriceSatang: number } | null;
    sweetness: { id: number; name: string; extraPriceSatang: number } | null;
    toppings: Array<{ id: number; name: string; extraPriceSatang: number }>;
  };
}

export interface CartViewDto {
  items: CartItemDto[];
  summary: {
    totalItems: number;
    subtotalSatang: number;
  };
}

const MIN_QTY = 1;
const MAX_QTY = 99;

function parseToppingCsv(csv: string): number[] {
  if (!csv) return [];
  return csv
    .split(',')
    .map((v) => Number.parseInt(v.trim(), 10))
    .filter((n) => Number.isInteger(n) && n > 0);
}

function buildOptionSignature(
  tempId: number | null,
  sweetId: number | null,
  toppingIds: number[]
): string {
  const sortedToppings = [...toppingIds].sort((a, b) => a - b);
  return `t:${tempId ?? 0}|s:${sweetId ?? 0}|p:${sortedToppings.join(',')}`;
}

export class CartService {
  constructor(private readonly repository: CartRepository) {}

  async getCart(userId: number): Promise<CartViewDto> {
    const rows = await this.repository.findCartItemsByUserId(userId);
    const items: CartItemDto[] = [];

    for (const row of rows) {
      const toppingIds = parseToppingCsv(row.topping_option_ids_csv);
      const optionIds = [
        ...(row.temperature_option_id ? [row.temperature_option_id] : []),
        ...(row.sweetness_option_id ? [row.sweetness_option_id] : []),
        ...toppingIds,
      ];

      const options = await this.repository.findOptionsByIdsForProduct(row.product_id, optionIds);
      const optionMap = new Map<number, CartOptionInfo>(options.map((o) => [o.id, o]));

      const tempOpt = row.temperature_option_id ? optionMap.get(row.temperature_option_id) : undefined;
      const sweetOpt = row.sweetness_option_id ? optionMap.get(row.sweetness_option_id) : undefined;
      const toppingOpts = toppingIds
        .map((id) => optionMap.get(id))
        .filter((o): o is CartOptionInfo => Boolean(o));

      const optionsExtraSatang =
        (tempOpt?.extra_price_satang ?? 0) +
        (sweetOpt?.extra_price_satang ?? 0) +
        toppingOpts.reduce((sum, o) => sum + o.extra_price_satang, 0);

      const unitTotalSatang = row.base_price_satang + optionsExtraSatang;
      const lineTotalSatang = unitTotalSatang * row.quantity;

      items.push({
        id: row.id,
        productId: row.product_id,
        productName: row.product_name,
        quantity: row.quantity,
        stockQty: row.stock_qty,
        unitBasePriceSatang: row.base_price_satang,
        optionsExtraSatang,
        unitTotalSatang,
        lineTotalSatang,
        selectedOptions: {
          temperature: tempOpt
            ? { id: tempOpt.id, name: tempOpt.option_name, extraPriceSatang: tempOpt.extra_price_satang }
            : null,
          sweetness: sweetOpt
            ? { id: sweetOpt.id, name: sweetOpt.option_name, extraPriceSatang: sweetOpt.extra_price_satang }
            : null,
          toppings: toppingOpts.map((t) => ({
            id: t.id,
            name: t.option_name,
            extraPriceSatang: t.extra_price_satang,
          })),
        },
      });
    }

    const totalItems = items.reduce((sum, item) => sum + item.quantity, 0);
    const subtotalSatang = items.reduce((sum, item) => sum + item.lineTotalSatang, 0);

    return { items, summary: { totalItems, subtotalSatang } };
  }

  async addItem(
    userId: number,
    input: {
      productId?: unknown;
      quantity?: unknown;
      temperatureOptionId?: unknown;
      sweetnessOptionId?: unknown;
      toppingOptionIds?: unknown;
    }
  ): Promise<CartViewDto> {
    const productId = Number(input.productId);
    const quantity = input.quantity === undefined ? 1 : Number(input.quantity);

    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสสินค้าไม่ถูกต้อง');
    }
    if (!Number.isInteger(quantity) || quantity < MIN_QTY || quantity > MAX_QTY) {
      throw new AppError(400, 'VALIDATION_ERROR', 'จำนวนสินค้าต้องอยู่ระหว่าง 1 ถึง 99');
    }

    const product = await this.repository.findProductForCart(productId);
    if (!product || product.is_available !== 1) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบสินค้าหรือสินค้าปิดการขาย');
    }
    if (product.stock_qty < quantity) {
      throw new AppError(400, 'INSUFFICIENT_STOCK', `สินค้าคงเหลือไม่เพียงพอ (เหลือ ${product.stock_qty} แก้ว)`);
    }

    const tempId = input.temperatureOptionId ? Number(input.temperatureOptionId) : null;
    const sweetId = input.sweetnessOptionId ? Number(input.sweetnessOptionId) : null;
    const toppingIds = Array.isArray(input.toppingOptionIds)
      ? Array.from(new Set(input.toppingOptionIds.map(Number).filter((n) => Number.isInteger(n) && n > 0)))
      : [];

    const allOptionIds = [
      ...(tempId ? [tempId] : []),
      ...(sweetId ? [sweetId] : []),
      ...toppingIds,
    ];
    const validOptions = await this.repository.findOptionsByIdsForProduct(productId, allOptionIds);
    if (validOptions.length !== allOptionIds.length) {
      throw new AppError(400, 'INVALID_OPTIONS', 'ตัวเลือกเครื่องดื่มไม่ถูกต้องสำหรับเมนูนี้');
    }

    const signature = buildOptionSignature(tempId, sweetId, toppingIds);
    const existing = await this.repository.findExistingBySignature(userId, productId, signature);

    if (existing) {
      const nextQty = existing.quantity + quantity;
      if (nextQty > MAX_QTY || nextQty > product.stock_qty) {
        throw new AppError(
          400,
          'INSUFFICIENT_STOCK',
          `จำนวนรวมในตะกร้าเกินสต็อกคงเหลือ (${product.stock_qty} แก้ว)`
        );
      }
      await this.repository.updateCartItemQuantity(existing.id, userId, nextQty);
    } else {
      await this.repository.insertCartItem({
        userId,
        productId,
        quantity,
        temperatureOptionId: tempId,
        sweetnessOptionId: sweetId,
        toppingOptionIdsCsv: toppingIds.sort((a, b) => a - b).join(','),
        optionSignature: signature,
      });
    }

    return this.getCart(userId);
  }

  async updateQuantity(userId: number, rawItemId: unknown, rawQuantity: unknown): Promise<CartViewDto> {
    const itemId = Number(rawItemId);
    const quantity = Number(rawQuantity);

    if (!Number.isInteger(itemId) || itemId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสรายการในตะกร้าไม่ถูกต้อง');
    }
    if (!Number.isInteger(quantity) || quantity < MIN_QTY || quantity > MAX_QTY) {
      throw new AppError(400, 'VALIDATION_ERROR', 'จำนวนสินค้าต้องอยู่ระหว่าง 1 ถึง 99');
    }

    // [K2 Security] ตรวจสอบความเป็นเจ้าของตะกร้าด้วย userId จาก JWT เสมอ กัน IDOR
    const existing = await this.repository.findCartItemByIdAndUser(itemId, userId);
    if (!existing) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'ไม่พบรายการสินค้าในตะกร้าของคุณ');
    }

    if (quantity > existing.stock_qty) {
      throw new AppError(
        400,
        'INSUFFICIENT_STOCK',
        `สินค้าคงเหลือไม่เพียงพอ (เหลือ ${existing.stock_qty} แก้ว)`
      );
    }

    await this.repository.updateCartItemQuantity(itemId, userId, quantity);
    return this.getCart(userId);
  }

  async updateItem(
    userId: number,
    rawItemId: unknown,
    input: {
      quantity?: unknown;
      temperatureOptionId?: unknown;
      sweetnessOptionId?: unknown;
      toppingOptionIds?: unknown;
    }
  ): Promise<CartViewDto> {
    const itemId = Number(rawItemId);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสรายการในตะกร้าไม่ถูกต้อง');
    }

    // [K2 Security] ตรวจสอบความเป็นเจ้าของตะกร้าด้วย userId จาก JWT เสมอ กัน IDOR
    const existing = await this.repository.findCartItemByIdAndUser(itemId, userId);
    if (!existing) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'ไม่พบรายการสินค้าในตะกร้าของคุณ');
    }

    const quantity = input.quantity === undefined ? existing.quantity : Number(input.quantity);
    if (!Number.isInteger(quantity) || quantity < MIN_QTY || quantity > MAX_QTY) {
      throw new AppError(400, 'VALIDATION_ERROR', 'จำนวนสินค้าต้องอยู่ระหว่าง 1 ถึง 99');
    }

    const product = await this.repository.findProductForCart(existing.product_id);
    if (!product || product.is_available !== 1) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบสินค้าหรือสินค้าปิดการขาย');
    }
    if (quantity > product.stock_qty) {
      throw new AppError(
        400,
        'INSUFFICIENT_STOCK',
        `สินค้าคงเหลือไม่เพียงพอ (เหลือ ${product.stock_qty} แก้ว)`
      );
    }

    const tempId =
      input.temperatureOptionId === undefined
        ? existing.temperature_option_id
        : input.temperatureOptionId === null
        ? null
        : Number(input.temperatureOptionId);
    const sweetId =
      input.sweetnessOptionId === undefined
        ? existing.sweetness_option_id
        : input.sweetnessOptionId === null
        ? null
        : Number(input.sweetnessOptionId);
    const toppingIds =
      input.toppingOptionIds === undefined
        ? parseToppingCsv(existing.topping_option_ids_csv)
        : Array.isArray(input.toppingOptionIds)
        ? Array.from(
            new Set(input.toppingOptionIds.map(Number).filter((n) => Number.isInteger(n) && n > 0))
          )
        : [];

    if (tempId !== null && (!Number.isInteger(tempId) || tempId <= 0)) {
      throw new AppError(400, 'INVALID_OPTIONS', 'ตัวเลือกรูปแบบเครื่องดื่มไม่ถูกต้อง');
    }
    if (sweetId !== null && (!Number.isInteger(sweetId) || sweetId <= 0)) {
      throw new AppError(400, 'INVALID_OPTIONS', 'ตัวเลือกระดับความหวานไม่ถูกต้อง');
    }

    const allOptionIds = [
      ...(tempId !== null ? [tempId] : []),
      ...(sweetId !== null ? [sweetId] : []),
      ...toppingIds,
    ];
    const validOptions = await this.repository.findOptionsByIdsForProduct(
      existing.product_id,
      allOptionIds
    );
    if (validOptions.length !== allOptionIds.length) {
      throw new AppError(400, 'INVALID_OPTIONS', 'ตัวเลือกเครื่องดื่มไม่ถูกต้องสำหรับเมนูนี้');
    }

    const optionById = new Map(validOptions.map((o) => [o.id, o]));
    if (tempId !== null && optionById.get(tempId)?.option_group !== 'temperature') {
      throw new AppError(400, 'INVALID_OPTIONS', 'ตัวเลือกรูปแบบเครื่องดื่มไม่ถูกต้อง');
    }
    if (sweetId !== null && optionById.get(sweetId)?.option_group !== 'sweetness') {
      throw new AppError(400, 'INVALID_OPTIONS', 'ตัวเลือกระดับความหวานไม่ถูกต้อง');
    }
    for (const tId of toppingIds) {
      if (optionById.get(tId)?.option_group !== 'topping') {
        throw new AppError(400, 'INVALID_OPTIONS', 'ตัวเลือกท็อปปิ้งไม่ถูกต้อง');
      }
    }

    const sortedToppings = [...toppingIds].sort((a, b) => a - b);
    const nextSignature = buildOptionSignature(tempId, sweetId, sortedToppings);
    const duplicate = await this.repository.findExistingBySignature(
      userId,
      existing.product_id,
      nextSignature
    );

    if (duplicate && duplicate.id !== itemId) {
      const mergedQuantity = duplicate.quantity + quantity;
      if (mergedQuantity > MAX_QTY || mergedQuantity > product.stock_qty) {
        throw new AppError(
          400,
          'INSUFFICIENT_STOCK',
          `จำนวนรวมในตะกร้าเกินสต็อกคงเหลือ (${product.stock_qty} แก้ว)`
        );
      }
      await this.repository.mergeCartItemIntoExisting({
        sourceItemId: itemId,
        targetItemId: duplicate.id,
        userId,
        mergedQuantity,
      });
    } else {
      await this.repository.updateCartItem({
        id: itemId,
        userId,
        quantity,
        temperatureOptionId: tempId,
        sweetnessOptionId: sweetId,
        toppingOptionIdsCsv: sortedToppings.join(','),
        optionSignature: nextSignature,
      });
    }

    return this.getCart(userId);
  }

  async removeItem(userId: number, rawItemId: unknown): Promise<CartViewDto> {
    const itemId = Number(rawItemId);
    if (!Number.isInteger(itemId) || itemId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสรายการในตะกร้าไม่ถูกต้อง');
    }

    const deleted = await this.repository.deleteCartItem(itemId, userId);
    if (!deleted) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'ไม่พบรายการสินค้าในตะกร้าของคุณ');
    }

    return this.getCart(userId);
  }

  async clearCart(userId: number): Promise<CartViewDto> {
    await this.repository.clearUserCart(userId);
    return { items: [], summary: { totalItems: 0, subtotalSatang: 0 } };
  }
}
