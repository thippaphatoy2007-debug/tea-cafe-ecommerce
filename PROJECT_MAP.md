# PROJECT_MAP.md — แผนผังไฟล์แบบ 1:1 (FE / BE / DB / API Doc)

เอกสารนี้ใช้ชี้เป้าว่าแต่ละฟีเจอร์หรือระบบหลักต้องแก้ไขไฟล์ใดบ้างในโครงสร้าง Monorepo

## ตารางชี้เป้าตามฟีเจอร์ (7 ฟีเจอร์หลัก)

| ฟีเจอร์ | สถานะ | Frontend (`frontend/src/features/<name>/`) | Backend (`backend/src/modules/<name>/`) | Database Tables (`tea_cafe_db`) | API Documentation & Tests |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **1. auth** | พร้อมใช้งาน | `auth/AuthScreen.tsx`<br>`auth/useAuth.ts`<br>`auth/AuthTypes.ts`<br>`auth/AuthRepository.ts` | `auth/routes.ts`<br>`auth/controller.ts`<br>`auth/service.ts`<br>`auth/repository.ts` | `users` | [docs/api/auth.md](docs/api/auth.md)<br>`backend/tests/auth.service.test.ts` |
| **2. products** | พร้อมใช้งาน | `products/ProductsScreen.tsx`<br>`products/useProducts.ts`<br>`products/ProductsTypes.ts`<br>`products/ProductsRepository.ts` | `products/routes.ts`<br>`products/controller.ts`<br>`products/service.ts`<br>`products/repository.ts` | `categories`, `products`, `product_options` | [docs/api/products.md](docs/api/products.md)<br>`backend/tests/products.service.test.ts` |
| **3. cart** | พร้อมใช้งาน | `cart/CartScreen.tsx`<br>`cart/useCart.ts`<br>`cart/CartTypes.ts`<br>`cart/CartRepository.ts` | `cart/routes.ts`<br>`cart/controller.ts`<br>`cart/service.ts`<br>`cart/repository.ts` | `cart_items`, `products`, `product_options` | [docs/api/cart.md](docs/api/cart.md)<br>`backend/tests/cart.service.test.ts` |
| **4. checkout** | พร้อมใช้งาน | `checkout/CheckoutScreen.tsx`<br>`checkout/useCheckout.ts`<br>`checkout/CheckoutTypes.ts`<br>`checkout/CheckoutRepository.ts` | `checkout/routes.ts`<br>`checkout/controller.ts`<br>`checkout/service.ts`<br>`checkout/repository.ts` | `orders`, `order_items`, `cart_items`, `products`, `product_options`, `idempotency_keys` | [docs/api/checkout.md](docs/api/checkout.md)<br>`backend/tests/checkout.service.test.ts` |
| **5. orders** | พร้อมใช้งาน | `orders/OrdersScreen.tsx`<br>`orders/useOrders.ts`<br>`orders/OrdersTypes.ts`<br>`orders/OrdersRepository.ts` | `orders/routes.ts`<br>`orders/controller.ts`<br>`orders/service.ts`<br>`orders/repository.ts` | `orders`, `order_items` | [docs/api/orders.md](docs/api/orders.md)<br>`backend/tests/orders.service.test.ts` |
| **6. ai_assistant** | พร้อมใช้งาน | `ai_assistant/AiAssistantScreen.tsx`<br>`ai_assistant/useAiAssistant.ts`<br>`ai_assistant/AiAssistantTypes.ts`<br>`ai_assistant/AiAssistantRepository.ts` | `ai_assistant/routes.ts`<br>`ai_assistant/controller.ts`<br>`ai_assistant/service.ts`<br>`ai_assistant/repository.ts` | `ai_logs`, `products`, `categories` | [docs/api/ai_assistant.md](docs/api/ai_assistant.md)<br>`backend/tests/ai_assistant.service.test.ts` |
| **7. admin** | พร้อมใช้งาน | `admin/AdminScreen.tsx`<br>`admin/useAdmin.ts`<br>`admin/AdminTypes.ts`<br>`admin/AdminRepository.ts` | `admin/routes.ts`<br>`admin/controller.ts`<br>`admin/service.ts`<br>`admin/repository.ts` | `categories`, `products`, `product_options`, `orders`, `users` | [docs/api/admin.md](docs/api/admin.md)<br>`backend/tests/admin.role.test.ts` |

---

## โครงสร้างแกนกลาง (Core & Infrastructure)

| ส่วนงาน | ไฟล์หลัก | หน้าที่ความรับผิดชอบ |
| :--- | :--- | :--- |
| **Frontend Core** | `frontend/src/core/apiClient.ts` | HTTP client ที่แนบ Bearer JWT อัตโนมัติ, จัดการ timeout และ Error mapping |
| | `frontend/src/core/secureStorage.ts` | Wrapper สำหรับ `expo-secure-store` (เก็บ JWT Token ร่วมกับ Android Keystore) |
| | `frontend/src/core/currency.ts` | แปลงราคาหน่วยสตางค์ (`number`) เป็นรูปแบบเงินบาท เช่น `฿65.00` |
| | `frontend/src/core/theme.ts` | โทนสีร้านชา (Matcha / Amber / Cream) ที่ผ่านเกณฑ์ Contrast >= 4.5:1, spacing, shadow/elevation |
| **Backend Config** | `backend/src/config/env.ts` | โหลดและตรวจสอบค่า Environment Variables ที่จำเป็นก่อนเริ่มเซิร์ฟเวอร์ |
| | `backend/src/config/db.ts` | MySQL2 Connection Pool (`mysql2/promise`) + ฟังก์ชัน `checkDatabaseHealth()` |
| | `backend/src/config/security.ts` | ตั้งค่า Helmet security headers และ CORS |
| **Backend Middlewares** | `backend/src/middlewares/authMiddleware.ts` | ตรวจสอบและถอดรหัส JWT Bearer Token |
| | `backend/src/middlewares/roleMiddleware.ts` | ตรวจสอบสิทธิ์บทบาท (เช่น `admin`) |
| | `backend/src/middlewares/rateLimiter.ts` | จำกัดจำนวน Request ต่อ IP/User (ป้องกัน Brute-force และ AI abuse) |
| | `backend/src/middlewares/errorHandler.ts` | ดัก Error กลาง ห้ามส่ง Stack Trace หรือ SQL Error ออกไปนอกระบบ |
| **Backend Entry** | `backend/src/server.ts` | Express app, mount `/api/health` และ `/api/auth`, listen `0.0.0.0:PORT` |
| **Frontend Entry** | `frontend/App.tsx` | Root `SafeAreaProvider` เปิดหน้า `AuthScreen` เป็นหน้าแรก |
| **Database Scripts** | `database/schema.sql` | โครงสร้างตารางทั้งหมดของ `tea_cafe_db` (MariaDB 10.1.38) |
| | `database/seed.sql` | ข้อมูลหมวดหมู่ เมนูชา ตัวเลือกเครื่องดื่ม และบัญชีทดสอบ |
