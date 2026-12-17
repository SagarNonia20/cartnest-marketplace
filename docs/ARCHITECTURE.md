# CartNest Marketplace Architecture & Integration Guide

## 1. Monorepo Structure

```
.
├── packages/
│   └── shared/          # @cartnest/shared: centralized config, INR paise math, IST formatting, Indian validators, i18n, 20 departments
├── apps/
│   ├── api/             # @cartnest/api: Express REST API v1, Prisma + PostgreSQL 16, jobs, local/S3 storage, studio media & seed
│   ├── buyer/           # @cartnest/buyer: Storefront, Search, PDP, Cart, Checkout, Orders, Account, Services (port 5173)
│   ├── seller/          # @cartnest/seller: Merchant Landing, KYC Onboarding, Catalogue/CSV, Inventory, Orders, Settlements (port 5174)
│   └── admin/           # @cartnest/admin: Restricted Seller KYC, Catalogue Recalls, Moderation, PIN Zones, Audit Logs (port 5175)
├── scripts/             # PostgreSQL + full-stack launcher (with-pg.mjs, start-local.mjs)
├── tests/e2e/           # Playwright browser verification across 360, 768, 1280, 1440px
├── client/ & server/    # Legacy Phase 01 ShopSphere scaffold (preserved untouched)
```

---

## 2. Core Data & Financial Guarantees

- **Integer Paise Everywhere**: All monetary values (`pricePaise`, `mrpPaise`, `discountAllocatedPaise`, `netPaidPaise`, `taxableValuePaise`, `gstAmountPaise`, `refundAmountPaise`, `ledgerEntries`) are stored as integer paise (`₹1 = 100 paise`).
- **Tax-Inclusive GST Decomposition**: Item selling prices are GST-inclusive. Checkout never double-adds tax; instead `decomposeInclusiveGst(netPaidPaise, gstRateBps)` splits taxable base and GST so `taxableValuePaise + gstAmountPaise === netPaidPaise` exactly.
- **Deterministic Discount Allocation**: `allocateDiscountPaise` uses the largest-remainder (Hamilton) method so coupon discounts across multi-seller lines sum to the exact coupon total with zero rounding drift.
- **Multi-Vendor Order Splitting**: A single buyer `Order` creates one `SubOrder` per seller, each with its own `OrderItem`s, `ShipmentEvent` timeline, `invoiceNumber`, and `SellerLedgerEntry` accounting (`SALE_GROSS`, `DISCOUNT_SHARE`, `COMMISSION_FEE`, `REFUND_DEBIT`, `ADJUSTMENT`).
- **Concurrency & Idempotency**:
  - `POST /api/v1/checkout/confirm` requires a client `idempotencyKey` and executes `SELECT ... FOR UPDATE` row locks on every `SellerOffer` before reserving (`reservedQty += qty`) or deducting (`stockQty -= qty`).
  - Online payment reservations expire via `expirePendingReservations` background job (`15 minutes`), releasing `reservedQty`.
  - Refunds and payment webhooks enforce unique `idempotencyKey` constraints so duplicate clicks or webhook retries never double-charge, double-refund, or double-restock.

---

## 3. Portal-Scoped Security & Session Isolation

- **Separate Cookies & CSRF**: Buyer (`cn_buyer_sid`), Seller (`cn_seller_sid`), and Admin (`cn_admin_sid`) sessions use isolated HTTP-only cookies and per-session CSRF tokens (`x-csrf-token`). This prevents session collisions when operating Buyer, Seller, and Admin portals concurrently in the same browser.
- **Password Hashing & OTPs**: Passwords use Node `crypto.scrypt` with random 16-byte salts and `timingSafeEqual`. Verification codes are HMAC-SHA256 hashed, single-use, attempt-limited (5), and expire in 10 minutes.
- **Tenant & Ownership Checks**: Every seller endpoint strictly filters by `req.seller.id` resolved from `SellerProfile` / `SellerStaff`. Every buyer order/invoice/return endpoint verifies `order.buyerId === req.user.id`.
- **Sensitive Data Masking**: Bank account numbers, PAN, and GSTIN are masked in public/admin views and redacted from error logs (`redactForLog`).

---

## 4. Local vs Sandbox vs Production Provider Matrix

| Capability | Local / Dev Mode (Default) | Sandbox Provider Setup | Live Production Integration |
|---|---|---|---|
| **Database** | Local PostgreSQL 16 (`.pgdata` on port 5433) or Docker Compose | Docker Compose PostgreSQL 16 | Managed PostgreSQL (RDS/Cloud SQL) with TLS & `COOKIE_SECURE=true` |
| **OTP & Transactional Emails** | `DevInboxMessage` DB table (`/dev/inbox`, `ENABLE_DEV_SHORTCUTS=true`) | SMTP / AWS SES sandbox | Production SES / Postmark + DLT-registered Indian SMS (MSG91 / Twilio) |
| **Payments** | Clearly labelled Local Payment Simulator (`POST /api/v1/payments/simulate`) | Razorpay Test keys (`RAZORPAY_KEY_ID=rzp_test_*`) + `/api/v1/payments/verify` & `/webhook` | Live Razorpay Merchant account + verified webhook secret |
| **File / Image Storage** | `LocalStorageAdapter` writing to `apps/api/storage/uploads` (`/uploads/...`) | MinIO / S3-compatible bucket via `STORAGE_DRIVER=s3` | AWS S3 (`ap-south-1`) + CloudFront signed URLs |
| **Carrier Logistics & PINs** | Seeded `ShippingZone` Indian PIN prefixes + Seller fulfilment/tracking simulator | Shiprocket / Delhivery Staging API | Delhivery / BlueDart / Shiprocket live AWB & webhook tracking |
| **Shopping Assistant** | Grounded local PostgreSQL catalog search & comparison fallback | Optional `OPENAI_API_KEY` | LLM synthesis strictly grounded in RAG catalog results |
| **Recharges, Bills, Travel, Media** | Simulated fixtures in `SandboxServiceBooking` (`SANDBOX_CONFIRMED`) | BBPS / Amadeus / licensed DRM sandboxes | Licensed aggregator APIs (BBPS, IRCTC/GDS, Widevine/FairPlay) |
