# PROJECT_RULES.md — กฎสถาปัตยกรรม ความปลอดภัย และ Android / Expo Go

เอกสารนี้กำหนดกฎบังคับของโปรเจกต์ **Tea Cafe** เพื่อรักษามาตรฐานทางสถาปัตยกรรม (K1/K2), การประยุกต์ใช้ AI อย่างปลอดภัย (K3) และลดช่องโหว่สำหรับการทำ Peer Review

---

## 1. โครงสร้าง Monorepo และการจับคู่ 1:1 (Feature Parity)

โปรเจกต์แบ่งเป็น `frontend/` (Expo React Native + TypeScript) และ `backend/` (Node.js + Express + TypeScript) โดยชื่อฟีเจอร์ต้องตรงกันแบบ 1:1 ทั้ง 7 ฟีเจอร์:
`auth`, `products`, `cart`, `checkout`, `orders`, `ai_assistant`, `admin`

- **Frontend (`frontend/src/features/<name>/`)** ต้องแยกไฟล์ตามความรับผิดชอบ:
  - `<Name>Screen.tsx` — UI Component (React Native Native Components)
  - `use<Name>.ts` — Custom Hook จัดการ State (Loading / Success / Empty / Error) และ Business Flow ฝั่งแอป
  - `<Name>Types.ts` — TypeScript Interfaces / DTOs
  - `<Name>Repository.ts` — Layer เรียก `apiClient` ห้ามเรียก `fetch` หรือเข้าถึง Storage ตรงจาก Screen
- **Backend (`backend/src/modules/<name>/`)** ต้องแยกไฟล์ตาม Layered Architecture:
  - `routes.ts` — กำหนด HTTP routes และเชื่อม Middlewares (`authMiddleware`, `roleMiddleware`, `rateLimiter`)
  - `controller.ts` — รับ `req`, validate input เบื้องต้น, เรียก `service`, ส่ง JSON response (ห้ามเขียน SQL ใน Controller)
  - `service.ts` — Business Logic, การคำนวณราคา/สต็อก, Transaction orchestration, AI Guardrails
  - `repository.ts` — เฉพาะ Query ด้วย `mysql2/promise` แบบ Parameterized Query (`?`) เท่านั้น

---

## 2. กฎทางการเงิน (Money & Precision)

- **ห้ามใช้ `FLOAT`, `DOUBLE` หรือเลขทศนิยมในการคำนวณราคาและเก็บลงฐานข้อมูล**
- เก็บและคำนวณราคาทั้งหมดเป็น **จำนวนเต็มหน่วยสตางค์ (`BIGINT`)** เช่น `65.00` บาท = `6500` สตางค์
- แปลงสตางค์เป็นข้อความสกุลเงินบาทเพื่อแสดงผลบน UI เท่านั้นผ่าน `frontend/src/core/currency.ts`

---

## 3. กฎฐานข้อมูล MariaDB 10.1.38 (phpMyAdmin Compatibility)

- ทุกตารางต้องระบุ `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`
- คอลัมน์ `VARCHAR` ที่เป็น `PRIMARY KEY`, `UNIQUE` หรือ `INDEX` ต้องมีความยาว **ไม่เกิน `VARCHAR(191)`** เพื่อป้องกัน Error `#1071 Specified key was too long`
- สำหรับ Composite Index ที่มีคอลัมน์ร่วมกับ `VARCHAR` ให้จำกัดความยาวคอลัมน์ `VARCHAR` รวมกันไม่เกิน 767 bytes (เช่น `BIGINT` + `VARCHAR(128)`)
- **ห้ามใช้** ชนิดข้อมูล `JSON`, CTE (`WITH`), `DEFAULT (UUID())`, `RETURNING`, collation `utf8mb4_0900_ai_ci` และห้ามพึ่ง `CHECK` constraint (ให้ Validate ที่ Backend Service เสมอ)
- ใช้ `DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP` (และ `ON UPDATE CURRENT_TIMESTAMP` สำหรับ `updated_at`)

---

## 4. กฎความปลอดภัยหลัก (Peer Review & OWASP)

