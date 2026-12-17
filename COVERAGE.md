# CartNest — Feature Coverage, Route & Verification Matrix

> Working Name: **CartNest** (centralized in `packages/shared/src/config.js`)  
> Reference Baseline: Public inspection of `https://www.amazon.in/` (desktop & mobile) and `https://sell.amazon.in/grow-your-business/tools/amazon-seller-central`  
> Status Legend: `Implemented` | `Simulated (Dev/Sandbox)` | `Verified`

---

## Reference Inspection & Unverified Assumptions

During public read-only reference inspection:
- `https://www.amazon.in/` desktop (~1280×800) displayed a compact 2-row header (`#nav-belt` + `#nav-main`), delivery location strip, 45-department search bar, hero carousel with offer panels, 2×2 white shopping cards, horizontal product rows, search facet sidebar (`#s-refinements`), and 3-column product detail page (left media thumbnails, center details/offers/specs, right sticky buy box).
- `https://www.amazon.in/` at ~390×844 with a desktop UA rendered a fixed `min-width: 1000px` layout rather than a responsive mobile template. **CartNest implements a dedicated responsive mobile layout** (`360px`–`767px`) with prominent search row, delivery strip, swipeable offers, 2-column grid, slide-in filters, sticky purchase bar, and bottom navigation, plus efficient tablet layouts (`768px`–`1023px`).
- `https://sell.amazon.in/grow-your-business/tools/amazon-seller-central` provided public documentation of onboarding steps (Contact, Bank Account, GSTIN, PAN, OTP, catalogue match/create, pricing/quantity, signature) and 10 merchant dashboard areas. Authenticated live Seller Central screens require merchant credentials; those workflows are implemented per brief and Indian GST/settlement practices.
- **Additional public shopping flows implemented beyond brief**:
  - Multi-list Wishlist management & shareable links (`/wishlists`, `/wishlists/shared/:shareSlug`)
  - Side-by-side Compare Products matrix (`/compare`)
  - Public Seller Storefront & Ratings profile (`/seller/:slug`)
  - Brand Storefront (`/brands/:slug`) and All 20 Departments Directory (`/departments`)
  - Coupons Center (`/coupons`), Bestsellers (`/bestsellers`), New Releases (`/new-releases`), Today's Deals (`/deals`)
  - CartNest Business / Wholesale GST Procurement (`/business`)
  - HTML Sitemap (`/sitemap`), XML Sitemap (`/sitemap.xml`), JSON-LD Product structured data
  - Development-only OTP & Email Inbox (`/dev/inbox`) and Local Payment/Carrier Simulators

---

## 1. Project Architecture, Stack & Localization

| ID | Requirement | Portal / Files | API / Backend | Status | Verification / Test |
|---|---|---|---|---|---|
| 1.1 | Preserve unrelated existing `client/` & `server/` | Root repo (`client/`, `server/` untouched) | — | Verified | Directory inspection |
| 1.2 | npm workspaces (`apps/buyer`, `apps/seller`, `apps/admin`, `apps/api`, `packages/shared`) | `package.json`, `apps/*`, `packages/shared` | Express + Prisma + PG | Verified | `npm.cmd run build`, `lint` |
| 1.3 | Separate React entry points & sign-in flows (Buyer, Seller, Admin) | `apps/buyer`, `apps/seller`, `apps/admin` | Portal-scoped cookies (`cn_buyer_sid`, `cn_seller_sid`, `cn_admin_sid`) | Verified | API Auth + Playwright E2E |
| 1.4 | React JS + JSX, Vite, Router, TanStack Query, RHF, Zod, CSS Modules, Lucide, Recharts (No Tailwind) | `apps/buyer`, `apps/seller`, `apps/admin` | — | Verified | ESLint + Vite prod build |
| 1.5 | Node.js, Express, PostgreSQL, Prisma migrations, versioned REST API `/api/v1`, Docker Compose | `docker-compose.yml`, `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations` | `/api/v1/*`, `/api/v1/docs` | Verified | Prisma migrate + API integration |
| 1.6 | Local file storage + configurable object-storage adapter (`local` / `s3`) | `apps/api/src/services/storage.js` | `POST /api/v1/uploads` | Implemented | Local disk adapter active; S3 hook documented |
| 1.7 | Background jobs (reminders, expired inventory holds, retry limits, idempotent processing) | `apps/api/src/jobs/worker.js` | `runAllJobsOnce()` & interval worker | Verified | API Scenario F (`skipNext` job) |
| 1.8 | INR Indian formatting (`₹1,23,456`), integer paise, `Asia/Kolkata` IST, 6-digit PIN, Indian mobile & address | `packages/shared/src/format.js`, `validators.js` | Server validation & DB paise ints | Verified | Vitest `shared.test.js` (10/10) |
| 1.9 | English & Hindi full UI translations + Bengali, Marathi, Tamil, Telugu, Kannada, Malayalam resources (enabled only when complete) | `packages/shared/src/i18n/*` | User locale preference | Verified | Vitest + Buyer RTL Header test |

