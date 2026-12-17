# SECURITY.md — Threat Model & Security Architecture (Tea Cafe)

เอกสารนี้สรุปโมเดลภัยคุกคาม (Threat Model), มาตรการป้องกันเชิงสถาปัตยกรรม และข้อจำกัดที่ทราบสำหรับ **Tea Cafe** เพื่อรองรับการตรวจทานแบบ Peer Review

---

## 1. การจัดเก็บ Token ฝั่งมือถือ (`expo-secure-store` + Android Keystore)

- แอปพลิเคชันเก็บ JWT Token ผ่าน `expo-secure-store` ใน `frontend/src/core/secureStorage.ts` **เท่านั้น** (ห้ามใช้ `AsyncStorage` ซึ่งเก็บข้อมูลเป็น Plaintext SQLite/JSON)
- **กลไกการทำงานบน Android**:
  - `expo-secure-store` ใช้ระบบ **Android Keystore** เพื่อสร้างและจัดเก็บคีย์เข้ารหัสแบบฮาร์ดแวร์/TEE (Trusted Execution Environment) เมื่ออุปกรณ์รองรับ
  - ข้อมูล Token จะถูกเข้ารหัสแบบ **AES-256-GCM** ก่อนบันทึกลงใน `SharedPreferences` ของแอป ทำให้แอปอื่นหรือการดึงไฟล์สำรองข้อมูลทั่วไปไม่สามารถอ่านค่า JWT ได้โดยตรง
  - เมื่อผู้ใช้ล็อกเอาต์หรือ Token หมดอายุ ระบบจะลบ Key ออกจาก SecureStore ทันที

---

## 2. Threat Model (STRIDE / OWASP API & Mobile Top Risks)

| ภัยคุกคาม / ช่องโหว่ | ความเสี่ยง | มาตรการป้องกันในระบบ |
| :--- | :--- | :--- |
| **Price Tampering / Stock Bypass** | ผู้โจมตีแก้ไข JSON ส่ง `totalPrice: 1` หรือสั่งซื้อเกินสต็อก | **Server-Authoritative Checkout**: Backend คำนวณราคาจาก `products.base_price_satang` + `product_options.extra_price_satang` และล็อกแถวด้วย `SELECT ... FOR UPDATE` ภายใน Database Transaction เท่านั้น |
| **Duplicate Order (Race Condition)** | ยิงคำสั่งซื้อซ้ำพร้อมกันหลาย Request เพื่อตัดสต็อกผิดพลาดหรือสั่งซ้ำ | ใช้ Transaction Isolation + ตาราง `idempotency_keys` (`UNIQUE (user_id, idempotency_key)`) คืนผลลัพธ์เดิมเมื่อได้รับ Key ซ้ำ |
| **SQL Injection** | ฉีดคำสั่ง SQL ผ่านช่องค้นหาหรือพารามิเตอร์ | ใช้ `mysql2/promise` แบบ **Parameterized Query (`?`) 100%** ในทุก `repository.ts` |
| **Broken Authentication / Credential Stuffing** | ขโมยรหัสผ่านหรือสุ่มเดารหัสผ่าน | Hash รหัสผ่านด้วย `bcryptjs` (cost >= 10), บังคับใช้ Rate Limiter ที่ Route `/api/auth/*`, ไม่ส่ง `password_hash` กลับใน API |
| **Broken Object Level Authorization (BOLA/IDOR)** | ผู้ใช้ A แอบดูหรือยกเลิกออเดอร์ของ ผู้ใช้ B | ทุก Query ใน `cart` และ `orders` ต้องกรองด้วย `WHERE user_id = ?` จาก `req.user.id` ใน JWT เท่านั้น (ยกเว้น Admin ที่ผ่าน `roleMiddleware`) |
| **AI Prompt Injection & Hallucination** | ผู้ใช้หลอกให้ AI เปิดเผย System Prompt หรือแนะนำสินค้าไม่มีอยู่จริง/ราคาปลอม | AI Proxy อยู่ที่ Backend เท่านั้น, มีตัวกรอง Prompt Injection Patterns, จำกัด Rate Limit, และตรวจสอบ `productId` ที่ AI คืนค่าเทียบกับตาราง `products` จริงเสมอ |
| **Information Disclosure** | แอปแสดง Stack Trace หรือโครงสร้างตาราง SQL เมื่อเกิด Error | `errorHandler.ts` คืนข้อความ Error มาตรฐานแบบ Generic และ Log รายละเอียดไว้ฝั่ง Server เท่านั้น |
| **Cleartext Network Sniffing** | ดักจับข้อมูล JWT ระหว่างมือถือกับ API บนเครือข่ายสาธารณะ | Production ต้องใช้ **HTTPS (TLS 1.2+)** เท่านั้น และห้ามตั้งค่า `usesCleartextTraffic: true` ใน `frontend/app.json` |

---

## 3. ข้อจำกัดที่ทราบ (Known Limitations)

1. **การทดสอบช่วง Dev ผ่าน HTTP (LAN IP / `10.0.2.2`)**:
   - ในระหว่างพัฒนาบนเครื่อง (Localhost + Expo Go ผ่าน Wi-Fi วงเดียวกัน) แอปจะเชื่อมต่อ Backend ผ่าน HTTP ของ LAN IP ชั่วคราว (`EXPO_PUBLIC_API_URL=http://<LAN_IP>:4000`) ซึ่งไม่ได้เข้ารหัส TLS ระหว่างเครื่องทดสอบ
   - ในสภาพแวดล้อม Production ต้องวาง Reverse Proxy (เช่น Nginx / Cloudflare) ที่เปิด HTTPS พร้อมใบรับรอง TLS ที่ถูกต้อง
2. **In-Memory Rate Limiter**:
   - Rate Limiter เริ่มต้นทำงานในหน่วยความจำของ Node.js Process เดียว หากขยายระบบเป็นหลาย Instance ต้องเปลี่ยนไปใช้ Redis Store ร่วมกัน
3. **ข้อจำกัดของ AI Guardrails**:
   - การตรวจจับ Prompt Injection แบบ Rule-based / Sanitization ช่วยลดความเสี่ยงได้ในระดับหนึ่ง แต่ไม่สามารถรับประกันการป้องกัน Jailbreak รูปแบบใหม่ได้ 100% ระบบจึงบังคับใช้ **Deterministic Output Validation** (ตรวจ `productId` และดึงราคาจริงจาก DB เสมอ) เพื่อไม่ให้กระทบความถูกต้องทางการเงิน
4. **บัญชีทดสอบใน `database/seed.sql`**:
   - บัญชี Customer และ Admin ใน `seed.sql` มีไว้สำหรับทดสอบใน Dev เท่านั้น ห้ามนำข้อมูล Seed นี้ขึ้นใช้งานจริงบน Production โดยไม่เปลี่ยนรหัสผ่าน
