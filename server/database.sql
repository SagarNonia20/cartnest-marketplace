-- CartNest MySQL Database Setup Script
-- Compatible with MySQL 5.7+ / MySQL 8.0+ / MariaDB (XAMPP)

CREATE DATABASE IF NOT EXISTS cartnest_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE cartnest_db;

-- Reset tables cleanly when re-importing for fresh demo
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS order_items;
DROP TABLE IF EXISTS orders;
DROP TABLE IF EXISTS cart_items;
DROP TABLE IF EXISTS products;
DROP TABLE IF EXISTS users;
SET FOREIGN_KEY_CHECKS = 1;

-- 1. Users (Buyers and Sellers)
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('buyer', 'seller') NOT NULL DEFAULT 'buyer',
  shop_name VARCHAR(120) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Products (Connected to Sellers via seller_id)
CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  seller_id INT NOT NULL,
  name VARCHAR(180) NOT NULL,
  category VARCHAR(80) NOT NULL,
  description TEXT NOT NULL,
  image VARCHAR(255) NOT NULL,
  price DECIMAL(10, 2) NOT NULL,
  stock INT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_products_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Persistent Buyer Cart Items
CREATE TABLE cart_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  buyer_id INT NOT NULL,
  product_id INT NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_buyer_product (buyer_id, product_id),
  CONSTRAINT fk_cart_buyer FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_cart_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Orders (Buyer Delivery Header)
