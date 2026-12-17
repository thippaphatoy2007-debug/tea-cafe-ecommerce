import { AppError } from '../../middlewares/errorHandler';
import { ProductOptionRecord, ProductRecord, ProductsRepository } from './repository';

export interface CategoryDto {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  sortOrder: number;
}

export interface ProductSummaryDto {
  id: number;
  categoryId: number;
  categoryName: string;
  name: string;
  slug: string;
  description: string;
  teaProfile: string;
  imageUrl: string | null;
  basePriceSatang: number;
  stockQty: number;
  isAvailable: boolean;
}

export interface ProductOptionDto {
  id: number;
  optionName: string;
  extraPriceSatang: number;
  isDefault: boolean;
}

export interface ProductDetailDto extends ProductSummaryDto {
  options: {
    temperature: ProductOptionDto[];
    sweetness: ProductOptionDto[];
    topping: ProductOptionDto[];
  };
}

const MAX_SEARCH_LENGTH = 80;

function toProductSummaryDto(record: ProductRecord): ProductSummaryDto {
  return {
    id: record.id,
    categoryId: record.category_id,
    categoryName: record.category_name,
    name: record.name,
    slug: record.slug,
    description: record.description,
    teaProfile: record.tea_profile,
    imageUrl: record.image_url,
    basePriceSatang: record.base_price_satang,
    stockQty: record.stock_qty,
    isAvailable: record.is_available === 1,
  };
}

function toOptionDto(record: ProductOptionRecord): ProductOptionDto {
  return {
    id: record.id,
    optionName: record.option_name,
    extraPriceSatang: record.extra_price_satang,
    isDefault: record.is_default === 1,
  };
}

export class ProductsService {
  constructor(private readonly repository: ProductsRepository) {}

  async listCategories(): Promise<CategoryDto[]> {
    const categories = await this.repository.findActiveCategories();
    return categories.map((item) => ({
      id: item.id,
      name: item.name,
      slug: item.slug,
      description: item.description,
      sortOrder: item.sort_order,
    }));
  }

  async listProducts(query: {
    categoryId?: unknown;
    search?: unknown;
    onlyAvailable?: unknown;
  }): Promise<ProductSummaryDto[]> {
    let categoryId: number | undefined;
    if (query.categoryId !== undefined && query.categoryId !== '') {
      const parsed = Number(query.categoryId);
      if (!Number.isInteger(parsed) || parsed <= 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'รหัสหมวดหมู่ไม่ถูกต้อง');
      }
      categoryId = parsed;
    }

    let search: string | undefined;
    if (typeof query.search === 'string') {
      const trimmed = query.search.trim();
      // [K2 Security] จำกัดความยาวคำค้นหาไม่เกิน 80 ตัวอักษร เพื่อลดความเสี่ยง ReDoS/DoS ใน Query
      if (trimmed.length > MAX_SEARCH_LENGTH) {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          `คำค้นหาต้องยาวไม่เกิน ${MAX_SEARCH_LENGTH} ตัวอักษร`
        );
      }
      if (trimmed.length > 0) {
        search = trimmed;
      }
    }

    const onlyAvailable = query.onlyAvailable === 'false' ? false : true;
    const products = await this.repository.findProducts({ categoryId, search, onlyAvailable });
    return products.map(toProductSummaryDto);
  }

  async getProductDetail(rawId: unknown): Promise<ProductDetailDto> {
    const productId = Number(rawId);
    if (!Number.isInteger(productId) || productId <= 0) {
      throw new AppError(400, 'VALIDATION_ERROR', 'รหัสสินค้าไม่ถูกต้อง');
    }

    const product = await this.repository.findProductById(productId);
    if (!product) {
      throw new AppError(404, 'PRODUCT_NOT_FOUND', 'ไม่พบเมนูเครื่องดื่มที่ต้องการ');
    }

    const options = await this.repository.findOptionsByProductId(productId);

    return {
      ...toProductSummaryDto(product),
      options: {
        temperature: options.filter((o) => o.option_group === 'temperature').map(toOptionDto),
        sweetness: options.filter((o) => o.option_group === 'sweetness').map(toOptionDto),
        topping: options.filter((o) => o.option_group === 'topping').map(toOptionDto),
      },
    };
  }
}
