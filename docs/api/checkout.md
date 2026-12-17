# API Documentation: Checkout (`/api/checkout`)

- **Frontend Feature**: `frontend/src/features/checkout/` (`CheckoutScreen.tsx`, `useCheckout.ts`, `CheckoutTypes.ts`, `CheckoutRepository.ts`)
- **Backend Module**: `backend/src/modules/checkout/` (`routes.ts`, `controller.ts`, `service.ts`, `repository.ts`)
- **Database Tables**: `orders`, `order_items`, `cart_items`, `products`, `product_options`, `idempotency_keys`
- **Authentication**: ต้องแนบ `Authorization: Bearer <token>` (`authMiddleware`)

---

## Endpoints

### 1. `POST /api/checkout`
ยืนยันคำสั่งซื้อจากรายการในตะกร้าของผู้ใช้
- **Required Header**:
  - `Idempotency-Key`: UUID v4 หรือ Unique String จาก Client (สูงสุด 128 ตัวอักษร) เพื่อป้องกันการสั่งซื้อซ้ำเมื่อกดย้ำหรือเน็ตหลุดแล้วส่งซ้ำ
- **Request Body**:
  ```json
  {
    "pickupType": "pickup",
    "note": "แยกน้ำแข็งให้ด้วยครับ"
  }
  ```
- **Response (`201 Created`)**:
  ```json
  {
    "order": {
      "id": 101,
      "orderNumber": "TC-20261217-0101",
      "status": "pending",
      "pickupType": "pickup",
      "subtotalSatang": 21000,
      "discountSatang": 0,
      "totalSatang": 21000,
      "note": "แยกน้ำแข็งให้ด้วยครับ",
      "createdAt": "2026-12-17T06:00:00.000Z"
    }
  }
  ```

## กฎ Server-Authoritative & Database Transaction
1. ห้ามรับ `totalPrice`, `subtotalSatang` หรือ `unitPrice` จาก Frontend เด็ดขาด
2. เริ่ม Database Transaction (`BEGIN`):
   - ตรวจสอบ `idempotency_keys` (`WHERE user_id = ? AND idempotency_key = ?`): หากมีอยู่แล้วและ `completed` ให้คืน `response_body` เดิมทันที
   - ดึง `cart_items` ของ `req.user.id`
   - ล็อกแถวสินค้าใน `products` ด้วย `SELECT ... FOR UPDATE` เพื่อตรวจ `is_available = 1` และ `stock_qty >= requested_qty`
   - คำนวณราคาใหม่ทั้งหมดจาก `products.base_price_satang` + `product_options.extra_price_satang` ด้วยเลขจำนวนเต็ม (สตางค์)
   - ตัดสต็อก (`UPDATE products SET stock_qty = stock_qty - ?`)
   - สร้าง `orders` และ `order_items` (เก็บ Snapshot ราคาและตัวเลือก)
   - ล้าง `cart_items` ของผู้ใช้และอัปเดต `idempotency_keys`
   - `COMMIT` (หากล้มเหลวขั้นตอนใดให้ `ROLLBACK` ทันที)
