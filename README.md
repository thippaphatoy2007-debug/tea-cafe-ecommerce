# Tea Cafe — E-Commerce สั่งเครื่องดื่มชาและคาเฟ่

แอปพลิเคชันสั่งเครื่องดื่มชาและคาเฟ่แบบครบวงจร พัฒนาในรูปแบบ Monorepo เพื่อการเรียนรู้และประเมินผลตามเกณฑ์ **K1 (ความรู้ System)**, **K2 (ความเข้าใจเชิงสถาปัตยกรรมและความปลอดภัย)**, และ **K3 (การประยุกต์ใช้ AI อย่างปลอดภัย)** รวมถึงการตรวจทานช่องโหว่แบบ **Peer Review**

---

## 1. ภาพรวมทางเทคนิค (K1 / K2 / K3)

### K1 — System Knowledge (โครงสร้างระบบและเทคโนโลยี)
- **Frontend Mobile App**: **React Native + Expo SDK 58 + TypeScript** ซึ่ง **Render เป็น Native UI Components** จริงของระบบปฏิบัติการ Android (ไม่ใช่ WebView) ทำให้ตอบสนองการสัมผัสและ Gesture ได้ลื่นไหล และสามารถสแกน QR Code เพื่อทดสอบผ่านแอป **Expo Go** บน Android ได้ทันที
- **Backend REST API**: **Node.js + Express + TypeScript** ใช้ `mysql2/promise` และ `bcryptjs` (Pure JS ทำงานบน Windows ได้โดยไม่ต้องคอมไพล์ C++ Build Tools)
- **Database**: **MariaDB 10.1.38** (จัดการผ่าน **phpMyAdmin** บนเครื่อง พอร์ต `3306`, ชื่อฐานข้อมูล `tea_cafe_db`, `utf8mb4_unicode_ci`)

### K2 — Architectural Understanding (ความเข้าใจเชิงสถาปัตยกรรมและความปลอดภัย)
- **1:1 Monorepo Feature Parity**: จับคู่ชื่อฟีเจอร์หน้าบ้าน (`frontend/src/features/<name>/`) และหลังบ้าน (`backend/src/modules/<name>/`) ตรงกันทั้ง 7 ฟีเจอร์ (`auth`, `products`, `cart`, `checkout`, `orders`, `ai_assistant`, `admin`)
- **Server-Authoritative & Financial Integrity**: เก็บและคำนวณราคาเป็นจำนวนเต็มหน่วยสตางค์ (`BIGINT`) และคำนวณราคารวม/ตัดสต็อกภายใน Database Transaction (`SELECT ... FOR UPDATE`) ที่ Backend เท่านั้น พร้อมรองรับ `Idempotency-Key`
- **Mobile Token Security**: จัดเก็บ JWT Token ผ่าน `expo-secure-store` ร่วมกับ **Android Keystore** และไม่ใช้ `AsyncStorage`

### K3 — Applied AI (การประยุกต์ใช้ AI อย่างมีกรอบความปลอดภัย)
- **AI Tea Assistant Proxy**: การเรียก AI แนะนำเมนูชาทำผ่าน Backend Proxy (`/api/ai-assistant/recommend`) เท่านั้น เพื่อปกปิด `AI_API_KEY`
- **Prompt Injection Defense & Grounding**: มีการกรองอินพุตต้องสงสัย, จำกัด Rate Limit, บันทึก Log ใน `ai_logs` และนำ `productId` ที่ AI แนะนำไปตรวจสอบในตาราง `products` จริงก่อนส่งกลับแอป

---

## 2. การเตรียมฐานข้อมูล (phpMyAdmin + MariaDB 10.1.38)

