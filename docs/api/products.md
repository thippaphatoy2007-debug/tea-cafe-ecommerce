# API Documentation: Products (`/api/products`)

- **Frontend Feature**: `frontend/src/features/products/` (`ProductsScreen.tsx`, `useProducts.ts`, `ProductsTypes.ts`, `ProductsRepository.ts`)
- **Backend Module**: `backend/src/modules/products/` (`routes.ts`, `controller.ts`, `service.ts`, `repository.ts`)
- **Database Tables**: `categories`, `products`, `product_options`

---

## Endpoints

### 1. `GET /api/products/categories`
ดึงรายการหมวดหมู่เครื่องดื่มชาและคาเฟ่ที่เปิดขาย (`is_active = 1`)
- **Response (`200 OK`)**:
  ```json
  {
    "categories": [
      {
        "id": 1,
        "name": "ชาเขียวมัทฉะ & ชาญี่ปุ่น",
        "slug": "matcha-japanese-tea",
        "description": "มัทฉะแท้เกรดพิธีชงชาและโฮจิฉะคั่วหอม",
        "sortOrder": 1
      }
    ]
  }
  ```

### 2. `GET /api/products`
ดึงรายการเมนูเครื่องดื่ม พร้อมรองรับการค้นหาและกรองตามหมวดหมู่
- **Query Parameters**:
  - `categoryId` (optional, integer)
  - `search` (optional, string)
  - `onlyAvailable` (optional, `true` | `false`, default `true`)
- **Response (`200 OK`)**:
  ```json
  {
    "products": [
      {
        "id": 1,
        "categoryId": 1,
        "categoryName": "ชาเขียวมัทฉะ & ชาญี่ปุ่น",
        "name": "Uji Matcha Latte",
        "slug": "uji-matcha-latte",
        "description": "มัทฉะอุจิเกรดพรีเมียม ผสมนมสดหอมละมุน",
        "teaProfile": "อูมามิ เข้มข้น หอมสาหร่ายทะเลอ่อนๆ",
        "imageUrl": "https://...",
        "basePriceSatang": 8500,
        "stockQty": 50,
        "isAvailable": true
      }
    ]
  }
  ```

### 3. `GET /api/products/:id`
ดึงรายละเอียดเมนูเดี่ยวพร้อมตัวเลือก (`temperature`, `sweetness`, `topping`)
- **Response (`200 OK`)**:
  ```json
  {
    "product": {
      "id": 1,
      "name": "Uji Matcha Latte",
      "basePriceSatang": 8500,
      "stockQty": 50,
      "isAvailable": true,
      "options": {
        "temperature": [
          { "id": 1, "optionName": "ร้อน", "extraPriceSatang": 0, "isDefault": false },
          { "id": 2, "optionName": "เย็น", "extraPriceSatang": 500, "isDefault": true },
          { "id": 3, "optionName": "ปั่น", "extraPriceSatang": 1500, "isDefault": false }
        ],
        "sweetness": [
          { "id": 4, "optionName": "0%", "extraPriceSatang": 0, "isDefault": false },
          { "id": 5, "optionName": "50%", "extraPriceSatang": 0, "isDefault": true }
        ],
        "topping": [
          { "id": 8, "optionName": "ไข่มุกบราวน์ชูการ์", "extraPriceSatang": 1500, "isDefault": false }
        ]
      }
    }
  }
  ```
- **Money Rule**: ราคาทุกฟิลด์ส่งเป็นจำนวนเต็มหน่วยสตางค์ (`BIGINT`) เสมอ