CREATE TABLE orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_number VARCHAR(30) NOT NULL UNIQUE,
  buyer_id INT NOT NULL,
  delivery_name VARCHAR(120) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  address TEXT NOT NULL,
  pin_code VARCHAR(6) NOT NULL,
  payment_method VARCHAR(50) NOT NULL DEFAULT 'Cash on Delivery',
  subtotal DECIMAL(10, 2) NOT NULL,
  shipping_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(10, 2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_buyer FOREIGN KEY (buyer_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Order Items (Multi-seller order portions + historical snapshots)
CREATE TABLE order_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id INT NOT NULL,
  product_id INT NULL,
  seller_id INT NOT NULL,
  seller_name VARCHAR(120) NOT NULL,
  product_name VARCHAR(180) NOT NULL,
  product_image VARCHAR(255) NOT NULL,
  unit_price DECIMAL(10, 2) NOT NULL,
  quantity INT NOT NULL,
  line_total DECIMAL(10, 2) NOT NULL,
  status ENUM('Placed', 'Packed', 'Shipped', 'Delivered') NOT NULL DEFAULT 'Placed',
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL,
  CONSTRAINT fk_order_items_seller FOREIGN KEY (seller_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- Seed Demo Accounts (Passwords hashed using PHP bcrypt $2y$10$...)
--   Buyer:    buyer@cartnest.in   / Buyer@123
--   Seller A: seller1@cartnest.in / Seller@123  (Dakshin Tech Retail)
--   Seller B: seller2@cartnest.in / Seller@123  (Sahyadri Home & Lifestyle)
-- ============================================================================
INSERT INTO users (id, name, email, password_hash, role, shop_name) VALUES
(1, 'Sagar Kumar', 'buyer@cartnest.in', '$2y$10$.O/rpKkN26e0MqkUAF2wuu0LaFWYUFlssClOnXIaYspuF1xdM7PM2', 'buyer', NULL),
(2, 'Arjun Nair', 'seller1@cartnest.in', '$2y$10$v3fmQV3Ef/lKJEIjR5E19usEkFx.kTieF3hJkXBaYiigA3WSOb37e', 'seller', 'Dakshin Tech Retail'),
(3, 'Meera Deshmukh', 'seller2@cartnest.in', '$2y$10$mNN5C.r8GxKBSntxInYb7.tP.I5QP5Km47JFL9638VMZGcqAvzs8K', 'seller', 'Sahyadri Home & Lifestyle');

-- ============================================================================
-- Seed 14 Products across 4 Categories (Split between Seller A & Seller B)
-- ============================================================================
INSERT INTO products (id, seller_id, name, category, description, image, price, stock, is_active) VALUES
(1, 2, 'AstraPhone Nova 5G (128GB)', 'Electronics', '6.7-inch 120Hz AMOLED display, 50MP OIS camera, 5000mAh battery and 67W fast charging.', '/images/p1.svg', 18999.00, 12, 1),
(2, 2, 'SonicWave ANC Wireless Headphones', 'Electronics', '45dB Active Noise Cancellation, 60-hour battery life and dual-device Bluetooth 5.3.', '/images/p3.svg', 4499.00, 15, 1),
(3, 3, 'VoltCore 20000mAh 65W Power Bank', 'Electronics', 'High-capacity USB-C fast charging power bank suitable for phones and laptops.', '/images/p6.svg', 1999.00, 4, 1),
(4, 2, 'ChronoFit AMOLED Smartwatch', 'Electronics', '1.43-inch AMOLED display with Bluetooth calling, SpO2 tracking and 7-day battery.', '/images/p5.svg', 2499.00, 10, 1),

(5, 3, 'IndiWeave Pure Linen Kurta', 'Fashion', 'Breathable 100% handloom linen mandarin-collar kurta tailored for Indian weather.', '/images/p7.svg', 1299.00, 14, 1),
(6, 2, 'StrideMax Carbon Running Shoes', 'Fashion', 'Lightweight engineered mesh upper with responsive cushioned sole for daily runs.', '/images/p8.svg', 3299.00, 8, 1),
(7, 3, 'Aether Quick-Dry Track Pants', 'Fashion', '4-way stretch breathable athletic track pants with dual zippered pockets.', '/images/p9.svg', 699.00, 20, 1),

(8, 3, 'SuryaChef 750W Copper Mixer Grinder', 'Home & Kitchen', 'Heavy-duty 750W copper motor mixer grinder with 3 stainless steel jars.', '/images/p10.svg', 3199.00, 9, 1),
(9, 3, 'LohaCast Pre-Seasoned Cast Iron Kadai', 'Home & Kitchen', '26cm heirloom pre-seasoned cast iron kadai ready for everyday Indian cooking.', '/images/p11.svg', 1399.00, 11, 1),
(10, 2, 'CopperCraft Hammered Water Bottle (1L)', 'Home & Kitchen', 'Joint-free pure copper water bottle with leak-proof cap for home and travel.', '/images/p12.svg', 549.00, 3, 1),
(11, 3, 'CoorgRoast Estate Filter Coffee (250g)', 'Home & Kitchen', 'Single-estate Arabica medium roast filter coffee powder from Coorg.', '/images/p14.svg', 369.00, 18, 1),

(12, 2, 'Full-Stack Web Dev Guide (React & PHP)', 'Books', 'Beginner-friendly Indian edition covering React JS, REST APIs, PHP and MySQL.', '/images/p15.svg', 599.00, 15, 1),
(13, 3, 'A5 Dotted Study Notebook (240 Pages)', 'Books', '120 GSM thick paper hardbound notebook ideal for semester notes and sketches.', '/images/p16.svg', 299.00, 25, 1),
(14, 2, 'AeroBook Sleeve & Desk Mat Combo', 'Books', 'Water-resistant 14-inch laptop sleeve paired with an anti-slip vegan leather desk mat.', '/images/p4.svg', 899.00, 1, 1);

-- ============================================================================
-- Seed 1 Completed Historical Multi-Seller Order (CN-1001)
-- Demonstrates past order history & delivered sales metrics on initial load
-- ============================================================================
INSERT INTO orders (id, order_number, buyer_id, delivery_name, phone, address, pin_code, payment_method, subtotal, shipping_fee, total_amount) VALUES
(1, 'CN-1001', 1, 'Sagar Kumar', '9876543210', 'Block B, Ramkrishnapur Road, Barasat, Kolkata, West Bengal', '700125', 'Cash on Delivery', 5798.00, 0.00, 5798.00);

INSERT INTO order_items (order_id, product_id, seller_id, seller_name, product_name, product_image, unit_price, quantity, line_total, status) VALUES
(1, 2, 2, 'Dakshin Tech Retail', 'SonicWave ANC Wireless Headphones', '/images/p3.svg', 4499.00, 1, 4499.00, 'Delivered'),
(1, 5, 3, 'Sahyadri Home & Lifestyle', 'IndiWeave Pure Linen Kurta', '/images/p7.svg', 1299.00, 1, 1299.00, 'Delivered');
