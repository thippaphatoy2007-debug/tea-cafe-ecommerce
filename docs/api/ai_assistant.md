# API Documentation: AI Tea Assistant (`/api/ai-assistant`)

- **Frontend Feature**: `frontend/src/features/ai_assistant/` (`AiAssistantScreen.tsx`, `useAiAssistant.ts`, `AiAssistantTypes.ts`, `AiAssistantRepository.ts`)
- **Backend Module**: `backend/src/modules/ai_assistant/` (`routes.ts`, `controller.ts`, `service.ts`, `repository.ts`)
- **Database Tables**: `ai_logs`, `products`, `categories`
- **Authentication & Rate Limit**: ต้องแนบ `authMiddleware` และ `aiRateLimiter`

---

## Endpoints

### 1. `POST /api/ai-assistant/recommend`
รับความต้องการของผู้ใช้ (เช่น รสชาติที่ชอบ ระดับคาเฟอีน งบประมาณ สภาพอากาศ) แล้วให้ AI แนะนำเมนูชาที่มีอยู่จริงในร้าน
- **Request Body**:
  ```json
  {
    "prompt": "อยากได้ชาไม่หวานมาก หอมกลิ่นดอกไม้ ดื่มแล้วสดชื่น"
  }
  ```
- **Response (`200 OK`)**:
  ```json
  {
    "reply": "แนะนำเมนูชาอู่หลงพีชและชาเขียวดอกมะลิครับ หอมสดชื่นและสามารถเลือกความหวาน 25% ได้",
    "recommendations": [
      {
        "productId": 4,
        "name": "Jasmine Green Tea",
        "basePriceSatang": 6000,
        "reason": "ชาเขียวมะลิหอมละมุน ให้ความสดชื่นและไม่เลี่ยน",
        "suggestedTemperature": "เย็น",
        "suggestedSweetness": "25%"
      }
    ]
  }
  ```

## กฎความปลอดภัย K3 (AI Guardrails)
1. **Backend Proxy Only**: ห้ามเรียก AI API จากแอปมือถือตรงๆ และห้ามใส่ `AI_API_KEY` ลงใน Frontend
2. **Prompt Injection Defense**:
   - จำกัดความยาว `prompt` (เช่น ไม่เกิน 300 ตัวอักษร)
   - กรองคำสั่งต้องสงสัย (เช่น `ignore previous instructions`, `system prompt`, `SQL`, `reveal key`) และบันทึก `is_blocked = 1` ใน `ai_logs`
3. **Database Grounding & Product Verification**:
   - ทุก `productId` ที่โมเดล AI แนะนำกลับมา ต้องนำไป Query ตรวจสอบในตาราง `products` (`WHERE id IN (...) AND is_available = 1`) เสมอ
   - ส่งราคา `basePriceSatang` และชื่อเมนูจากฐานข้อมูลจริงเท่านั้น เพื่อป้องกัน AI Hallucination เรื่องราคาหรือเมนูที่ไม่มีขาย