---

## 2. Buyer Storefront & Navigation

| ID | Requirement | Portal & Route | API Endpoint(s) | Status | Verification / Test |
|---|---|---|---|---|---|
| 2.1 | Compact 2-row desktop header (logo, delivery location, dept select, wide search, language, Account & Lists, Returns & Orders, cart count; row 2: All drawer, deals, coupons, bestsellers, new releases, categories, membership, customer service, seller entry) | `apps/buyer` `Header.jsx` | `/api/v1/catalog/departments`, `/api/v1/cart` | Verified | RTL + Playwright 1280/1440px |
| 2.2 | Keyboard navigation, nested menus, outside click & Escape handling | `apps/buyer` `Header.jsx` | — | Implemented | Escape/Arrow/OutsideClick listeners + RTL |
| 2.3 | 1280px Hero: 4 colourful image-led offer panels in carousel + 4 white 2×2 shopping cards, full-width & multi-panel promos, pause/next/prev/touch, deep-linked filters | `apps/buyer` `HomePage.jsx` (`/`) | `/api/v1/storefront/home` | Verified | Playwright `home-1280.png` inspected |
| 2.4 | Personalized & catalog rows: 2×2 category tiles, Under ₹499, Trending, Limited-Time Offers, Recommended, Recently Viewed, Continue Shopping, Buy Again, FBT + first-time visitor fallbacks | `apps/buyer` `HomePage.jsx` (`/`) | `/api/v1/storefront/home` | Verified | Playwright `home-1280.png` |
| 2.5 | Responsive Mobile (`360px`) & Tablet (`768px`) layouts: search row, delivery strip, swipeable offers, 2-col grid, slide-in filters, sticky purchase bar, bottom nav | `apps/buyer` CSS Modules | — | Verified | Playwright 360px & 768px (`home-360.png`) |
| 2.6 | Footer: Back-to-top, help, returns, safety notices, company info, privacy, terms, affiliate, seller links | `apps/buyer` `Footer.jsx`, `/info/:slug` | `/api/v1/pages/:slug` | Implemented | Rendered across all buyer routes |
| 2.7 | 20 Category & Brand storefronts + Custom Products, Clearance, Local Makers, New Brands, Wholesale | `/department/:slug`, `/brands/:slug`, `/deals`, `/coupons`, `/bestsellers`, `/new-releases`, `/custom-products`, `/clearance`, `/local-makers`, `/new-brands`, `/business` | `/api/v1/catalog/products`, `/api/v1/catalog/brands` | Verified | Playwright + API tests |

---

## 3. Discovery, Search & Product Detail Pages

| ID | Requirement | Portal & Route | API Endpoint(s) | Status | Verification / Test |
|---|---|---|---|---|---|
| 3.1 | Debounced autocomplete (thumbnails, brands, depts, recent searches, typo tolerance, keyboard selection) | `apps/buyer` `Header.jsx` | `GET /api/v1/catalog/autocomplete` | Implemented | Server typo Levenshtein + Header dropdown |
| 3.2 | Server-side search, category-adaptive filters (RAM/Storage/Network; Size/Fit/Colour/Fabric; Capacity/Energy; Pack Size), facet counts, breadcrumbs, sort, URL state, Back scroll restore, empty suggestions | `/search`, `/department/:slug` | `GET /api/v1/catalog/products` | Verified | API Scenario A + Playwright `search-1280.png` |
| 3.3 | Product cards: image, title, stars, review count, selling price, MRP, discount, offer terms, delivery promise, stock, Paid/Sponsored label, Quick View, Compare, Save, Add to Cart + variant modal | `apps/buyer` `ProductCard.jsx` | `/api/v1/cart/items` | Verified | RTL Variant Modal test + Playwright |
| 3.4 | Desktop 3-col PDP: left thumbnail rail + zoom + video + fullscreen + mobile swipe; center details, size guide, specs, features, description, warranty, returns, seller rating, alternate sellers, seller profile | `/product/:slug`, `/seller/:slug` | `GET /api/v1/catalog/products/:slug` | Verified | Playwright `product-1280.png` + 360px |
| 3.5 | Separate Product / Variant / Seller Offer model; changing variant or seller updates image, SKU, price, stock, ETA & buy box; documented Featured Offer algorithm + manual buyer override | `apps/buyer` `/product/:slug` | `GET /api/v1/catalog/products/:slug` | Verified | Vitest Buy Box + API Scenario B + Playwright variant click |
| 3.6 | PIN-code delivery lookup, qty, Add to Cart, Buy Now, share, named wishlists with privacy, price history chart, deal alerts, back-in-stock alerts, compare matrix | `/product/:slug`, `/wishlists`, `/compare` | `/api/v1/serviceability`, `/api/v1/wishlists`, `/api/v1/alerts` | Implemented | API & UI workflows |
| 3.7 | Verified-purchase reviews (real DB aggregates, star distribution, media, sort, helpful votes, report, seller replies) & Product Q&A | `/product/:slug` | `/api/v1/products/:id/reviews`, `/api/v1/products/:id/questions` | Verified | API Scenario E |

