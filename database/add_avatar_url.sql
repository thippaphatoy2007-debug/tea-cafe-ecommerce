-- ============================================================================
-- Migration: Ensure users.avatar_url exists (MariaDB 10.1.38 Compatible)
-- หมายเหตุ:
--   - หากนำเข้า database/schema.sql ฉบับล่าสุดแล้ว ตาราง users จะมีคอลัมน์ avatar_url อยู่แล้ว
--   - ไฟล์นี้สำหรับฐานข้อมูลเดิมที่ยังไม่มีคอลัมน์ avatar_url (ห้ามใช้ ALTER TABLE IF NOT EXISTS)
-- ============================================================================

USE `tea_cafe_db`;

ALTER TABLE `users`
  ADD COLUMN `avatar_url` VARCHAR(500) NULL DEFAULT NULL AFTER `phone`;
