-- ============================================================================
-- Tea Cafe Seed Data (Development / Testing Only)
-- Target: MariaDB 10.1.38 (phpMyAdmin Compatible)
-- Password hashes generated with bcryptjs (cost = 10):
--   admin@teacafe.dev    / TeaAdmin123!
--   customer@teacafe.dev / TeaUser123!
-- ============================================================================

USE `tea_cafe_db`;

-- ----------------------------------------------------------------------------
-- 1. Test Accounts (DEV ONLY)
-- ----------------------------------------------------------------------------
INSERT INTO `users` (`id`, `name`, `email`, `password_hash`, `role`, `phone`, `is_active`) VALUES
(1, 'Tea Cafe Admin', 'admin@teacafe.dev', '$2a$10$3RcNLpaS7oB4cgdoKjT2CeKxva9BZm9lY46Ad.Cb7z1tgIhp4lZ3u', 'admin', '0810000001', 1),
(2, 'Nicha Tea Lover', 'customer@teacafe.dev', '$2a$10$Bdw.XVUzraL5RTSmhAujCuS8tFr80ySjcdpPW/YyBTccGayDq9DyO', 'customer', '0890001111', 1)
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`),
  `password_hash` = VALUES(`password_hash`),
  `role` = VALUES(`role`),
  `is_active` = VALUES(`is_active`);

-- ----------------------------------------------------------------------------
-- 2. Categories (4 หมวดหมู่ >= 3 ตามข้อกำหนด)
-- ----------------------------------------------------------------------------
INSERT INTO `categories` (`id`, `name`, `slug`, `description`, `sort_order`, `is_active`) VALUES
(1, 'ชาเขียวมัทฉะ & ชาญี่ปุ่น', 'matcha-japanese-tea', 'มัทฉะเกรดพิธีชงชา โฮจิฉะคั่วหอม และเก็นไมฉะจากญี่ปุ่น', 1, 1),
(2, 'ชาไทย & ชานมซิกเนเจอร์', 'thai-milk-tea', 'ชาไทยสูตรเข้มข้น ชาไต้หวัน และชานมบราวน์ชูการ์', 2, 1),
(3, 'ชาผลไม้ & ชาใสเพื่อสุขภาพ', 'fruit-herbal-tea', 'ชาอู่หลงและชาดอกไม้ผสมผลไม้สด ให้ความสดชื่น', 3, 1),
(4, 'กาแฟสเปเชียลตี้ & ฟิวชั่น', 'specialty-coffee', 'กาแฟคั่วกลางผสานกลิ่นชาและน้ำผลไม้', 4, 1)
ON DUPLICATE KEY UPDATE
  `name` = VALUES(`name`),
  `description` = VALUES(`description`),
  `sort_order` = VALUES(`sort_order`),
  `is_active` = VALUES(`is_active`);

-- ----------------------------------------------------------------------------
-- 3. Products (12 เมนู >= 10 เมนู, ราคาเป็นหน่วยสตางค์)
-- ----------------------------------------------------------------------------
INSERT INTO `products` (`id`, `category_id`, `name`, `slug`, `description`, `tea_profile`, `image_url`, `base_price_satang`, `stock_qty`, `is_available`) VALUES
(1, 1, 'Uji Matcha Latte', 'uji-matcha-latte', 'มัทฉะแท้จากเมืองอุจิ เกรดพิธีชงชา ตีสดแก้วต่อแก้วกับนมสดหอมมัน', 'อูมามิ เข้มข้น นุ่มละมุน คาเฟอีนปานกลาง', 'https://images.unsplash.com/photo-1515823064-d6e0c04616a7?auto=format&fit=crop&w=600&q=80', 8500, 50, 1),
(2, 1, 'Kyoto Hojicha Latte', 'kyoto-hojicha-latte', 'ชาเขียวคั่วเกียวโต กลิ่นคั่วหอมอบอุ่น ดื่มง่ายสบายท้อง', 'หอมกลิ่นคั่ว นุ่มนวล คาเฟอีนต่ำ', 'https://images.unsplash.com/photo-1544787219-7f47ccb76574?auto=format&fit=crop&w=600&q=80', 8000, 45, 1),
(3, 1, 'Genmaicha Cream Cheese', 'genmaicha-cream-cheese', 'ชาเขียวข้าวคั่วญี่ปุ่นหอมละมุน ท็อปด้วยฟองครีมชีสเค็มมัน', 'หอมข้าวคั่ว กลมกล่อม หวานมัน', 'https://images.unsplash.com/photo-1563805042-7684c019e1cb?auto=format&fit=crop&w=600&q=80', 9000, 35, 1),
(4, 2, 'Classic Thai Milk Tea', 'classic-thai-milk-tea', 'ชาไทยใบชาสูตรโบราณชงสด หอมเครื่องเทศและนมข้นสูตรเฉพาะของร้าน', 'หอมเข้มชาไทย หวานมัน กลมกล่อม', 'https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=600&q=80', 6000, 80, 1),
(5, 2, 'Taiwanese Oolong Milk Tea', 'taiwanese-oolong-milk-tea', 'ชานมอู่หลงคั่วจากไต้หวัน หอมใบชาลึกและละมุนลิ้น', 'หอมใบชาคั่ว ไม่เลี่ยน คาเฟอีนปานกลาง', 'https://images.unsplash.com/photo-1558857563-b371033873b8?auto=format&fit=crop&w=600&q=80', 7000, 60, 1),
(6, 2, 'Brown Sugar Earl Grey Milk', 'brown-sugar-earl-grey-milk', 'ชาเอิร์ลเกรย์หอมกลิ่นเบอร์กาม็อท ผสานซอสบราวน์ชูการ์เคี่ยวสด', 'หอมเบอร์กาม็อท หวานคาราเมล', 'https://images.unsplash.com/photo-1571934811356-5cc061b6821f?auto=format&fit=crop&w=600&q=80', 7500, 55, 1),
(7, 3, 'Jasmine Green Tea', 'jasmine-green-tea', 'ชาเขียวอบดอกมะลิแท้ ไร้ไขมัน ให้ความสดชื่นและผ่อนคลาย', 'หอมดอกมะลิ เบาสบาย สดชื่น ไม่เลี่ยน', 'https://images.unsplash.com/photo-1627435601361-ec25f5b1d0e5?auto=format&fit=crop&w=600&q=80', 5500, 70, 1),
(8, 3, 'White Peach Oolong Tea', 'white-peach-oolong-tea', 'ชาอู่หลงหอมหมื่นลี้ผสมเนื้อพีชขาว หวานอมเปรี้ยวสดชื่น', 'ฟรุตตี้ หอมพีช สดชื่น ไลท์บอดี้', 'https://images.unsplash.com/photo-1499638673689-79a0b5115d87?auto=format&fit=crop&w=600&q=80', 7000, 65, 1),
(9, 3, 'Yuzu Honey Chamomile', 'yuzu-honey-chamomile', 'ชาดอกคาโมมายล์ผสานน้ำส้มยูซุแท้และน้ำผึ้งป่า ไม่มีคาเฟอีน', 'ไร้คาเฟอีน เปรี้ยวอมหวาน หอมยูซุ ผ่อนคลาย', 'https://images.unsplash.com/photo-1513558161293-cdaf765ed2fd?auto=format&fit=crop&w=600&q=80', 7500, 40, 1),
(10, 3, 'Lychee Rose Black Tea', 'lychee-rose-black-tea', 'ชาดำอัสสัมกลิ่นกุหลาบผสมลิ้นจี่ หอมหวานละมุนดับกระหาย', 'หอมกุหลาบและลิ้นจี่ สดชื่น', 'https://images.unsplash.com/photo-1544145945-f90425340c7e?auto=format&fit=crop&w=600&q=80', 6500, 50, 1),
(11, 4, 'Matcha Espresso Fusion', 'matcha-espresso-fusion', 'ช็อตเอสเปรสโซ่คั่วกลางราดบน Uji Matcha Latte แยกชั้นสวยงาม', 'เข้มข้น 2 มิติ คาเฟอีนสูง สดชื่นตื่นตัว', 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=600&q=80', 9500, 40, 1),
(12, 4, 'Honey Yuzu Americano', 'honey-yuzu-americano', 'อเมริกาโน่คั่วกลางผสมยูซุและน้ำผึ้ง ให้ความสดชื่นสไตล์คาเฟ่', 'เปรี้ยวสดชื่น หอมกาแฟคั่วกลาง', 'https://images.unsplash.com/photo-1509042239860-f550ce710b93?auto=format&fit=crop&w=600&q=80', 8500, 45, 1)
ON DUPLICATE KEY UPDATE
  `category_id` = VALUES(`category_id`),
  `name` = VALUES(`name`),
  `description` = VALUES(`description`),
  `tea_profile` = VALUES(`tea_profile`),
  `image_url` = VALUES(`image_url`),
  `base_price_satang` = VALUES(`base_price_satang`),
  `stock_qty` = VALUES(`stock_qty`),
  `is_available` = VALUES(`is_available`);

-- ----------------------------------------------------------------------------
-- 4. Product Options (ร้อน/เย็น/ปั่น, หวาน 0-100%, ท็อปปิ้ง)
-- ล้างเฉพาะตาราง option เพื่อไม่ให้ซ้ำเมื่อรัน seed ซ้ำใน Dev
-- ----------------------------------------------------------------------------
DELETE FROM `product_options`;

-- 4.1 Temperature options (ร้อน +0, เย็น +5.00 บาท, ปั่น +15.00 บาท)
INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'temperature', 'ร้อน', 0, 0, 1, 1 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'temperature', 'เย็น', 500, 1, 1, 2 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'temperature', 'ปั่น', 1500, 0, 1, 3 FROM `products`;

-- 4.2 Sweetness options (0%, 25%, 50%, 75%, 100%)
INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'sweetness', '0% (ไม่หวาน)', 0, 0, 1, 1 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'sweetness', '25% (หวานน้อยมาก)', 0, 0, 1, 2 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'sweetness', '50% (หวานน้อย)', 0, 1, 1, 3 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'sweetness', '75% (หวานพอดี)', 0, 0, 1, 4 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'sweetness', '100% (หวานปกติ)', 0, 0, 1, 5 FROM `products`;

-- 4.3 Topping options
INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'topping', 'ไข่มุกบราวน์ชูการ์', 1500, 0, 1, 1 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'topping', 'บุกใสแคลอรีต่ำ', 1500, 0, 1, 2 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'topping', 'วิปครีมชีส', 2000, 0, 1, 3 FROM `products`;

INSERT INTO `product_options` (`product_id`, `option_group`, `option_name`, `extra_price_satang`, `is_default`, `is_available`, `sort_order`)
SELECT `id`, 'topping', 'เฉาก๊วยนุ่ม', 1000, 0, 1, 4 FROM `products`;
