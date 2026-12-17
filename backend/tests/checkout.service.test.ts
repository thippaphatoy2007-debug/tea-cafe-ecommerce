import assert from 'node:assert/strict';
import test from 'node:test';
import { AppError } from '../src/middlewares/errorHandler';
import {
  CheckoutCartRow,
  CheckoutOptionRow,
  CheckoutRepository,
  CheckoutTx,
  IdempotencyRecord,
  LockedProductRow,
} from '../src/modules/checkout/repository';
import { CheckoutService } from '../src/modules/checkout/service';

class InMemoryCheckoutRepository implements CheckoutRepository {
  public stock = 2;
  public ordersCreated = 0;
  private keys = new Map<string, IdempotencyRecord>();

  async runInTransaction<T>(fn: (tx: CheckoutTx) => Promise<T>): Promise<T> {
    const tx: CheckoutTx = {
      findIdempotencyKey: async (userId, key) => this.keys.get(`${userId}:${key}`) ?? null,
      insertIdempotencyKey: async (userId, key) => {
        const rec: IdempotencyRecord = { id: 1, status: 'processing', response_body: null };
        this.keys.set(`${userId}:${key}`, rec);
        return 1;
      },
      completeIdempotencyKey: async (_id, _orderId, responseBody) => {
        for (const [k, v] of this.keys.entries()) {
          if (v.id === 1) {
            this.keys.set(k, { id: 1, status: 'completed', response_body: responseBody });
          }
        }
      },
      findCartItemsForCheckout: async (): Promise<CheckoutCartRow[]> => [
        {
          id: 1,
          product_id: 1,
          quantity: 2,
          temperature_option_id: null,
          sweetness_option_id: null,
          topping_option_ids_csv: '',
        },
      ],
      lockProductForUpdate: async (): Promise<LockedProductRow> => ({
        id: 1,
        name: 'Uji Matcha Latte',
        base_price_satang: 8500,
        stock_qty: this.stock,
        is_available: 1,
      }),
      findOptionsForProduct: async (): Promise<CheckoutOptionRow[]> => [],
      decrementProductStock: async (_pid, qty) => {
        if (this.stock < qty) return false;
        this.stock -= qty;
        return true;
      },
      insertOrder: async () => ++this.ordersCreated,
      insertOrderItem: async () => {},
      clearCart: async () => {},
    };
    return fn(tx);
  }
}

test('checkout computes total from DB (ignores client price tampering) and handles idempotencyKey', async () => {
  const repo = new InMemoryCheckoutRepository();
  const service = new CheckoutService(repo);

  const first = await service.checkout(1, 'idem-key-001', { pickupType: 'pickup' });
  assert.equal(first.order.totalSatang, 17000);
  assert.equal(repo.ordersCreated, 1);

  const second = await service.checkout(1, 'idem-key-001', { pickupType: 'pickup' });
  assert.equal(second.order.id, first.order.id);
  assert.equal(repo.ordersCreated, 1);
});

test('checkout rejects when stock is insufficient', async () => {
  const repo = new InMemoryCheckoutRepository();
  repo.stock = 1;
  const service = new CheckoutService(repo);

  await assert.rejects(
    () => service.checkout(1, 'idem-key-002', { pickupType: 'pickup' }),
    (err: unknown) => err instanceof AppError && err.statusCode === 400 && err.code === 'INSUFFICIENT_STOCK'
  );
});