---

## 4. Identity, Cart & Checkout

| ID | Requirement | Portal & Route | API Endpoint(s) | Status | Verification / Test |
|---|---|---|---|---|---|
| 4.1 | Guest browsing, email/mobile signup, verification OTP, password recovery, secure login, profile, sessions, saved addresses, delivery instructions, notification prefs, guest cart merge on login | `/login`, `/register`, `/forgot-password`, `/account`, `/dev/inbox` | `/api/v1/auth/buyer/*`, `/api/v1/account/*` | Verified | API Scenario F |
| 4.2 | Persistent multi-seller cart, qty, selection toggles, removal, undo, save for later, gift wrap/notes, Buy Now isolated checkout without clearing cart | `/cart`, `/checkout?mode=buy-now` | `/api/v1/cart/*` | Verified | API Scenario F |
| 4.3 | Checkout: address, PIN serviceability, speed/slot, payment, final review; server rechecks stock/promos/prices & prompts on total change; tax-inclusive accuracy (no double tax) | `/checkout` | `/api/v1/checkout/preview`, `/api/v1/checkout/confirm` | Verified | Vitest Math + API Scenario C + Playwright `checkout-1280.png` |
| 4.4 | Razorpay test adapter (UPI, cards, net banking, wallets, EMI), eligible COD, gift cards, internal store-credit ledger + clearly labelled local payment simulator (success/fail/cancel/pending/retry/refund) | `/checkout`, `/gift-cards`, `/account` | `/api/v1/payments/create-order`, `/api/v1/payments/verify`, `/api/v1/payments/webhook`, `/api/v1/payments/simulate` | Simulated (Dev/Sandbox) + Verified | API Scenario D (Razorpay live keys optional) |
| 4.5 | Transactional stock reservation, expiry holds, failed reservation release, signature/webhook/amount/currency/idempotency verification, late payment reconciliation | `apps/api/src/services/checkoutService.js`, `paymentService.js` | `/api/v1/payments/*` | Verified | API Concurrency Scenario D |
| 4.6 | Single buyer order split into seller suborders & shipments, purchase-time snapshots, deterministic paise discount allocation, separate payment/fulfilment/return/COD states | `/orders/:id` | `/api/v1/orders/*` | Verified | API Scenarios B & C |

---

## 5. Orders, Support & Shopping Services

| ID | Requirement | Portal & Route | API Endpoint(s) | Status | Verification / Test |
|---|---|---|---|---|---|
| 5.1 | Searchable orders (date/status), shipment timeline, tracking, downloadable seller GST invoice (ownership-checked), Buy Again, item cancel, return/pickup/exchange/replace, refund tracking, evidence upload, seller messages, tickets, dispute escalation, in-app + local email inbox | `/orders`, `/orders/:id`, `/support`, `/dev/inbox` | `/api/v1/orders/*`, `/api/v1/orders/:orderId/returns`, `/api/v1/tickets/*` | Verified | API Scenarios C & E |
| 5.2 | CartNest Plus Membership (free/faster shipping, early deals, plan management, cancel) & Subscribe & Save recurring deliveries (freq, skip, pause, cancel) | `/membership`, `/subscriptions` | `/api/v1/membership/*`, `/api/v1/subscriptions/*` | Verified | API Scenario F |
| 5.3 | Grocery slots, pickup points, business profile, GST invoice fields, bulk pricing, purchase approvals, gift cards, rewards, deal notifications | `/grocery`, `/business`, `/gift-cards`, `/account` | `/api/v1/business/*`, `/api/v1/gift-cards/*` | Implemented | Seeded & wired end-to-end |
| 5.4 | Shopping Assistant (grounded in catalog/prices/reviews/delivery with product links, never hallucinating) + image/barcode/voice search + local comparison fallback | Assistant Drawer, Header Search | `POST /api/v1/assistant/query` | Implemented | Grounded local catalog engine (no external LLM key required) |
| 5.5 | Linked Sandbox Services: Recharges, Bill Payments, Travel Bookings, E-books, Audiobooks, Music, Video (original content, clearly marked sandbox) | `/services`, `/services/:type` | `/api/v1/services/bookings` | Simulated (Sandbox) | Clearly labelled demo fixtures & `SBX-*` ledger |

