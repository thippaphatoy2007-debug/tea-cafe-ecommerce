-- ============================================================================
-- Migration: Ensure products.image_url exists (MariaDB 10.1.38 Compatible)
-- หมายเหตุ:
--   - หากนำเข้า database/schema.sql ฉบับล่าสุดแล้ว ตาราง products จะมีคอลัมน์ image_url อยู่แล้ว
--   - ไฟล์นี้สำหรับฐานข้อมูลเดิมที่ยังไม่มีคอลัมน์ image_url (ห้ามใช้ ALTER TABLE IF NOT EXISTS)
-- ============================================================================

USE `tea_cafe_db`;

ALTER TABLE `products`
  ADD COLUMN `image_url` VARCHAR(500) NULL DEFAULT NULL AFTER `tea_profile`;
