# API Documentation: Cart (`/api/cart`)

- **Frontend Feature**: `frontend/src/features/cart/` (`CartScreen.tsx`, `useCart.ts`, `CartTypes.ts`, `CartRepository.ts`)
- **Backend Module**: `backend/src/modules/cart/` (`routes.ts`, `controller.ts`, `service.ts`, `repository.ts`)
- **Database Tables**: `cart_items`, `products`, `product_options`
- **Authentication**: ทุก Endpoint ต้องแนบ `Authorization: Bearer <token>` (`authMiddleware`)

---

## Endpoints

### 1. `GET /api/cart`
ดึงรายการสินค้าในตะกร้าของผู้ใช้ปัจจุบัน พร้อมให้ Backend คำนวณราคาต่อแก้วและราคารวมใหม่จากฐานข้อมูล
- **Response (`200 OK`)**:
  ```json
  {
    "items": [
      {
        "id": 10,
        "productId": 1,
        "productName": "Uji Matcha Latte",
        "quantity": 2,
        "unitBasePriceSatang": 8500,
        "optionsExtraSatang": 2000,
        "unitTotalSatang": 10500,
        "lineTotalSatang": 21000,
        "selectedOptions": {
          "temperature": { "id": 2, "name": "เย็น", "extraPriceSatang": 500 },
          "sweetness": { "id": 5, "name": "50%", "extraPriceSatang": 0 },
          "toppings": [
            { "id": 8, "name": "ไข่มุกบราวน์ชูการ์", "extraPriceSatang": 1500 }
          ]
        }
      }
    ],
    "summary": {
      "totalItems": 2,
      "subtotalSatang": 21000
    }
  }
  ```

### 2. `POST /api/cart/items`
เพิ่มเครื่องดื่มลงตะกร้า (หากมีเมนูและตัวเลือกชุดเดียวกันอยู่แล้ว จะบวก `quantity` เพิ่ม)
- **Request Body**:
  ```json
  {
    "productId": 1,
    "quantity": 1,
    "temperatureOptionId": 2,
    "sweetnessOptionId": 5,
    "toppingOptionIds": [8]
  }
  ```
- **Security Rules**:
  - ตรวจสอบว่า `temperatureOptionId`, `sweetnessOptionId`, `toppingOptionIds` เป็น Option ของ `productId` นั้นจริงและยังพร้อมขาย
  - ไม่รับฟิลด์ราคาจาก Client

### 3. `PATCH /api/cart/items/:id`
อัปเดตจำนวนแก้วในตะกร้า (`WHERE id = ? AND user_id = ?`)
- **Request Body**:
  ```json
  {
    "quantity": 3
  }
  ```

### 4. `DELETE /api/cart/items/:id`
ลบรายการสินค้าออกจากตะกร้า (`WHERE id = ? AND user_id = ?`)
- **UX Rule**: Frontend ต้องแสดง `Alert.alert` ยืนยันก่อนเรียก Endpoint นี้

### 5. `DELETE /api/cart`
ล้างตะกร้าทั้งหมดของผู้ใช้ปัจจุบัน