1. เปิด **phpMyAdmin** บนเครื่อง (`http://localhost/phpmyadmin`)
2. Import ไฟล์ [`database/schema.sql`](database/schema.sql) เพื่อสร้างฐานข้อมูล `tea_cafe_db` และตารางทั้ง 9 ตาราง
3. Import ไฟล์ [`database/seed.sql`](database/seed.sql) เพื่อเพิ่มหมวดหมู่ 4 หมวด, เมนูชา/คาเฟ่ 12 เมนู, ตัวเลือกเครื่องดื่ม (ร้อน/เย็น/ปั่น, ความหวาน 0-100%, ท็อปปิ้ง) และบัญชีทดสอบสำหรับ Dev

### บัญชีทดสอบ (เฉพาะ Dev เท่านั้น)
> [!WARNING]
> บัญชีด้านล่างมีไว้สำหรับทดสอบระบบในสภาพแวดล้อมการพัฒนา (Development) เท่านั้น ห้ามนำไปใช้ใน Production

| Role | Email | Password |
| :--- | :--- | :--- |
| **Customer** | `customer@teacafe.dev` | `123456789` |
| **Admin** | `admin@teacafe.dev` | `123456789` |

---

## 3. วิธีติดตั้งและรันระบบ (Local Dev + Expo Go)

### ขั้นตอนที่ 1: รัน Backend (`backend/`)
```powershell
cd backend
copy .env.example .env
# แก้ไข .env ตั้งค่า DB_PASSWORD (ถ้ามี) และเปลี่ยน JWT_SECRET ให้ปลอดภัย
npm install
npm run dev
```
เซิร์ฟเวอร์จะเปิดรับการเชื่อมต่อที่ `http://0.0.0.0:4000` (รองรับการเรียกจากมือถือในวง Wi-Fi เดียวกัน)  
ตรวจสอบความพร้อมได้ที่: `GET http://localhost:4000/api/health`

### ขั้นตอนที่ 2: รัน Frontend (`frontend/`) และสแกนผ่าน Expo Go
```powershell
cd frontend
copy .env.example .env
```
แก้ไขไฟล์ `frontend/.env` ให้ชี้ไปที่ IP เครื่องคอมพิวเตอร์ของคุณในวง Wi-Fi เดียวกับมือถือ Android (ห้ามใช้ `localhost` เพราะบนมือถือ `localhost` คือตัวมือถือเอง):
```env
EXPO_PUBLIC_API_URL=http://192.168.1.XXX:4000
```
*(หากใช้ Android Emulator สามารถใช้ `http://10.0.2.2:4000` ได้)*

จากนั้นรัน Expo Dev Server:
```powershell
npm start
```
เปิดแอป **Expo Go** บนมือถือ Android แล้วสแกน **QR Code** ที่แสดงใน Terminal

> [!NOTE]
> **นโยบายการเชื่อมต่อ HTTP (Cleartext Traffic)**: การใช้ `http://<LAN_IP>:4000` หรือ `http://10.0.2.2:4000` ใช้เฉพาะช่วงพัฒนาบน Dev เท่านั้น ห้ามตั้งค่า `usesCleartextTraffic: true` ค้างไว้ใน `frontend/app.json` สำหรับ Production (ต้องใช้ HTTPS เท่านั้น)

---

## 4. การตรวจสอบคุณภาพโค้ด (Typecheck & Unit Tests)

- **Backend**:
  ```powershell
  cd backend
  npm run typecheck
  npm test
  ```
- **Frontend**:
  ```powershell
  cd frontend
  npm run typecheck
  npm test
  ```

---

## 5. เอกสารอ้างอิงเพิ่มเติม

- กฎสถาปัตยกรรมและความปลอดภัย: [PROJECT_RULES.md](PROJECT_RULES.md)
- แผนผังไฟล์ตามฟีเจอร์: [PROJECT_MAP.md](PROJECT_MAP.md)
- โมเดลภัยคุกคามและความปลอดภัย: [SECURITY.md](SECURITY.md)
- เอกสาร API ทั้ง 7 โมดูล: [docs/api/](docs/api/)
