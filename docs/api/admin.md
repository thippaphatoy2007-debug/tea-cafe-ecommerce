# API Documentation: Admin Management (`/api/admin`)

- **Frontend Feature**: `frontend/src/features/admin/` (`AdminScreen.tsx`, `useAdmin.ts`, `AdminTypes.ts`, `AdminRepository.ts`)
- **Backend Module**: `backend/src/modules/admin/` (`routes.ts`, `controller.ts`, `service.ts`, `repository.ts`)
- **Database Tables**: `categories`, `products`, `product_options`, `orders`, `users`
- **Authentication & Authorization**: `authMiddleware` + `requireRole('admin')`

---

## Endpoints

### 1. `GET /api/admin/orders`
ดูรายการออเดอร์ทั้งหมดของร้าน พร้อมกรองตามสถานะ
- **Query Parameters**: `status` (optional)

### 2. `PATCH /api/admin/orders/:id/status`
อัปเดตสถานะออเดอร์ (`pending` -> `preparing` -> `ready` -> `completed` หรือ `cancelled`)
- **Request Body**:
  ```json
  {
    "status": "preparing"
  }
  ```

### 3. `POST /api/admin/products`
เพิ่มเมนูเครื่องดื่มใหม่
- **Request Body**:
  ```json
  {
    "categoryId": 1,
    "name": "Kyoto Hojicha Latte",
    "slug": "kyoto-hojicha-latte",
    "description": "ชาเขียวคั่วเกียวโตหอมกลิ่นถ่านอ่อนๆ คาเฟอีนต่ำ",
    "teaProfile": "หอมคั่ว นุ่มนวล คาเฟอีนต่ำ",
    "basePriceSatang": 8000,
    "stockQty": 40,
    "isAvailable": true
  }
  ```

### 4. `PATCH /api/admin/products/:id`
แก้ไขข้อมูลเมนู ราคา (`basePriceSatang`) สต็อก (`stockQty`) ลิงก์รูป (`imageUrl`) หรือสถานะเปิดขาย (`isAvailable`)

### 5. `POST /api/admin/products/:id/image`
อัปโหลดรูปภาพสินค้า (รองรับเฉพาะ JPG, PNG, WebP ขนาดไม่เกิน 3 MB)
- **Content-Type**: `multipart/form-data` (field: `image`)
- **Security Rules**:
  - ตรวจ MIME type และ Magic Bytes ของไฟล์จริง
  - สุ่มชื่อไฟล์ด้วย UUID เพื่อป้องกัน Path Traversal และเก็บใน `backend/uploads/products/`
- **Response (`200 OK`)**:
  ```json
  {
    "imageUrl": "/uploads/products/550e8400-e29b-41d4-a716-446655440000.jpg"
  }
  ```

### 6. `DELETE /api/admin/products/:id`
ปิดการขายหรือลบเมนู (หากเคยมีออเดอร์แล้วให้ทำ Soft-disable `is_available = 0` เพื่อรักษาข้อมูลอ้างอิงใน `order_items`)
- **UX Rule**: Frontend ต้องแสดง `Alert.alert` ยืนยันก่อนลบเสมอ
