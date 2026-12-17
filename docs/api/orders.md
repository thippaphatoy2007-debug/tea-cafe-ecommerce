# API Documentation: Orders (`/api/orders`)

- **Frontend Feature**: `frontend/src/features/orders/` (`OrdersScreen.tsx`, `useOrders.ts`, `OrdersTypes.ts`, `OrdersRepository.ts`)
- **Backend Module**: `backend/src/modules/orders/` (`routes.ts`, `controller.ts`, `service.ts`, `repository.ts`)
- **Database Tables**: `orders`, `order_items`
- **Authentication**: ต้องแนบ `Authorization: Bearer <token>` (`authMiddleware`)

---

## Endpoints

### 1. `GET /api/orders`
ดึงประวัติออเดอร์ทั้งหมดของผู้ใช้ปัจจุบัน (เรียงจากล่าสุดไปเก่าสุด)
- **Query Parameters**:
  - `status` (optional): `pending` | `preparing` | `ready` | `completed` | `cancelled`
- **Response (`200 OK`)**:
  ```json
  {
    "orders": [
      {
        "id": 101,
        "orderNumber": "TC-20261217-0101",
        "status": "pending",
        "pickupType": "pickup",
        "totalSatang": 21000,
        "itemCount": 2,
        "createdAt": "2026-12-17T06:00:00.000Z"
      }
    ]
  }
  ```

### 2. `GET /api/orders/:id`
ดึงรายละเอียดออเดอร์พร้อมรายการเครื่องดื่ม (`order_items`)
- **Security Rule**: ตรวจสอบ `WHERE id = ? AND user_id = ?` ป้องกัน IDOR
- **Response (`200 OK`)**:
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
      "createdAt": "2026-12-17T06:00:00.000Z",
      "items": [
        {
          "id": 501,
          "productId": 1,
          "productNameSnapshot": "Uji Matcha Latte",
          "unitTotalSatang": 10500,
          "quantity": 2,
          "lineTotalSatang": 21000,
          "selectedOptionsSnapshot": "เย็น, หวาน 50%, ท็อปปิ้ง: ไข่มุกบราวน์ชูการ์"
        }
      ]
    }
  }
  ```

### 3. `POST /api/orders/:id/cancel`
ยกเลิกออเดอร์ที่ยังอยู่ในสถานะ `pending` เท่านั้น (พร้อมคืนสต็อกใน Transaction)
- **UX Rule**: Frontend ต้องแสดง `Alert.alert` ยืนยันก่อนกดยกเลิก
