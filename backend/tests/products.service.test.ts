import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../src/middlewares/errorHandler';
import {
  CategoryRecord,
  ProductFilter,
  ProductOptionRecord,
  ProductRecord,
  ProductsRepository,
} from '../src/modules/products/repository';
import { ProductsService } from '../src/modules/products/service';

class InMemoryProductsRepository implements ProductsRepository {
  public lastFilter: ProductFilter | null = null;

  async findActiveCategories(): Promise<CategoryRecord[]> {
    return [
      { id: 1, name: 'ชาเขียวมัทฉะ', slug: 'matcha', description: null, sort_order: 1 },
    ];
  }

  async findProducts(filter: ProductFilter): Promise<ProductRecord[]> {
    this.lastFilter = filter;
    return [
      {
        id: 1,
        category_id: 1,
        category_name: 'ชาเขียวมัทฉะ',
        name: 'Uji Matcha Latte',
        slug: 'uji-matcha-latte',
        description: 'มัทฉะแท้',
        tea_profile: 'อูมามิ',
        image_url: null,
        base_price_satang: 8500,
        stock_qty: 0,
        is_available: 1,
      },
    ];
  }

  async findProductById(id: number): Promise<ProductRecord | null> {
    if (id !== 1) return null;
    return {
      id: 1,
      category_id: 1,
      category_name: 'ชาเขียวมัทฉะ',
      name: 'Uji Matcha Latte',
      slug: 'uji-matcha-latte',
      description: 'มัทฉะแท้',
      tea_profile: 'อูมามิ',
      image_url: null,
      base_price_satang: 8500,
      stock_qty: 0,
      is_available: 1,
    };
  }

  async findOptionsByProductId(): Promise<ProductOptionRecord[]> {
    return [
      {
        id: 1,
        product_id: 1,
        option_group: 'temperature',
        option_name: 'เย็น',
        extra_price_satang: 500,
        is_default: 1,
        sort_order: 1,
      },
    ];
  }
}

test('listProducts rejects search queries longer than 80 characters', async () => {
  const repo = new InMemoryProductsRepository();
  const service = new ProductsService(repo);

  await assert.rejects(
    () => service.listProducts({ search: 'a'.repeat(81) }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'VALIDATION_ERROR'
  );
});

test('listProducts rejects invalid categoryId and passes valid filters safely', async () => {
  const repo = new InMemoryProductsRepository();
  const service = new ProductsService(repo);

  await assert.rejects(
    () => service.listProducts({ categoryId: 'abc' }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400
  );

  const result = await service.listProducts({ categoryId: '1', search: 'Matcha' });
  assert.equal(result.length, 1);
  assert.equal(result[0].basePriceSatang, 8500);
  assert.equal(repo.lastFilter?.categoryId, 1);
  assert.equal(repo.lastFilter?.search, 'Matcha');
});
