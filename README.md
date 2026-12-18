# CartNest — Indian Multi-Seller E-Commerce Store

**CartNest** is a full-stack Indian multi-seller e-commerce store built with **React JS**, **React Router**, **Vite**, **PHP (MySQLi)**, and **MySQL**.

- **Frontend:** React JS, JavaScript, JSX, HTML, plain CSS, React Router, Vite, and npm
- **Backend:** PHP with MySQLi (prepared statements, PHP sessions, `password_hash()` / `password_verify()`, MySQL transactions)
- **Database:** MySQL (`cartnest_db`)
- **Communication:** `fetch()`, HTTP methods (`GET`, `POST`, `PUT`, `DELETE`), and JSON
- **Payment Mode:** Cash on Delivery (COD) for complete local checkout and order tracking

Buyers and Sellers connect to the **same MySQL products, inventory, and orders** through separate interfaces.

---

## Project Folder Structure

| Folder / File | Purpose |
|---|---|
| `client/` | React + Vite frontend project (`package.json`, `vite.config.js`, `index.html`). |
| `client/public/images/products/` | 50 local real product images (`p01.webp` – `p50.jpg`) served by Vite. |
| `client/src/api/api.js` | `fetch()` API helpers (`GET`, `POST`, `PUT`, `DELETE`) with JSON parsing and session cookies. |
| `client/src/components/` | Reusable React components (`Navbar`, `ProductCard`, `CartItem`, `SellerLayout`, `ProtectedRoute`, `StatusMessage`, `Footer`). |
| `client/src/pages/` | Buyer pages (`HomePage`, `ProductsPage`, `ProductDetailPage`, `CartPage`, `CheckoutPage`, `OrdersPage`, `LoginPage`, `RegisterPage`). |
| `client/src/pages/seller/` | Nested Seller Portal pages (`SellerDashboardPage`, `SellerProductsPage`, `SellerOrdersPage`). |
| `client/src/styles/` | Plain external CSS stylesheets (`global.css`, `layout.css`, `storefront.css`, `seller.css`). |
| `client/src/utils/format.js` | Indian Rupee formatting (`formatINR`), Indian date formatting, categories, and order stages. |
| `server/` | PHP backend root. |
| `server/database.sql` | MySQL schema (`users`, `products`, `cart_items`, `orders`, `order_items`) plus 2 sellers, 1 buyer, 50 products across 4 categories, and 1 sample order (`CN-1001`). |
| `server/config/db.php` | MySQLi database connection, PHP session bootstrap, CORS/JSON helpers, and role guards. |
| `server/api/` | PHP REST endpoints: `auth.php`, `products.php`, `cart.php`, `orders.php`, and `seller.php`. |

---

## Windows Setup Instructions (Step-by-Step)

> **PowerShell Tip:** If `npm` is blocked by Windows PowerShell Execution Policy, use `npm.cmd` (shown below).

### 1. Install Prerequisites
1. **Node.js (LTS)** — provides `node` and `npm`.
2. **PHP 8.3 + MySQL 8.4 / MariaDB** — either:
   - **Standalone on this PC (`winget`):** `PHP.PHP.8.3` (`php` with `mysqli` enabled) and `Oracle.MySQL` 8.4 (`C:\Program Files\MySQL\MySQL Server 8.4\bin`, data directory `C:\Users\sagar\cartnest-mysql`), **or**
   - **XAMPP for Windows** (`C:\xampp`) — provides **MySQL** and **PHP** (`C:\xampp\php\php.exe`).

### 2. Import the MySQL Database (`server/database.sql`)
- **Using standalone MySQL 8.4 (this PC):**
  Start MySQL in Terminal 0:
  ```powershell
  & "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysqld.exe" "--no-defaults" "--basedir=C:\Program Files\MySQL\MySQL Server 8.4" "--datadir=C:\Users\sagar\cartnest-mysql" "--port=3306" "--bind-address=127.0.0.1" "--console"
  ```
  Import `server/database.sql` in another terminal:
  ```powershell
  Get-Content "D:\Web Dev\Frontend\fullstack project\server\database.sql" -Raw | & "C:\Program Files\MySQL\MySQL Server 8.4\bin\mysql.exe" -h 127.0.0.1 -P 3306 -u root --skip-password
  ```
- **Using XAMPP (another Windows PC):**
  1. Open **XAMPP Control Panel** and click **Start** on **Apache** and **MySQL**.
  2. Open **phpMyAdmin** at `http://localhost/phpmyadmin`, click **Import** → **Choose File** → select `server/database.sql` → click **Import**.
- Confirm `cartnest_db` contains 5 tables (`users`, `products`, `cart_items`, `orders`, `order_items`) with 3 users and 50 products.

### 3. Install Frontend Packages
Open PowerShell inside `client/` and run:
```powershell
cd "D:\Web Dev\Frontend\fullstack project\client"
npm.cmd install
```

### 4. Start the PHP Backend Server
Open **Terminal 1** in the project root folder and run:
```powershell
cd "D:\Web Dev\Frontend\fullstack project"
php -S 127.0.0.1:8000 -t server
```
*(If using XAMPP without `php` in PATH, run `& "C:\xampp\php\php.exe" -S 127.0.0.1:8000 -t server`.)*