1. **Server-Authoritative**: การคำนวณราคารวม ส่วนลด ตรวจสต็อก และตัดสต็อก ต้องทำใน Database Transaction (`BEGIN` ... `SELECT ... FOR UPDATE` ... `COMMIT`) ที่ Backend เท่านั้น **ห้ามเชื่อ `totalPrice` หรือ `unitPrice` จาก Frontend**
2. **Idempotency**: การสั่งซื้อ (`checkout`) ต้องรองรับ `Idempotency-Key` header เพื่อป้องกันการกดซ้ำหรือ Network retry แล้วเกิดออเดอร์ซ้ำ
3. **SQL Injection Prevention**: ใช้ Parameterized Query (`?`) ของ `mysql2/promise` 100% ห้ามต่อ String ใน SQL
4. **Authentication & Password**:
   - Hash รหัสผ่านด้วย `bcryptjs` (cost >= 10)
   - ห้ามส่ง `password_hash` กลับใน API response ทุกกรณี
   - เก็บ JWT Token ฝั่งแอปด้วย `expo-secure-store` เท่านั้น **ห้ามใช้ `AsyncStorage`**
5. **Secrets Management**: ห้าม Hardcode API Key, รหัสผ่าน DB หรือ JWT Secret ในโค้ด และห้ามใส่ความลับลงในตัวแปร `EXPO_PUBLIC_*`
6. **AI Security (`ai_assistant`)**:
   - เรียกผ่าน Backend Proxy เท่านั้น
   - กรอง Prompt Injection ทั้งฝั่ง Input และ Output
   - จำกัด Rate Limit เพื่อป้องกันการถล่ม API Quota
   - ตรวจสอบว่า `productId` ที่ AI แนะนำมีอยู่จริงและพร้อมขายในตาราง `products` ก่อนส่งกลับแอป
7. **Error Handling**: ห้ามส่ง Stack Trace หรือข้อความ Error จาก SQL/Database กลับไปยัง Client ใน Production/API Response

---

## 5. กฎเฉพาะ Android และ Expo Go

1. **Expo Go Only**: ใช้เฉพาะแพ็กเกจที่ Expo Go รองรับ ห้ามติดตั้ง Native Library ที่ต้องใช้ Custom Dev Client หรือแก้ไขโฟลเดอร์ `android/` โดยตรง
2. **Safe Area**: ใช้ `SafeAreaProvider` และ `SafeAreaView` จาก `react-native-safe-area-context` เท่านั้น **ห้ามใช้ `SafeAreaView` จาก `react-native`**
3. **Android UX & Navigation**:
   - จัดการ `KeyboardAvoidingView`, `StatusBar` และปุ่มย้อนกลับของเครื่อง Android (`BackHandler` หรือ Navigation Stack) ให้ทำงานถูกต้องในทุกหน้าที่มีฟอร์มหรือ Modal
4. **Visuals & Accessibility**:
   - การทำเงาของ Card และปุ่ม ต้องใส่ `elevation` สำหรับ Android คู่กับ `shadowColor` / `shadowOffset` / `shadowOpacity` / `shadowRadius`
   - ปุ่มสัมผัสทุกปุ่มต้องมีขนาดอย่างน้อย `48x48 dp` พร้อม `accessibilityLabel`
   - อัตราส่วนความเปรียบต่างสี (Color Contrast) อย่างน้อย `4.5:1`
5. **UI States & Confirmation**:
   - หน้าจอข้อมูลทุกหน้าต้องมีครบ 4 สถานะ: **Loading**, **Success**, **Empty**, **Error** (พร้อมปุ่ม Retry)
   - การลบข้อมูล (เช่น ลบสินค้าในตะกร้า ลบเมนู Admin) ต้องแสดง `Alert.alert` เพื่อยืนยันก่อนเสมอ
6. **Cleartext Traffic Policy**: ห้ามตั้งค่า `usesCleartextTraffic: true` ค้างไว้ใน `app.json` สำหรับ Production (HTTP ผ่าน LAN IP หรือ `10.0.2.2` ใช้เฉพาะช่วงพัฒนาบน Dev เท่านั้น)
