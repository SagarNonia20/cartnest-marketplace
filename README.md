# CartNest — Indian Multi-Vendor Marketplace

**CartNest** is a full-stack multi-vendor e-commerce marketplace built for India using **React JS (JSX + Vite)**, **CSS Modules**, **TanStack Query**, **React Hook Form + Zod**, **Recharts**, **Node.js / Express**, **PostgreSQL 16**, and **Prisma**.

> **Note on existing repository files:** The original `client/` and `server/` directories (the Phase 01 ShopSphere scaffold) are preserved untouched at the root. All CartNest workspaces reside under `packages/` and `apps/`.

---

## Portals & Local URLs

| Portal | URL | Description |
|---|---|---|
| **Buyer Storefront** | `http://localhost:5173` | Storefront, search, filters, PDP, cart, checkout, orders, wishlist, services |
| **Seller Central** | `http://localhost:5174` | Merchant landing, KYC onboarding, catalogue/CSV, inventory, orders, settlements |
| **Admin Console** | `http://localhost:5175` | Restricted KYC verification, catalogue recalls, disputes, PIN zones, audit logs |
| **REST API v1 & Docs** | `http://localhost:4100/api/v1/docs` | Shared backend API, Swagger/OpenAPI JSON & HTML docs, static studio media |

---

## Demo Accounts (Seeded)

| Role | Email | Password | Portal |
|---|---|---|---|
| **Buyer** (CartNest Plus + ₹500 Credit) | `buyer@cartnest.in` | `Buyer@123` | `http://localhost:5173/login` |
| **Second Buyer** | `buyer2@cartnest.in` | `Buyer@123` | `http://localhost:5173/login` |
| **Seller 1** (Dakshin Tech Retail) | `seller1@cartnest.in` | `Seller@123` | `http://localhost:5174/login` |
| **Seller 2** (Sahyadri Electronics) | `seller2@cartnest.in` | `Seller@123` | `http://localhost:5174/login` |
| **Admin** | `admin@cartnest.in` | `Admin@123` | `http://localhost:5175/login` |

- **Promo Coupons:** `SAVE10` (10% off ≥ ₹500), `WELCOME200` (₹200 off ≥ ₹1,499), `EXPIRED50` (expired test coupon)
- **Gift Card:** `CNGIFT1000` (₹1,000 store credit)
- **Dev OTP & Email Inbox:** `http://localhost:5173/dev/inbox`

---

## Beginner-Friendly Setup & Run Guide (Windows PowerShell)

> **Tip for Windows PowerShell:** If `npm` fails with an Execution Policy error on `npm.ps1`, use `npm.cmd` and `npx.cmd` instead (shown below).

### 1. Prerequisites
- **Node.js 20+** (verified with Node v26.13.0)
- **PostgreSQL 16** (either local PostgreSQL binaries at `C:\Program Files\PostgreSQL\16\bin` or **Docker Desktop** using `docker-compose.yml`)

### 2. Configure Environment & Install Dependencies
```powershell
Copy-Item .env.example .env
npm.cmd install
```

### 3. Database Migration & Seed (Choose Option A or B)

**Option A — Using Docker Compose PostgreSQL (Port 5433):**
```powershell
docker compose up -d
npx.cmd prisma migrate deploy --schema=apps/api/prisma/schema.prisma
npm.cmd run db:seed
```

**Option B — Automatic Local PostgreSQL 16 Cluster (No Docker needed):**
```powershell
node scripts/with-pg.mjs "npx.cmd prisma migrate deploy --schema=apps/api/prisma/schema.prisma && node apps/api/prisma/seed.js"
```

### 4. Single Command Local Startup (All 4 Services + DB)
```powershell
npm.cmd run dev
```
This launches PostgreSQL (if using local `.pgdata`), the Express API (`4100`), Buyer Storefront (`5173`), Seller Central (`5174`), and Admin Console (`5175`).

To reset and re-seed the demo database cleanly:
```powershell
node scripts/with-pg.mjs "npm.cmd run db:reset"
```

---

## Testing & Verification Commands (Windows PowerShell)

```powershell
# 1. ESLint across shared, API, buyer, seller, and admin
npm.cmd run lint

# 2. Unit & React Testing Library tests (shared math/i18n + Buyer + Seller UI)
npm.cmd run test:unit

# 3. API integration & concurrency tests against isolated PostgreSQL (cartnest_test_db)
node scripts/with-pg.mjs "npm.cmd run test:api"

# 4. Full-stack Playwright browser tests (360, 768, 1280, 1440 px + screenshots)
npm.cmd run test:e2e

# 5. Production Vite builds
npm.cmd run build
```

---

## Walkthrough: Two-Seller Order, Dispatch & Ledger Reconciliation

1. **Buyer Picks Offers from Two Sellers:**
   - Open `http://localhost:5173/product/astraphone-nova-5g`. Under **Other Sellers on CartNest**, click **Pick Offer** for **Sahyadri Electronics & Lifestyle** (Seller 2) and click **Add to Cart**.
   - Open `http://localhost:5173/product/aerobook-pro-14` (offered by **Dakshin Tech Retail**, Seller 1) and click **Add to Cart**.
2. **Single Checkout Split into Two Shipments:**
   - Sign in at `http://localhost:5173/login` (`buyer@cartnest.in` / `Buyer@123`).
   - Proceed to `/checkout`. Notice **Shipment 1** and **Shipment 2** with independent seller ETAs, optional coupon `SAVE10` (deterministically allocated in integer paise), and GST-inclusive summary.
   - Click **Place your order and pay** and choose **Simulate Payment Success** in the Local Payment Simulator.
3. **Seller Isolation & Fulfilment:**
   - Open Seller Central (`http://localhost:5174/login`) as `seller1@cartnest.in` -> **Orders & Fulfilment**: only Dakshin Tech Retail's sub-order appears. Click **Dispatch & Generate Tracking** and **Mark Delivered**.
   - Sign in as `seller2@cartnest.in` in an incognito window: only Sahyadri Electronics' sub-order appears (cross-seller API access returns `403 Forbidden`).
4. **Buyer Tracking, GST Invoice & Verified Review:**
   - On `http://localhost:5173/orders`, inspect shipment tracking updates, download the **GST Invoice** HTML/tax breakdown, and post a **Verified Purchase** review on the delivered product.
5. **Settlement Ledger:**
   - In Seller Central -> **Settlements**, view each order line's gross sale, allocated coupon share, 8% commission, and trigger **Simulate Payout**.

---

## Documentation
- Feature & Route Coverage Matrix: [`COVERAGE.md`](./COVERAGE.md)
- Architecture & Live Provider Matrix: [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md)
- Media Asset Source Manifest: `apps/api/storage/media/manifest.json`
- REST API Specification: `http://localhost:4100/api/v1/docs`