### 5. Start the React + Vite Frontend Server
Open **Terminal 2** and run:
```powershell
cd "D:\Web Dev\Frontend\fullstack project\client"
npm.cmd run dev
```
*(Vite proxies `/api/*` requests automatically to `http://127.0.0.1:8000` so PHP session cookies work cleanly on `localhost`.)*

### 6. Local URLs & Demo Login Details

| Service | Local URL |
|---|---|
| **CartNest Storefront & Seller Portal** | `http://localhost:5178` |
| **PHP API Backend** | `http://127.0.0.1:8000/api/products.php` |
| **phpMyAdmin (MySQL)** | `http://localhost/phpmyadmin` |

| Account Role | Email | Password | Shop Name |
|---|---|---|---|
| **Buyer** | `buyer@cartnest.in` | `Buyer@123` | — |
| **Seller A** | `seller1@cartnest.in` | `Seller@123` | Dakshin Tech Retail |
| **Seller B** | `seller2@cartnest.in` | `Seller@123` | Sahyadri Home & Lifestyle |

*(You can also click the quick-fill buttons on `http://localhost:5178/login`.)*

---

## Key Features

- **Buyer Storefront (`/`, `/products`, `/products/:id`):** Browse products in a responsive grid, search by name, filter by category and price range, sort by price, and view full product details with seller name and live stock.
- **Persistent Multi-Seller Cart (`/cart`):** Add items from multiple sellers to one cart, adjust quantities or remove items, view line totals and final amount in ₹, and persist cart items across refreshes.
- **Cash on Delivery Checkout (`/checkout`):** Controlled delivery form with 10-digit Indian mobile and 6-digit PIN code validation, final order summary, and atomic MySQL transaction that deducts stock safely under concurrent requests.
- **Order Tracking (`/orders`):** Displays the placed order number, prices paid, and per-seller delivery status (`Placed` → `Packed` → `Shipped` → `Delivered`). Historical order details remain intact even if a seller updates a price or removes a product.
- **Seller Central (`/seller`, `/seller/products`, `/seller/orders`):** Shows live MySQL dashboard totals (active listings, low-stock items, pending orders, delivered sales in ₹), full CRUD on the seller's own listings, and order fulfilment scoped strictly to that seller's items.

---

## Build Milestones & Verification Checklist

| Milestone | Scope Built | Simple Check |
|---|---|---|
| **1. Product Catalogue** | MySQL `products` + `users`, `GET /api/products.php`, `HomePage`, `ProductsPage`, `ProductCard`, `/products/:id` | Open `http://localhost:5178/products`, filter by category `Electronics` and sort `Price: Low to High`, then click a product to verify `/products/:id` displays `₹` price, seller name, and stock. |
| **2. Seller Inventory** | Nested `/seller` routes, `SellerDashboardPage`, `SellerProductsPage`, `POST`/`PUT`/`DELETE /api/products.php` with ownership check | Log in as `seller1@cartnest.in`, edit a product price in `/seller/products`, then open `/products` as buyer and confirm the new price appears. |
| **3. Buyer Checkout** | `CartItem`, MySQL-backed `cart.php`, controlled COD `CheckoutPage`, atomic `POST /api/orders.php` transaction | Add items to cart, refresh the page (verify cart stays), enter a valid 6-digit PIN (`700125`), place order, and verify order number appears and cart clears. |
| **4. Order Fulfilment** | `OrdersPage` per-seller status, `SellerOrdersPage`, `PUT /api/seller.php` (`Placed → Packed → Shipped → Delivered`) | Mark an order `Shipped` in Seller A's portal and verify the buyer's **My Orders** page shows `Shipped` for Seller A's item and `Delivered` updates Seller Dashboard's **Delivered Sales (₹)**. |

### Demo Edge Cases to Verify
1. **Multi-Seller Single Checkout (`Seller A` + `Seller B`):** Log in as `buyer@cartnest.in`, add **AstraPhone Nova 5G (128GB)** (Seller A) and **IndiWeave Pure Linen Kurta** (Seller B), place a COD order (`700125`), verify both stock counts drop, verify each seller sees only their own item, and mark Seller A's item **Shipped** while Seller B's item stays **Placed**.
2. **Empty Search:** Search `"nonexistentitem"` in `/products` → shows empty-state card with **Clear Search & Filters** button.
3. **Invalid PIN Code:** Enter `"01234"` or `"12345"` at checkout → blocked with inline error `"Enter a valid 6-digit Indian PIN code (cannot start with 0)."`.
4. **Out-of-Stock / Last-Unit Concurrency:** Product #14 (**AeroBook Sleeve & Desk Mat Combo**) starts with `stock = 1`. Two buyers submitting checkout at the same time result in only one `201` order succeeding and the second receiving `409 Conflict` while keeping their cart.
5. **History Preservation:** Edit a product's price or remove it in `/seller/products`, then check Buyer's **My Orders** — the original product name and price paid remain unchanged.
