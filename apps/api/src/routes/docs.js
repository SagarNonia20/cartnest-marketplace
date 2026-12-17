import express from 'express';
import { STORE_CONFIG } from '@cartnest/shared';

const router = express.Router();

const OPENAPI_SPEC = {
  openapi: '3.0.3',
  info: {
    title: `${STORE_CONFIG.storeName} Multi-Vendor Marketplace API`,
    version: '1.0.0',
    description: 'Versioned REST API for Buyer Storefront, Seller Central, and Marketplace Admin Console.'
  },
  servers: [{ url: '/api/v1' }],
  paths: {
    '/health': { get: { summary: 'API & Database Healthcheck' } },
    '/auth/{portal}/register': { post: { summary: 'Register buyer or seller with expiring OTP' } },
    '/auth/{portal}/login': { post: { summary: 'Portal login with HTTP-only session cookie & CSRF token' } },
    '/storefront/home': { get: { summary: 'Homepage hero panels, 2x2 cards, deals, personalized rows' } },
    '/catalog/autocomplete': { get: { summary: 'Debounced search autocomplete with typo tolerance' } },
    '/catalog/products': { get: { summary: 'Server-side search, adaptive category filters, facet counts & pagination' } },
    '/catalog/products/{slug}': { get: { summary: 'Product detail with variants, Featured Offer Buy Box, reviews & Q&A' } },
    '/serviceability': { get: { summary: '6-digit Indian PIN code delivery & COD eligibility lookup' } },
    '/cart': { get: { summary: 'Hydrated shopping cart (guest & authenticated)' } },
    '/checkout/preview': { post: { summary: 'Rechecks stock, PIN, coupons, tax-inclusive GST, store credit & shipments' } },
    '/checkout/confirm': { post: { summary: 'Idempotent multi-seller order creation with transactional row locks' } },
    '/payments/create-order': { post: { summary: 'Create Razorpay Test / Local Simulator payment order' } },
    '/payments/verify': { post: { summary: 'HMAC signature verification & capture' } },
    '/payments/simulate': { post: { summary: 'Development-only payment outcome simulator' } },
    '/payments/webhook': { post: { summary: 'Idempotent webhook handler with signature verification' } },
    '/orders': { get: { summary: 'Buyer orders with seller suborders, shipments & invoices' } },
    '/orders/{orderId}/returns': { post: { summary: 'Initiate item-level return, pickup, exchange or replacement' } },
    '/assistant/query': { post: { summary: 'Grounded catalog & review shopping assistant' } },
    '/seller/dashboard': { get: { summary: 'Seller KPIs and Recharts time-series analytics' } },
    '/seller/catalogue/products': { post: { summary: 'Publish shared product with variants and offers' } },
    '/seller/catalogue/import': { post: { summary: 'Validated CSV bulk update with row-level errors' } },
    '/seller/orders/{subOrderId}/fulfill': { patch: { summary: 'Seller shipment lifecycle & carrier tracking' } },
    '/seller/settlements': { get: { summary: 'Order-line traceable settlement ledger & payouts' } },
    '/admin/sellers/{id}/review': { post: { summary: 'Approve, reject or suspend seller KYC' } },
    '/admin/audit-logs': { get: { summary: 'Immutable marketplace administrative audit trail' } }
  }
};

router.get('/docs', (req, res) => {
  if (req.headers.accept?.includes('text/html') && req.query.format !== 'json') {
    return res.send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>CartNest API v1 Docs</title>
      <style>body{font-family:system-ui,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;color:#0f172a}pre{background:#f8fafc;border:1px solid #e2e8f0;padding:16px;border-radius:8px;overflow:auto}</style></head>
      <body><h1>CartNest REST API v1</h1><p>JSON spec available at <a href="/api/v1/docs?format=json">/api/v1/docs?format=json</a></p>
      <pre>${JSON.stringify(OPENAPI_SPEC, null, 2)}</pre></body></html>`);
  }
  res.json(OPENAPI_SPEC);
});

export default router;
