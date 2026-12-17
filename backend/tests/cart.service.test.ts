import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../src/middlewares/errorHandler';
import {
  CartItemRowRecord,
  CartOptionInfo,
  CartProductInfo,
  CartRepository,
} from '../src/modules/cart/repository';
import { CartService } from '../src/modules/cart/service';

class InMemoryCartRepository implements CartRepository {
  private items: CartItemRowRecord[] = [
    {
      id: 10,
      user_id: 1,
      product_id: 1,
      quantity: 1,
      temperature_option_id: null,
      sweetness_option_id: null,
      topping_option_ids_csv: '',
      option_signature: 't:0|s:0|p:',
      product_name: 'Uji Matcha Latte',
      base_price_satang: 8500,
      stock_qty: 3,
      is_available: 1,
    },
  ];

  async findCartItemsByUserId(userId: number): Promise<CartItemRowRecord[]> {
    return this.items.filter((i) => i.user_id === userId);
  }

  async findCartItemByIdAndUser(id: number, userId: number): Promise<CartItemRowRecord | null> {
    return this.items.find((i) => i.id === id && i.user_id === userId) ?? null;
  }

  async findProductForCart(productId: number): Promise<CartProductInfo | null> {
    if (productId !== 1) return null;
    return { id: 1, name: 'Uji Matcha Latte', base_price_satang: 8500, stock_qty: 3, is_available: 1 };
  }

  async findOptionsByIdsForProduct(productId: number, optionIds: number[]): Promise<CartOptionInfo[]> {
    if (productId !== 1) return [];
    const catalog: CartOptionInfo[] = [
      { id: 101, product_id: 1, option_group: 'temperature', option_name: 'เย็น', extra_price_satang: 500, is_available: 1 },
      { id: 102, product_id: 1, option_group: 'temperature', option_name: 'ร้อน', extra_price_satang: 0, is_available: 1 },
      { id: 201, product_id: 1, option_group: 'sweetness', option_name: 'หวาน 50%', extra_price_satang: 0, is_available: 1 },
      { id: 202, product_id: 1, option_group: 'sweetness', option_name: 'หวาน 100%', extra_price_satang: 0, is_available: 1 },
      { id: 301, product_id: 1, option_group: 'topping', option_name: 'ไข่มุก', extra_price_satang: 1500, is_available: 1 },
    ];
    return catalog.filter((o) => optionIds.includes(o.id));
  }

  async findExistingBySignature(
    userId: number,
    productId: number,
    signature: string
  ): Promise<CartItemRowRecord | null> {
    return (
      this.items.find(
        (i) => i.user_id === userId && i.product_id === productId && i.option_signature === signature
      ) ?? null
    );
  }

  async insertCartItem(): Promise<number> {
    return 11;
  }

  async updateCartItemQuantity(id: number, userId: number, quantity: number): Promise<boolean> {
    const item = this.items.find((i) => i.id === id && i.user_id === userId);
    if (!item) return false;
    item.quantity = quantity;
    return true;
  }

  async updateCartItem(input: {
    id: number;
    userId: number;
    quantity: number;
    temperatureOptionId: number | null;
    sweetnessOptionId: number | null;
    toppingOptionIdsCsv: string;
    optionSignature: string;
  }): Promise<boolean> {
    const item = this.items.find((i) => i.id === input.id && i.user_id === input.userId);
    if (!item) return false;
    item.quantity = input.quantity;
    item.temperature_option_id = input.temperatureOptionId;
    item.sweetness_option_id = input.sweetnessOptionId;
    item.topping_option_ids_csv = input.toppingOptionIdsCsv;
    item.option_signature = input.optionSignature;
    return true;
  }

  async mergeCartItemIntoExisting(input: {
    sourceItemId: number;
    targetItemId: number;
    userId: number;
    mergedQuantity: number;
  }): Promise<boolean> {
    const target = this.items.find((i) => i.id === input.targetItemId && i.user_id === input.userId);
    const sourceIdx = this.items.findIndex(
      (i) => i.id === input.sourceItemId && i.user_id === input.userId
    );
    if (!target || sourceIdx === -1) return false;
    target.quantity = input.mergedQuantity;
    this.items.splice(sourceIdx, 1);
    return true;
  }

  async deleteCartItem(id: number, userId: number): Promise<boolean> {
    const idx = this.items.findIndex((i) => i.id === id && i.user_id === userId);
    if (idx === -1) return false;
    this.items.splice(idx, 1);
    return true;
  }

  async clearUserCart(): Promise<void> {}
}

test('cart prevents IDOR when user B tries to update or delete user A cart item', async () => {
  const repo = new InMemoryCartRepository();
  const service = new CartService(repo);

  await assert.rejects(
    () => service.updateQuantity(2, 10, 2),
    (err: unknown) => err instanceof AppError && err.statusCode === 404 && err.code === 'CART_ITEM_NOT_FOUND'
  );

  await assert.rejects(
    () => service.removeItem(2, 10),
    (err: unknown) => err instanceof AppError && err.statusCode === 404 && err.code === 'CART_ITEM_NOT_FOUND'
  );
});

test('cart rejects negative, zero, >99, or over-stock quantities', async () => {
  const repo = new InMemoryCartRepository();
  const service = new CartService(repo);

  await assert.rejects(
    () => service.updateQuantity(1, 10, -1),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );

  await assert.rejects(
    () => service.updateQuantity(1, 10, 100),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );

  await assert.rejects(
    () => service.updateQuantity(1, 10, 5),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'INSUFFICIENT_STOCK'
  );
});

test('cart updateItem recalculates BIGINT satang price from DB options and blocks IDOR / invalid options', async () => {
  const repo = new InMemoryCartRepository();
  const service = new CartService(repo);

  // IDOR: user 2 cannot update user 1 item
  await assert.rejects(
    () =>
      service.updateItem(2, 10, {
        quantity: 2,
        temperatureOptionId: 101,
        sweetnessOptionId: 201,
        toppingOptionIds: [301],
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 404 && err.code === 'CART_ITEM_NOT_FOUND'
  );

  // Invalid option group (topping ID sent as temperatureOptionId)
  await assert.rejects(
    () =>
      service.updateItem(1, 10, {
        quantity: 1,
        temperatureOptionId: 301,
        sweetnessOptionId: 201,
        toppingOptionIds: [],
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'INVALID_OPTIONS'
  );

  // Valid update: base 8500 + iced 500 + pearl 1500 = 10500 * 2 = 21000 satang
  const updated = await service.updateItem(1, 10, {
    quantity: 2,
    temperatureOptionId: 101,
    sweetnessOptionId: 201,
    toppingOptionIds: [301],
  });
  assert.equal(updated.items.length, 1);
  assert.equal(updated.items[0].unitTotalSatang, 10500);
  assert.equal(updated.items[0].lineTotalSatang, 21000);
  assert.equal(updated.summary.totalItems, 2);
  assert.equal(updated.summary.subtotalSatang, 21000);
});
