import rateLimit from 'express-rate-limit';

// กลุ่มทั่วไปในแอป (เมนู, หมวดหมู่, ตะกร้า, ออเดอร์, /api/auth/me)
// ตั้งโควต้าให้รองรับการสลับหน้าใช้งานจริง โดยยกเว้น /api/health
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 180 : 300,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => req.path === '/api/health',
  message: {
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'ส่งคำขอถี่เกินไป กรุณารอสักครู่แล้วลองใหม่',
    },
  },
});

// กลุ่มอ่อนไหว: เข้าสู่ระบบ, สมัครสมาชิก, เปลี่ยนรหัสผ่าน (กัน Brute-Force)
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'AUTH_RATE_LIMIT_EXCEEDED',
      message: 'ทำรายการบัญชีถี่เกินไป กรุณารอสักครู่แล้วลองใหม่',
    },
  },
});

// กลุ่มอ่อนไหว: ผู้ช่วยบาริสต้า AI (ป้องกันการถล่ม API Quota)
export const aiRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'AI_RATE_LIMIT_EXCEEDED',
      message: 'ส่งคำถามถึงบาริสต้าถี่เกินไป กรุณารอสักครู่แล้วลองใหม่',
    },
  },
});

// กลุ่มอ่อนไหว: ยืนยันคำสั่งซื้อ (Checkout)
export const checkoutRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: {
      code: 'CHECKOUT_RATE_LIMIT_EXCEEDED',
      message: 'ส่งคำสั่งซื้อถี่เกินไป กรุณารอสักครู่แล้วลองใหม่',
    },
  },
});
