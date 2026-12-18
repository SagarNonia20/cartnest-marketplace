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
-- Seed 50 Real Products across 4 Categories (Split 25/25 between Seller A & B)
-- ============================================================================
INSERT INTO products (id, seller_id, name, category, description, image, price, stock, is_active) VALUES
(1, 2, 'Apple iPhone 13 Pro (128GB, Sierra Blue)', 'Electronics', '6.1-inch Super Retina XDR ProMotion display, A15 Bionic chip, triple 12MP Pro camera system with Night mode and 5G support.', '/images/products/p01.webp', 74990.00, 12, 1),
(2, 2, 'Apple AirPods Max Wireless Headphones', 'Electronics', 'Over-ear wireless headphones with Active Noise Cancellation, Transparency mode, Spatial Audio, and anodized aluminium ear cups.', '/images/products/p02.webp', 49900.00, 15, 1),
(3, 3, 'Apple MagSafe Wireless Battery Pack', 'Electronics', 'Compact magnetic snap-on wireless power bank engineered for fast, cable-free top-ups on the move.', '/images/products/p03.webp', 7999.00, 4, 1),
(4, 2, 'Apple Watch Series 4 GPS (44mm Gold)', 'Electronics', 'Edge-to-edge Retina display smartwatch with optical heart sensor, workout tracking, and water resistance up to 50m.', '/images/products/p04.webp', 24999.00, 10, 1),
(5, 2, 'Apple MacBook Pro 14-Inch (Space Grey)', 'Electronics', '14.2-inch Liquid Retina XDR display laptop with 16GB unified memory, 512GB NVMe SSD, and all-day battery life.', '/images/products/p05.webp', 149900.00, 6, 1),
(6, 2, 'Dell XPS 13 9300 Thin & Light Laptop', 'Electronics', '13.4-inch InfinityEdge FHD+ ultrabook with CNC machined aluminium chassis, 16GB RAM, and 512GB SSD.', '/images/products/p06.webp', 94990.00, 7, 1),
(7, 3, 'Asus Zenbook Pro Dual-Screen Laptop', 'Electronics', 'Creator-grade dual-display laptop with 4K OLED main screen, ScreenPad Plus secondary touchscreen, and dedicated graphics.', '/images/products/p07.webp', 129990.00, 5, 1),
(8, 3, 'Amazon Echo Plus Smart Speaker (2nd Gen)', 'Electronics', '360-degree Dolby audio smart speaker with built-in Zigbee smart home hub and far-field voice recognition.', '/images/products/p08.webp', 8999.00, 11, 1),
(9, 3, 'Apple iPad mini (6th Gen, Starlight)', 'Electronics', '8.3-inch Liquid Retina all-screen tablet with USB-C connectivity, Touch ID, and Apple Pencil 2 support.', '/images/products/p09.webp', 46900.00, 9, 1),
(10, 2, 'Samsung Galaxy Tab S8+ (12.4-inch AMOLED)', 'Electronics', '120Hz Super AMOLED Android tablet bundled with ultra-low-latency S Pen and 10090mAh fast-charging battery.', '/images/products/p10.webp', 68999.00, 6, 1),
(11, 3, 'Samsung Galaxy S10 Smartphone (128GB)', 'Electronics', '6.1-inch Dynamic AMOLED curved display smartphone with ultrasonic fingerprint sensor and triple pro-grade rear cameras.', '/images/products/p11.webp', 34999.00, 11, 1),
(12, 2, 'Realme C35 Dual-SIM Smartphone (64GB)', 'Electronics', '6.6-inch FHD+ display, 50MP AI triple rear camera, 5000mAh battery, and sleek 8.1mm right-angle bezel.', '/images/products/p12.webp', 11499.00, 18, 1),
(13, 3, 'Oppo F19 Pro+ 5G Smartphone (128GB)', 'Electronics', 'Super AMOLED 6.43-inch 5G smartphone with 48MP AI Highlight Video camera and 50W Flash Charge.', '/images/products/p13.webp', 18990.00, 14, 1),
(14, 2, 'Apple AirPods Wireless Earbuds (2nd Gen)', 'Electronics', 'True wireless earbuds powered by H1 headphone chip with optical sensors, instant pairing, and 24-hour charging case.', '/images/products/p14.webp', 12499.00, 1, 1),
(15, 3, 'Beats Flex Wireless Neckband Earphones', 'Electronics', 'Magnetic auto-play/pause earbuds with 12-hour battery life, USB-C Fast Fuel charging, and Class 1 Bluetooth.', '/images/products/p15.webp', 4499.00, 22, 1),
(16, 3, 'Blue & Black Cotton Checkered Shirt', 'Fashion', '100% breathable brushed cotton regular-fit full-sleeve check shirt with button-down collar and chest pocket.', '/images/products/p16.webp', 1299.00, 14, 1),
(17, 3, 'Men''s Classic Tartan Plaid Flannel Shirt', 'Fashion', 'Soft woven cotton plaid shirt tailored for everyday smart-casual office and weekend wear.', '/images/products/p17.webp', 1199.00, 16, 1),
(18, 2, 'Men''s Summer Short-Sleeve Casual Shirt', 'Fashion', 'Lightweight summer-ready cotton linen blend half-sleeve shirt designed for Indian weather.', '/images/products/p18.webp', 999.00, 20, 1),
(19, 3, 'Men''s Everyday Windowpane Check Shirt', 'Fashion', 'Crisp yarn-dyed cotton check shirt with curved hem, double-stitched cuffs, and comfortable tailored cut.', '/images/products/p19.webp', 1149.00, 12, 1),
(20, 2, 'Nike Air Jordan 1 Mid Sneakers (Red/Black)', 'Fashion', 'Iconic high-top leather basketball sneakers featuring Air-Sole heel cushioning and durable rubber cupsole.', '/images/products/p20.webp', 11495.00, 8, 1),
(21, 2, 'Puma Future Rider Retro Running Trainers', 'Fashion', 'Lightweight nylon and suede casual trainers with shock-absorbing Rider Foam midsole and Federbein outsole.', '/images/products/p21.webp', 5499.00, 15, 1),
(22, 3, 'Off-White & Crimson Court Sneakers', 'Fashion', 'Cushioned low-top court sneakers with breathable perforated vamp and non-marking grip sole.', '/images/products/p22.webp', 2699.00, 19, 1),
(23, 2, 'Classic Brown Leather Strap Analog Watch', 'Fashion', 'Minimalist stainless steel dial watch paired with stitched genuine leather strap and quartz movement.', '/images/products/p23.webp', 2499.00, 13, 1),
(24, 3, 'Longines Master Collection Automatic Watch', 'Fashion', 'Swiss-inspired mechanical dress watch with sapphire crystal, silver-tone bracelet, and date window.', '/images/products/p24.webp', 28500.00, 3, 1),
(25, 3, 'Structured Blue Women''s Tote Handbag', 'Fashion', 'Spacious dual-handle handbag with zippered main compartment, inner organizer pockets, and detachable shoulder strap.', '/images/products/p25.webp', 2199.00, 11, 1),
(26, 2, 'Heshe Genuine Leather Shoulder Bag', 'Fashion', 'Supple full-grain leather crossbody tote with gunmetal hardware and reinforced everyday base.', '/images/products/p26.webp', 3299.00, 9, 1),
(27, 3, 'Ivory Minimalist Vegan Leather Backpack', 'Fashion', 'Water-resistant PU leather daypack sized for college notebooks, tablets, and daily commute essentials.', '/images/products/p27.webp', 1799.00, 17, 1),
(28, 2, 'Polarized Classic Wayfarer Sunglasses', 'Fashion', 'UV400 polarized lens sunglasses with lightweight matte acetate frame for bright Indian summers.', '/images/products/p28.webp', 899.00, 24, 1),
(29, 3, 'Multi-Speed Countertop Kitchen Blender', 'Home & Kitchen', 'High-torque countertop blender with stainless steel blades for smoothies, chutneys, purees, and spice grinding.', '/images/products/p29.webp', 3199.00, 9, 1),
(30, 3, 'Seasoned Carbon Steel Cooking Wok', 'Home & Kitchen', 'Fast-heating flat-bottom carbon steel wok compatible with gas and induction stoves for stir-fries and curries.', '/images/products/p30.webp', 1599.00, 11, 1),
(31, 2, 'Electric Immersion Hand Blender', 'Home & Kitchen', 'Ergonomic stainless steel shaft hand blender for soups, dal, lassi, and batter mixing with splash guard.', '/images/products/p31.webp', 1499.00, 14, 1),
(32, 3, '20L Solo Microwave Oven (700W)', 'Home & Kitchen', '20-litre countertop microwave with 5 power levels, defrost mode, mechanical timer, and glass turntable.', '/images/products/p32.webp', 6499.00, 6, 1),
(33, 2, 'Matte Black Insulated Steel Mug (450ml)', 'Home & Kitchen', 'Double-wall insulated metal beverage tumbler that keeps tea and coffee hot for hours without condensation.', '/images/products/p33.webp', 549.00, 3, 1),
(34, 3, 'Natural Bamboo Chopping & Prep Board', 'Home & Kitchen', 'Knife-friendly antimicrobial bamboo cutting board with easy-grip handle for vegetables, fruits, and breads.', '/images/products/p34.webp', 449.00, 25, 1),
(35, 2, 'Stainless Steel Saucepan with Glass Lid', 'Home & Kitchen', 'Heavy-gauge tri-ply base steel cooking pot with tempered glass steam-vent lid and cool-touch handles.', '/images/products/p35.webp', 1399.00, 12, 1),
(36, 3, '3-Jar Countertop Spice Rack Set', 'Home & Kitchen', 'Compact 3-jar countertop spice organizer with stainless-steel lids and carrying handle for everyday kitchen spices.', '/images/products/p36.webp', 1099.00, 15, 1),
(37, 2, 'Leak-Proof Divided Bento Lunch Box', 'Home & Kitchen', 'BPA-free multi-compartment microwave-safe tiffin box with silicone seal ring for school and office.', '/images/products/p37.webp', 699.00, 20, 1),
(38, 3, 'Nescafe Classic Instant Coffee Jar (200g)', 'Home & Kitchen', 'Rich medium-dark roast 100% pure instant coffee granules sealed in a reusable glass pantry jar.', '/images/products/p38.webp', 495.00, 28, 1),
(39, 2, 'Pure Wildflower Raw Honey Jar (500g)', 'Home & Kitchen', 'Unprocessed multiflora raw honey harvested naturally without added sugar or artificial preservatives.', '/images/products/p39.webp', 399.00, 22, 1),
(40, 3, 'Warm Linen Shade Bedside Table Lamp', 'Home & Kitchen', 'Minimalist wooden-base bedside study lamp with fabric drum shade and standard E27 LED bulb holder.', '/images/products/p40.webp', 1649.00, 10, 1),
(41, 2, 'Clean Code — Robert C. Martin', 'Books', 'Classic software engineering handbook on writing readable, maintainable, and testable code across real projects.', '/images/products/p41.jpg', 699.00, 15, 1),
(42, 3, 'JavaScript: The Good Parts — Douglas Crockford', 'Books', 'Concise guide exploring core JavaScript functions, closures, objects, and expressive language patterns.', '/images/products/p42.jpg', 549.00, 18, 1),
(43, 2, 'Learning React (2nd Edition) — O’Reilly', 'Books', 'Hands-on modern React JS guide covering JSX, functional components, hooks, routing, and state management.', '/images/products/p43.jpg', 899.00, 12, 1),
(44, 3, 'PHP and MySQL Web Development', 'Books', 'Comprehensive textbook on server-side PHP programming, MySQL database design, sessions, and secure web APIs.', '/images/products/p44.jpg', 799.00, 14, 1),
(45, 2, 'Atomic Habits — James Clear', 'Books', 'Practical framework for building small daily habits, breaking bad routines, and achieving compounding progress.', '/images/products/p45.jpg', 499.00, 30, 1),
(46, 3, 'Deep Work — Cal Newport', 'Books', 'Actionable strategies for distraction-free focus and mastering complex technical subjects in less time.', '/images/products/p46.jpg', 449.00, 25, 1),
(47, 2, 'The Pragmatic Programmer (20th Anniversary)', 'Books', 'Timeless guide for developers covering debugging, modular architecture, testing, and career craftsmanship.', '/images/products/p47.jpg', 849.00, 10, 1),
(48, 3, 'Eloquent JavaScript (3rd Edition)', 'Books', 'Beginner-to-intermediate modern introduction to JavaScript, DOM manipulation, asynchronous fetch, and Node.', '/images/products/p48.jpg', 649.00, 16, 1),
(49, 2, 'Design Patterns (Gang of Four)', 'Books', 'Foundational reference cataloging 23 reusable object-oriented software architecture patterns with examples.', '/images/products/p49.jpg', 949.00, 9, 1),
(50, 3, 'Database System Concepts — Silberschatz', 'Books', 'University textbook covering relational algebra, SQL queries, normalization, indexing, and ACID transactions.', '/images/products/p50.jpg', 999.00, 11, 1);

-- ============================================================================
-- Seed 1 Completed Historical Multi-Seller Order (CN-1001)
-- Demonstrates past order history & delivered sales metrics on initial load
-- ============================================================================
INSERT INTO orders (id, order_number, buyer_id, delivery_name, phone, address, pin_code, payment_method, subtotal, shipping_fee, total_amount) VALUES
(1, 'CN-1001', 1, 'Sagar Kumar', '9876543210', 'Block B, Ramkrishnapur Road, Barasat, Kolkata, West Bengal', '700125', 'Cash on Delivery', 51199.00, 0.00, 51199.00);

INSERT INTO order_items (order_id, product_id, seller_id, seller_name, product_name, product_image, unit_price, quantity, line_total, status) VALUES
(1, 2, 2, 'Dakshin Tech Retail', 'Apple AirPods Max Wireless Headphones', '/images/products/p02.webp', 49900.00, 1, 49900.00, 'Delivered'),
(1, 16, 3, 'Sahyadri Home & Lifestyle', 'Blue & Black Cotton Checkered Shirt', '/images/products/p16.webp', 1299.00, 1, 1299.00, 'Delivered');