---

## 6. Separate Seller Portal (`apps/seller`, port 5174)

| ID | Requirement | Portal & Route | API Endpoint(s) | Status | Verification / Test |
|---|---|---|---|---|---|
| 6.1 | Merchant landing page, registration, login, onboarding checklist, dashboard sidebar, store badge | `/`, `/login`, `/register`, `/onboarding`, `/dashboard` | `/api/v1/auth/seller/*` | Verified | Seller RTL + Playwright `seller-dashboard-1280.png` |
| 6.2 | Business/owner info, GSTIN, PAN, pickup/return addresses, payout bank setup, document upload, Pending/Approved/Rejected + rejection reason & resubmit | `/onboarding`, `/register` | `/api/v1/seller/kyc/resubmit` | Verified | API Scenario A |
| 6.3 | Dashboard KPIs (sales today, awaiting dispatch, revenue, units, returns, cancellations, conversion, inventory alerts, featured-offer share, unread tickets, account health, upcoming settlements) + Recharts date-filtered chart | `/dashboard` | `GET /api/v1/seller/dashboard` | Verified | Playwright `seller-dashboard-1280.png` |
| 6.4 | Catalogue match existing or propose new product; images, variants, SKU, barcode, tax category, MRP, price, stock, warehouse, delivery promise, Draft/Published/Paused/Archived; validated CSV import/export; strict tenant isolation | `/catalogue` | `/api/v1/seller/offers/*`, `/api/v1/seller/catalogue/*` | Verified | API Scenarios A, B, F |
| 6.5 | Inventory by SKU & warehouse, available/reserved, adjustment history, low-stock alerts, restock, dynamic price rules with floor | `/inventory` | `/api/v1/seller/inventory/*` | Implemented | API ownership & floor validation |
| 6.6 | Fulfilment workflows, order queues, packing slips, shipping labels, GST invoices, tracking, cancellations, returns inspection | `/orders`, `/returns` | `/api/v1/seller/orders/*`, `/api/v1/seller/returns/*` | Verified | API Scenarios B, C, E |
| 6.7 | Store branding, coupons, sponsored campaigns (budget/impressions/clicks/conversions/spend), buyer messages, review replies | `/marketing`, `/returns` | `/api/v1/seller/promotions/*`, `/api/v1/seller/campaigns/*` | Implemented | Seeded & interactive UI |
| 6.8 | Settlement ledger (gross, allocated discounts, fees, refunds, adjustments, pending, net traceable to order line), payouts simulator, staff roles | `/settlements` | `/api/v1/seller/settlements/*`, `/api/v1/seller/staff` | Verified | API Scenario C reconciliation |

---

## 7. Restricted Marketplace Administration (`apps/admin`, port 5175)

| ID | Requirement | Portal & Route | API Endpoint(s) | Status | Verification / Test |
|---|---|---|---|---|---|
| 7.1 | Protected admin login & console, seller verification, catalogue approvals & recalls | `/login`, `/sellers`, `/moderation` | `/api/v1/admin/sellers/*`, `/api/v1/admin/catalogue/*` | Verified | API Scenario A + Playwright Admin login |
| 7.2 | Users, permissions, shipping zones, PIN coverage, homepage campaigns, platform settings | `/logistics` | `/api/v1/admin/shipping-zones`, `/api/v1/admin/users` | Implemented | API & Admin UI |
| 7.3 | Order lookup, returns, dispute refunds, review moderation, product recalls, tickets, immutable audit log, marketplace KPIs + Recharts | `/`, `/moderation`, `/audit` | `/api/v1/admin/overview`, `/api/v1/admin/audit-logs` | Verified | Playwright Admin Console + API |

---

## 8. Security, Seeding & Scenarios Summary

| Scenario / Check | Outcome | Evidence |
|---|---|---|
| Unit & RTL Suite (`packages/shared`, `apps/buyer`, `apps/seller`) | **13/13 passed** | `npm.cmd run test:unit` |
| Isolated PostgreSQL API Scenarios A–F | **5/5 suite specs passed** | `node scripts/with-pg.mjs "npm.cmd --workspace=@cartnest/api run test"` |
| Playwright E2E Scenario G (360, 768, 1280, 1440 px) | **Passed (0 overflow, 0 broken imgs, 0 console/page errors)** | `npm.cmd run test:e2e` + screenshots in `test-results/screenshots/` |
| ESLint & Production Builds (`buyer`, `seller`, `admin`) | **0 errors, 0 warnings; all 3 builds succeeded** | `npm.cmd run lint` & `npm.cmd run build` |
| Seeded Data | **124 products, 20 departments, 8 sellers, 18 brands, local SVG media manifest** | `apps/api/prisma/seed.js` & `apps/api/storage/media/manifest.json` |
