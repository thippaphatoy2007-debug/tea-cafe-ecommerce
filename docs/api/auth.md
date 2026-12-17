# API Documentation: Auth (`/api/auth`)

- **Frontend Feature**: `frontend/src/features/auth/` (`AuthScreen.tsx`, `useAuth.ts`, `AuthTypes.ts`, `AuthRepository.ts`)
- **Backend Module**: `backend/src/modules/auth/` (`routes.ts`, `controller.ts`, `service.ts`, `repository.ts`)
- **Database Tables**: `users`

---

## Endpoints

### 1. `POST /api/auth/register`
สมัครสมาชิกใหม่ (ระบบบังคับ `role = 'customer'` เท่านั้น ป้องกัน Mass Assignment)
- **Middlewares**: `authRateLimiter` (จำกัด 20 ครั้ง / 15 นาที ต่อ IP)
- **Request Body**:
  ```json
  {
    "name": "Nicha S.",
    "email": "nicha@example.com",
    "password": "StrongPassword123!",
    "phone": "0812345678"
  }
  ```
- **Validation Rules**:
  - `name`: 2–120 ตัวอักษร
  - `email`: รูปแบบอีเมลถูกต้อง และยาวไม่เกิน 191 ตัวอักษร (รองรับ Index MariaDB 10.1.38)
  - `password`: 8–128 ตัวอักษร
  - `phone`: ไม่บังคับ (หากระบุ ต้องไม่เกิน 32 ตัวอักษร)
- **Response (`201 Created`)**:
  ```json
  {
    "user": {
      "id": 3,
      "name": "Nicha S.",
      "email": "nicha@example.com",
      "role": "customer",
      "phone": "0812345678"
    },
    "token": "<jwt_token_24h>"
  }
  ```
- **Error Responses**:
  - `400 Bad Request` (`VALIDATION_ERROR`): ข้อมูลไม่ครบถ้วน หรือรหัสผ่านไม่อยู่ในช่วง 8–128 ตัวอักษร
  - `409 Conflict` (`EMAIL_ALREADY_EXISTS`): อีเมลนี้ถูกใช้งานแล้ว
  - `429 Too Many Requests` (`AUTH_RATE_LIMIT_EXCEEDED`): สมัครถี่เกินกำหนด

### 2. `POST /api/auth/login`
เข้าสู่ระบบและรับ JWT Token อายุ `24h` (ฝั่งแอปต้องบันทึกลง `expo-secure-store` เท่านั้น)
- **Middlewares**: `authRateLimiter` (จำกัด 20 ครั้ง / 15 นาที ต่อ IP)
- **Request Body**:
  ```json
  {
    "email": "customer@teacafe.dev",
    "password": "TeaUser123!"
  }
  ```
- **Response (`200 OK`)**:
  ```json
  {
    "user": {
      "id": 2,
      "name": "Nicha Tea Lover",
      "email": "customer@teacafe.dev",
      "role": "customer",
      "phone": "0890001111"
    },
    "token": "<jwt_token_24h>"
  }
  ```
- **Error Responses**:
  - `400 Bad Request` (`VALIDATION_ERROR`): รูปแบบอีเมลหรือรหัสผ่านไม่ถูกต้อง
  - `401 Unauthorized` (`INVALID_CREDENTIALS`): `"อีเมลหรือรหัสผ่านไม่ถูกต้อง"` (ใช้ข้อความเดียวกันทั้งกรณีไม่พบอีเมลและรหัสผ่านผิด เพื่อป้องกัน User Enumeration)
  - `429 Too Many Requests` (`AUTH_RATE_LIMIT_EXCEEDED`): ลองเข้าสู่ระบบผิดถี่เกินกำหนด

### 3. `GET /api/auth/me`
ดึงข้อมูลโปรไฟล์ของผู้ใช้ที่เข้าสู่ระบบอยู่ (ไม่รวม `password_hash`)
- **Middlewares**: `authMiddleware`
- **Headers**: `Authorization: Bearer <token>`
- **Response (`200 OK`)**:
  ```json
  {
    "user": {
      "id": 2,
      "name": "Nicha Tea Lover",
      "email": "customer@teacafe.dev",
      "role": "customer",
      "phone": "0890001111"
    }
  }
  ```
- **Error Responses**:
  - `401 Unauthorized` (`UNAUTHORIZED` / `INVALID_TOKEN`): ไม่มี Token หรือ Token หมดอายุ
  - `404 Not Found` (`USER_NOT_FOUND`): ไม่พบบัญชีผู้ใช้ในระบบ

### 4. `PATCH /api/auth/me`
แก้ไขข้อมูลส่วนตัวของผู้ใช้ที่เข้าสู่ระบบอยู่ (`name`, `phone` เท่านั้น)
- **Middlewares**: `authMiddleware`
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**:
  ```json
  {
    "name": "Nicha Cafe",
    "phone": "0891234567"
  }
  ```
- **Security Rules**:
  - ใช้ `req.user.id` จาก JWT เท่านั้น (ห้ามรับ `userId` จาก body/params)
  - อนุญาตให้แก้ไขเฉพาะ `name` และ `phone` เพื่อป้องกัน Mass Assignment

### 5. `PATCH /api/auth/password`
เปลี่ยนรหัสผ่านของผู้ใช้ปัจจุบัน
- **Middlewares**: `authMiddleware`, `authRateLimiter`
- **Headers**: `Authorization: Bearer <token>`
- **Request Body**:
  ```json
  {
    "currentPassword": "TeaUser123!",
    "newPassword": "NewTeaUser123!"
  }
  ```
- **Security Rules**:
  - ตรวจสอบ `currentPassword` กับ `password_hash` เดิมด้วย `bcryptjs` ก่อนอัปเดต Hash ใหม่ (cost >= 10)
