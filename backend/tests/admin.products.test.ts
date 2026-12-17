import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../src/middlewares/errorHandler';
import {
  AdminOrderRecord,
  AdminProductRecord,
  AdminRepository,
} from '../src/modules/admin/repository';
import { AdminService } from '../src/modules/admin/service';

class InMemoryAdminRepository implements AdminRepository {
  public products: AdminProductRecord[] = [
    {
      id: 1,
      category_id: 1,
      name: 'Ordered Matcha',
      slug: 'ordered-matcha',
      description: 'Rich matcha',
      tea_profile: 'Earthy',
      image_url: null,
      base_price_satang: 7500,
      stock_qty: 10,
      is_available: 1,
    },
    {
      id: 2,
      category_id: 1,
      name: 'Test Tea',
      slug: 'test-tea',
      description: 'Draft tea',
      tea_profile: 'Light',
      image_url: null,
      base_price_satang: 5500,
      stock_qty: 3,
      is_available: 1,
    },
  ];
  public orderedProductIds = new Set<number>([1]);

  async findAllOrders(): Promise<AdminOrderRecord[]> {
    return [];
  }
  async updateOrderStatus(): Promise<boolean> {
    return true;
  }
  async findAllProducts(): Promise<AdminProductRecord[]> {
    return this.products;
  }
  async findProductById(productId: number): Promise<AdminProductRecord | null> {
    return this.products.find((p) => p.id === productId) ?? null;
  }
  async productExists(productId: number): Promise<boolean> {
    return this.products.some((p) => p.id === productId);
  }
  async categoryExists(categoryId: number): Promise<boolean> {
    return categoryId === 1 || categoryId === 2;
  }
  async hasOrderItemsForProduct(productId: number): Promise<boolean> {
    return this.orderedProductIds.has(productId);
  }
  async createProduct(): Promise<number> {
    return 99;
  }
  async updateProduct(
    productId: number,
    fields: {
      categoryId?: number;
      name?: string;
      description?: string;
      teaProfile?: string;
      imageUrl?: string | null;
      basePriceSatang?: number;
      stockQty?: number;
      isAvailable?: boolean;
    }
  ): Promise<boolean> {
    const p = this.products.find((item) => item.id === productId);
    if (!p) return false;
    if (fields.categoryId !== undefined) p.category_id = fields.categoryId;
    if (fields.name !== undefined) p.name = fields.name;
    if (fields.description !== undefined) p.description = fields.description;
    if (fields.teaProfile !== undefined) p.tea_profile = fields.teaProfile;
    if (fields.imageUrl !== undefined) p.image_url = fields.imageUrl;
    if (fields.basePriceSatang !== undefined) p.base_price_satang = fields.basePriceSatang;
    if (fields.stockQty !== undefined) p.stock_qty = fields.stockQty;
    if (fields.isAvailable !== undefined) p.is_available = fields.isAvailable ? 1 : 0;
    return true;
  }
  async adjustProductStockByDelta(
    productId: number,
    delta: number
  ): Promise<'ok' | 'negative' | 'not_found'> {
    const p = this.products.find((item) => item.id === productId);
    if (!p) return 'not_found';
    if (p.stock_qty + delta < 0) return 'negative';
    p.stock_qty += delta;
    return 'ok';
  }
  async softDisableProduct(productId: number): Promise<boolean> {
    const p = this.products.find((item) => item.id === productId);
    if (!p) return false;
    p.is_available = 0;
    return true;
  }
  async deleteProductCompletely(productId: number): Promise<boolean> {
    const idx = this.products.findIndex((item) => item.id === productId);
    if (idx === -1) return false;
    this.products.splice(idx, 1);
    return true;
  }
}

test('admin updateProduct converts priceBaht to BIGINT satang and updates fields', async () => {
  const repo = new InMemoryAdminRepository();
  const service = new AdminService(repo);

  await service.updateProduct(2, {
    name: 'Jasmine Oolong',
    categoryId: 2,
    priceBaht: '75.50',
    stock: 12,
    is_active: 0,
  });

  const updated = await repo.findProductById(2);
  assert.ok(updated);
  assert.equal(updated.name, 'Jasmine Oolong');
  assert.equal(updated.category_id, 2);
  assert.equal(updated.base_price_satang, 7550);
  assert.equal(updated.stock_qty, 12);
  assert.equal(updated.is_available, 0);
});

test('admin adjustProductStock supports +/- delta and prevents negative stock', async () => {
  const repo = new InMemoryAdminRepository();
  const service = new AdminService(repo);

  const res = await service.adjustProductStock(2, { delta: -1 });
  assert.equal(res.stockQty, 2);

  await assert.rejects(
    () => service.adjustProductStock(2, { delta: -5 }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );
});

test('admin deleteProduct hard-deletes unused products and soft-disables ordered products', async () => {
  const repo = new InMemoryAdminRepository();
  const service = new AdminService(repo);

  const orderedRes = await service.deleteProduct(1);
  assert.equal(orderedRes.deleted, false);
  assert.equal(orderedRes.softDisabled, true);
  const stillExists = await repo.findProductById(1);
  assert.ok(stillExists);
  assert.equal(stillExists.is_available, 0);

  const unusedRes = await service.deleteProduct(2);
  assert.equal(unusedRes.deleted, true);
  assert.equal(unusedRes.softDisabled, false);
  assert.equal(await repo.findProductById(2), null);
});
