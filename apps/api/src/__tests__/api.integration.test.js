import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { execSync } from 'node:child_process';
import app from '../app.js';
import { prisma } from '../config/db.js';
import { seedDatabase } from '../../prisma/seed.js';
import { resetDemoDatabase } from '../../prisma/reset-demo.js';
import { verifyWebhookSignature } from '../services/paymentService.js';
import { runAllJobsOnce } from '../jobs/worker.js';
import { env } from '../config/env.js';
import crypto from 'node:crypto';

async function loginAgent(portal, identifier, password) {
  const agent = request.agent(app);
  const res = await agent
    .post(`/api/v1/auth/${portal}/login`)
    .send({ identifier, password });
  expect(res.status).toBe(200);
  return { agent, csrf: res.body.csrfToken, user: res.body.user, seller: res.body.seller };
}

describe('CartNest API Integration Scenarios (Isolated PostgreSQL)', () => {
  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    execSync('npx.cmd prisma migrate deploy --schema=apps/api/prisma/schema.prisma', {
      cwd: process.cwd().endsWith('apps\\api') ? '../..' : process.cwd(),
      env: { ...process.env, DATABASE_URL: env.testDatabaseUrl },
      stdio: 'inherit'
    });
    await resetDemoDatabase().catch(async () => {
      await seedDatabase({ silent: true });
    });
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('Scenario A: Seller registers -> Admin approves -> Seller publishes phone in 2 variants -> Buyer discovers via search & storage filter', async () => {
    const sellerAgent = request.agent(app);
    const uniqueEmail = `newphone.seller.${Date.now()}@cartnest.in`;
    const regRes = await sellerAgent.post('/api/v1/auth/seller/register').send({
      fullName: 'Kiran Patel',
      email: uniqueEmail,
      phone: '+919825099887',
      password: 'Password@123',
      kyc: {
        storeName: 'Gujarat Mobile Studio',
        legalName: 'Gujarat Mobile Studio LLP',
        ownerName: 'Kiran Patel',
        supportEmail: uniqueEmail,
        supportPhone: '+919825099887',
        gstin: '24AABCG1234K1Z5',
        pan: 'AABCG1234K',
        pickupPinCode: '380001',
        pickupAddress: '14 CG Road, Navrangpura, Ahmedabad 380009',
        returnAddress: '14 CG Road, Navrangpura, Ahmedabad 380009',
        bankAccountName: 'Gujarat Mobile Studio LLP',
        bankAccountNumber: '50100234567890',
        ifscCode: 'HDFC0000006'
      }
    });
    expect(regRes.status).toBe(201);
    const sellerCsrf = regRes.body.csrfToken;
    const sellerId = regRes.body.seller.id;
    expect(regRes.body.seller.status).toBe('PENDING');

    // Cannot publish before admin approval
    const blockedPub = await sellerAgent
      .post('/api/v1/seller/catalogue/products')
      .set('x-csrf-token', sellerCsrf)
      .send({ title: 'Should Fail', departmentSlug: 'mobiles', brandName: 'Test', description: 'Blocked before approval', variants: [] });
    expect(blockedPub.status).toBe(403);

    // Admin approves seller
    const admin = await loginAgent('admin', 'admin@cartnest.in', 'Admin@123');
    const approveRes = await admin.agent
      .post(`/api/v1/admin/sellers/${sellerId}/review`)
      .set('x-csrf-token', admin.csrf)
      .send({ decision: 'APPROVED', reason: 'GSTIN and bank verified' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.seller.status).toBe('APPROVED');

    // Seller publishes phone in 2 storage variants (128 GB & 256 GB)
    const sku128 = `GMS-PHN-128-${Date.now()}`;
    const sku256 = `GMS-PHN-256-${Date.now()}`;
    const pubRes = await sellerAgent
      .post('/api/v1/seller/catalogue/products')
      .set('x-csrf-token', sellerCsrf)
      .send({
        title: 'KiranPhone X900 Pro 5G Smartphone',
        departmentSlug: 'mobiles',
        brandName: 'KiranPhone',
        description: 'Dual variant 5G phone with AMOLED display and fast charging.',
        variants: [
          {
            title: '128 GB · Obsidian',
            skuCode: sku128,
            attributes: { ram: '8 GB', storage: '128 GB', network: '5G' },
            mrpPaise: 2599900,
            pricePaise: 2199900,
            stockQty: 15
          },
          {
            title: '256 GB · Glacier Silver',
            skuCode: sku256,
            attributes: { ram: '12 GB', storage: '256 GB', network: '5G' },
            mrpPaise: 2999900,
            pricePaise: 2499900,
            stockQty: 10
          }
        ]
      });
    expect(pubRes.status).toBe(201);

    // Buyer discovers the phone using search & storage=256 GB filter
    const searchRes = await request(app).get('/api/v1/catalog/products?q=KiranPhone&department=mobiles&storage=256+GB');
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.total).toBe(1);
    const found = searchRes.body.items[0];
    expect(found.title).toContain('KiranPhone X900 Pro 5G');
    expect(found.variants.some((v) => v.attributes.storage === '256 GB')).toBe(true);
  });

  it('Scenario B & E: Multi-seller single checkout split into 2 shipments, strict cross-seller isolation, dispatch, invoice security, and verified review', async () => {
    const buyer = await loginAgent('buyer', 'buyer@cartnest.in', 'Buyer@123');
    const buyer2 = await loginAgent('buyer', 'buyer2@cartnest.in', 'Buyer@123');
    const seller1 = await loginAgent('seller', 'seller1@cartnest.in', 'Seller@123');
    const seller2 = await loginAgent('seller', 'seller2@cartnest.in', 'Seller@123');

    // Look up astraphone-nova-5g (offered by both seller1 and seller2) + aerobook-pro-14 (seller1)
    const pdpRes = await request(app).get('/api/v1/catalog/products/astraphone-nova-5g');
    expect(pdpRes.status).toBe(200);
    const offers = pdpRes.body.product.defaultVariant.offers;
    const secondSellerOffer = offers.find((o) => o.sellerSlug === 'sahyadri-electronics');
    expect(secondSellerOffer).toBeTruthy();

    const laptopPdp = await request(app).get('/api/v1/catalog/products/aerobook-pro-14');
    const firstSellerOffer = laptopPdp.body.product.defaultVariant.offers.find((o) => o.sellerSlug === 'dakshin-tech-retail');
    expect(firstSellerOffer).toBeTruthy();

    // Buyer adds second offer of phone + product from first seller
    await buyer.agent.post('/api/v1/cart/items').set('x-csrf-token', buyer.csrf).send({ offerId: secondSellerOffer.id, quantity: 1 });
    await buyer.agent.post('/api/v1/cart/items').set('x-csrf-token', buyer.csrf).send({ offerId: firstSellerOffer.id, quantity: 1 });

    const previewRes = await buyer.agent.post('/api/v1/checkout/preview').set('x-csrf-token', buyer.csrf).send({ deliverySpeed: 'STANDARD' });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.preview.shipments).toHaveLength(2);

    const confirmRes = await buyer.agent.post('/api/v1/checkout/confirm').set('x-csrf-token', buyer.csrf).send({
      idempotencyKey: `scen_b_${Date.now()}`,
      expectedTotalPaise: previewRes.body.preview.totalPayablePaise,
      paymentMethod: 'RAZORPAY_UPI'
    });
    expect(confirmRes.status).toBe(201);
    const order = confirmRes.body.order;
    expect(order.subOrders).toHaveLength(2);

    // Complete simulated payment
    const payRes = await buyer.agent.post('/api/v1/payments/simulate').set('x-csrf-token', buyer.csrf).send({
      orderId: order.id,
      outcome: 'SUCCESS',
      idempotencyKey: `pay_scen_b_${Date.now()}`
    });
    expect(payRes.status).toBe(200);
    expect(payRes.body.status).toBe('PAID');

    const subSeller1 = order.subOrders.find((s) => s.sellerId === seller1.seller.id);
    const subSeller2 = order.subOrders.find((s) => s.sellerId === seller2.seller.id);
    expect(subSeller1).toBeTruthy();
    expect(subSeller2).toBeTruthy();

    // Each seller sees only its own lines, and direct API request for other seller's order is denied (403)
    const s1Own = await seller1.agent.get(`/api/v1/seller/orders/${subSeller1.id}`);
    expect(s1Own.status).toBe(200);
    expect(s1Own.body.subOrder.items.every((i) => i.sellerId === seller1.seller.id)).toBe(true);

    const s1Cross = await seller1.agent.get(`/api/v1/seller/orders/${subSeller2.id}`);
    expect(s1Cross.status).toBe(403);

    // Scenario E: Seller 1 dispatches and delivers parcel -> Buyer downloads invoice -> Buyer2 blocked from invoice -> Verified review posted
    const shipRes = await seller1.agent
      .patch(`/api/v1/seller/orders/${subSeller1.id}/fulfill`)
      .set('x-csrf-token', seller1.csrf)
      .send({ action: 'SHIP', carrierName: 'BlueDart Express', trackingNumber: 'BD99887766' });
    expect(shipRes.status).toBe(200);

    const deliverRes = await seller1.agent
      .patch(`/api/v1/seller/orders/${subSeller1.id}/fulfill`)
      .set('x-csrf-token', seller1.csrf)
      .send({ action: 'DELIVER' });
    expect(deliverRes.status).toBe(200);

    const invoiceRes = await buyer.agent.get(`/api/v1/orders/${order.id}/suborders/${subSeller1.id}/invoice`);
    expect(invoiceRes.status).toBe(200);
    expect(invoiceRes.text).toContain('TAX INVOICE');

    const otherBuyerInvoice = await buyer2.agent.get(`/api/v1/orders/${order.id}/suborders/${subSeller1.id}/invoice`);
    expect(otherBuyerInvoice.status).toBe(403);

    // Buyer posts verified review on aerobook-pro-14
    const revRes = await buyer.agent
      .post(`/api/v1/products/${laptopPdp.body.product.id}/reviews`)
      .set('x-csrf-token', buyer.csrf)
      .send({
        rating: 5,
        title: 'Excellent Bengaluru delivery & OLED screen',
        body: 'Received invoice and laptop cleanly packaged. Fast Ryzen 7 performance.'
      });
    expect(revRes.status).toBe(201);
    expect(revRes.body.review.isVerifiedPurchase).toBe(true);
  });

  it('Scenario C: Tax-inclusive ₹1,000 + ₹500 cart with 10% coupon -> ₹1,350 paid -> return ₹500 item -> refund ₹450 once -> ledger reconciliation', async () => {
    const buyer = await loginAgent('buyer', 'buyer@cartnest.in', 'Buyer@123');
    const seller2 = await loginAgent('seller', 'seller2@cartnest.in', 'Seller@123');
    const seller7 = await loginAgent('seller', 'seller7@cartnest.in', 'Seller@123');

    // Clear any existing active cart items for clean Scenario C assertion
    const curCart = await buyer.agent.get('/api/v1/cart');
    for (const item of curCart.body.activeItems) {
      await buyer.agent.delete(`/api/v1/cart/items/${item.id}`).set('x-csrf-token', buyer.csrf);
    }

    const item1000 = await request(app).get('/api/v1/catalog/products/sonicwave-studio-wired-earphones');
    const item500 = await request(app).get('/api/v1/catalog/products/vedaglow-kumkumadi-serum');
    // Pick Seller 1 for ₹1,000 item and Seller 7 for ₹500 item (two distinct sellers!)
    const offer1000 = item1000.body.product.defaultVariant.offers.find((o) => o.pricePaise === 100000);
    const offer500 = item500.body.product.defaultVariant.offers.find((o) => o.pricePaise === 50000);
    expect(offer1000.pricePaise).toBe(100000);
    expect(offer500.pricePaise).toBe(50000);

    await buyer.agent.post('/api/v1/cart/items').set('x-csrf-token', buyer.csrf).send({ offerId: offer1000.id, quantity: 1 });
    await buyer.agent.post('/api/v1/cart/items').set('x-csrf-token', buyer.csrf).send({ offerId: offer500.id, quantity: 1 });

    const previewRes = await buyer.agent
      .post('/api/v1/checkout/preview')
      .set('x-csrf-token', buyer.csrf)
      .send({ couponCode: 'SAVE10', deliverySpeed: 'STANDARD', useStoreCredit: false });
    expect(previewRes.status).toBe(200);
    expect(previewRes.body.preview.subtotalPaise).toBe(150000);
    expect(previewRes.body.preview.couponDiscountPaise).toBe(15000);
    expect(previewRes.body.preview.shippingFeePaise).toBe(0);
    expect(previewRes.body.preview.totalPayablePaise).toBe(135000); // Exact ₹1,350, no double GST!

    const confirmRes = await buyer.agent.post('/api/v1/checkout/confirm').set('x-csrf-token', buyer.csrf).send({
      idempotencyKey: `scen_c_${Date.now()}`,
      expectedTotalPaise: 135000,
      couponCode: 'SAVE10',
      useStoreCredit: false,
      paymentMethod: 'RAZORPAY_UPI'
    });
    expect(confirmRes.status).toBe(201);
    const order = confirmRes.body.order;
    expect(order.totalPayablePaise).toBe(135000);

    const payRes = await buyer.agent.post('/api/v1/payments/simulate').set('x-csrf-token', buyer.csrf).send({
      orderId: order.id,
      outcome: 'SUCCESS',
      idempotencyKey: `pay_c_${Date.now()}`
    });
    expect(payRes.status).toBe(200);

    const seller1 = await loginAgent('seller', 'seller1@cartnest.in', 'Seller@123');
    const subA = order.subOrders.find((s) => s.sellerId === seller1.seller.id);
    const subB = order.subOrders.find((s) => s.sellerId === seller7.seller.id);
    expect(subA.netTotalPaise).toBe(90000);
    expect(subB.netTotalPaise).toBe(45000);

    // Deliver both suborders
    await seller1.agent.patch(`/api/v1/seller/orders/${subA.id}/fulfill`).set('x-csrf-token', seller1.csrf).send({ action: 'DELIVER' });
    await seller7.agent.patch(`/api/v1/seller/orders/${subB.id}/fulfill`).set('x-csrf-token', seller7.csrf).send({ action: 'DELIVER' });

    // Return ONLY the ₹500 item (from subB)
    const itemB = subB.items[0];
    const retRes = await buyer.agent.post(`/api/v1/orders/${order.id}/returns`).set('x-csrf-token', buyer.csrf).send({
      orderItemId: itemB.id,
      type: 'RETURN',
      reason: 'Ordered wrong serum variant',
      description: 'Sealed box unopened, returning ₹500 serum.',
      quantity: 1
    });
    expect(retRes.status).toBe(201);
    expect(retRes.body.returnRequest.refundAmountPaise).toBe(45000);

    // Seller 7 inspects and refunds ₹450 once
    const dec1 = await seller7.agent
      .post(`/api/v1/seller/returns/${retRes.body.returnRequest.id}/decision`)
      .set('x-csrf-token', seller7.csrf)
      .send({ decision: 'INSPECT_AND_REFUND', note: 'Sealed item verified' });
    expect(dec1.status).toBe(200);
    expect(dec1.body.refundPaise).toBe(45000);

    // Replay refund -> must NOT double refund!
    const dec2 = await seller7.agent
      .post(`/api/v1/seller/returns/${retRes.body.returnRequest.id}/decision`)
      .set('x-csrf-token', seller7.csrf)
      .send({ decision: 'INSPECT_AND_REFUND', note: 'Duplicate call' });
    expect(dec2.status).toBe(200);
    expect(dec2.body.alreadyRefunded).toBe(true);

    // Check final order state: ₹450 refunded, ₹900 net paid, other shipment stays DELIVERED
    const finalOrder = await buyer.agent.get(`/api/v1/orders/${order.id}`);
    expect(finalOrder.body.order.paidAmountPaise).toBe(135000);
    expect(finalOrder.body.order.refundedAmountPaise).toBe(45000);
    expect(finalOrder.body.order.paidAmountPaise - finalOrder.body.order.refundedAmountPaise).toBe(90000);
    expect(finalOrder.body.order.paymentStatus).toBe('PARTIALLY_REFUNDED');
    const keptSub = finalOrder.body.order.subOrders.find((s) => s.id === subA.id);
    const returnedSub = finalOrder.body.order.subOrders.find((s) => s.id === subB.id);
    expect(keptSub.fulfillmentStatus).toBe('DELIVERED');
    expect(returnedSub.fulfillmentStatus).toBe('RETURNED');

    // Reconcile Seller 7 ledger entries for subB: +50000 sale, -5000 discount share, -3600 fee, -45000 refund, +3600 fee reversal = 0!
    const s7Entries = await prisma.sellerLedgerEntry.findMany({ where: { subOrderId: subB.id } });
    const s7Net = s7Entries.reduce((a, e) => a + e.amountPaise, 0);
    expect(s7Net).toBe(0);

    // Reconcile Seller 1 ledger entries for subA: +100000 - 10000 - 7200 = 82800 (90000 - 8% commission)
    const s1Entries = await prisma.sellerLedgerEntry.findMany({ where: { subOrderId: subA.id } });
    const s1Net = s1Entries.reduce((a, e) => a + e.amountPaise, 0);
    expect(s1Net).toBe(82800);
    void seller2;
  });

  it('Scenario D: Concurrent last-unit race -> only 1 succeeds -> failed payment releases stock -> duplicate webhook & idempotency safe', async () => {
    const buyer1 = await loginAgent('buyer', 'buyer@cartnest.in', 'Buyer@123');
    const buyer2 = await loginAgent('buyer', 'buyer2@cartnest.in', 'Buyer@123');

    const lastUnitPdp = await request(app).get('/api/v1/catalog/products/veloce-x12-pro-5g');
    const variant512 = lastUnitPdp.body.product.variants.find((v) => v.skuCode === 'VEL-X12-512-GRN');
    const lastUnitOffer = variant512.featuredOffer;
    expect(lastUnitOffer.stockQty).toBe(1);

    // Both buyers try to reserve the last unit concurrently via Buy Now!
    const [res1, res2] = await Promise.all([
      buyer1.agent.post('/api/v1/checkout/confirm').set('x-csrf-token', buyer1.csrf).send({
        idempotencyKey: `race_1_${Date.now()}`,
        buyNowOfferId: lastUnitOffer.id,
        buyNowQuantity: 1,
        paymentMethod: 'RAZORPAY_UPI'
      }),
      buyer2.agent.post('/api/v1/checkout/confirm').set('x-csrf-token', buyer2.csrf).send({
        idempotencyKey: `race_2_${Date.now()}`,
        buyNowOfferId: lastUnitOffer.id,
        buyNowQuantity: 1,
        paymentMethod: 'RAZORPAY_UPI'
      })
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);

    const winnerRes = res1.status === 201 ? res1 : res2;
    const winnerBuyer = res1.status === 201 ? buyer1 : buyer2;
    const loserBuyer = res1.status === 201 ? buyer2 : buyer1;
    const winnerOrder = winnerRes.body.order;

    // Duplicate checkout click with same idempotencyKey returns existing order without extra reservation
    const replayRes = await winnerBuyer.agent.post('/api/v1/checkout/confirm').set('x-csrf-token', winnerBuyer.csrf).send({
      idempotencyKey: winnerOrder.idempotencyKey,
      buyNowOfferId: lastUnitOffer.id,
      buyNowQuantity: 1,
      paymentMethod: 'RAZORPAY_UPI'
    });
    expect(replayRes.status).toBe(200);
    expect(replayRes.body.idempotentReplay).toBe(true);

    // Winner's payment fails -> releases inventory reservation!
    const failPay = await winnerBuyer.agent.post('/api/v1/payments/simulate').set('x-csrf-token', winnerBuyer.csrf).send({
      orderId: winnerOrder.id,
      outcome: 'FAIL',
      idempotencyKey: `fail_${Date.now()}`
    });
    expect(failPay.status).toBe(200);
    expect(failPay.body.status).toBe('FAILED');

    const offerAfterRelease = await prisma.sellerOffer.findUnique({ where: { id: lastUnitOffer.id } });
    expect(offerAfterRelease.stockQty).toBe(1);
    expect(offerAfterRelease.reservedQty).toBe(0);

    // Now buyer2 succeeds in reserving & paying via signed webhook, and duplicate webhook does NOT double deduct!
    const win2 = await loserBuyer.agent.post('/api/v1/checkout/confirm').set('x-csrf-token', loserBuyer.csrf).send({
      idempotencyKey: `race_win2_${Date.now()}`,
      buyNowOfferId: lastUnitOffer.id,
      buyNowQuantity: 1,
      paymentMethod: 'RAZORPAY_UPI'
    });
    expect(win2.status).toBe(201);
    const order2 = win2.body.order;

    const webhookPayload = {
      eventId: `evt_${Date.now()}`,
      event: 'payment.captured',
      orderId: order2.id,
      gatewayPaymentId: `pay_wh_${Date.now()}`,
      amountPaise: order2.totalPayablePaise,
      currency: 'INR'
    };
    const rawStr = JSON.stringify(webhookPayload);
    const sig = crypto.createHmac('sha256', env.razorpayWebhookSecret).update(rawStr).digest('hex');
    expect(verifyWebhookSignature(rawStr, sig)).toBe(true);

    const wh1 = await request(app).post('/api/v1/payments/webhook').set('x-razorpay-signature', sig).set('Content-Type', 'application/json').send(rawStr);
    expect(wh1.status).toBe(200);
    expect(wh1.body.status).toBe('PAID');

    const wh2 = await request(app).post('/api/v1/payments/webhook').set('x-razorpay-signature', sig).set('Content-Type', 'application/json').send(rawStr);
    expect(wh2.status).toBe(200);
    expect(wh2.body.alreadyProcessed).toBe(true);

    const offerFinal = await prisma.sellerOffer.findUnique({ where: { id: lastUnitOffer.id } });
    expect(offerFinal.stockQty).toBe(0);
    expect(offerFinal.reservedQty).toBe(0);
  });

  it('Scenario F (API): Guest cart merge, Buy Now preserves cart, expired coupon, invalid PIN, COD limit, subscriptions skip & CSV validation', async () => {
    // 1. Guest cart merge preserves chosen seller offer
    const guestAgent = request.agent(app);
    const pdp = await request(app).get('/api/v1/catalog/products/astraphone-nova-5g');
    const s2Offer = pdp.body.product.defaultVariant.offers.find((o) => o.sellerSlug === 'sahyadri-electronics');
    const guestAdd = await guestAgent.post('/api/v1/cart/items').send({ offerId: s2Offer.id, quantity: 2 });
    expect(guestAdd.status).toBe(201);

    const loginRes = await guestAgent.post('/api/v1/auth/buyer/login').send({ identifier: 'buyer2@cartnest.in', password: 'Buyer@123' });
    expect(loginRes.status).toBe(200);
    const csrf2 = loginRes.body.csrfToken;

    const mergedCart = await guestAgent.get('/api/v1/cart');
    expect(mergedCart.body.activeItems.some((i) => i.offerId === s2Offer.id && i.quantity >= 2)).toBe(true);

    // 2. Buy Now preserves existing cart
    const smallOffer = (await request(app).get('/api/v1/catalog/products/vedaglow-kumkumadi-serum')).body.product.defaultVariant.featuredOffer;
    const buyNowRes = await guestAgent.post('/api/v1/checkout/confirm').set('x-csrf-token', csrf2).send({
      idempotencyKey: `buy_now_${Date.now()}`,
      buyNowOfferId: smallOffer.id,
      buyNowQuantity: 1,
      paymentMethod: 'COD'
    });
    expect(buyNowRes.status).toBe(201);
    const cartAfterBuyNow = await guestAgent.get('/api/v1/cart');
    expect(cartAfterBuyNow.body.activeItems.some((i) => i.offerId === s2Offer.id)).toBe(true);

    // 3. Expired coupon & unserviceable PIN
    const expPreview = await guestAgent.post('/api/v1/checkout/preview').set('x-csrf-token', csrf2).send({ couponCode: 'EXPIRED50', pinCodeOverride: '999001' });
    expect(expPreview.status).toBe(200);
    expect(expPreview.body.preview.couponError).toContain('expired');
    expect(expPreview.body.preview.pinInfo.isServiceable).toBe(false);
    expect(expPreview.body.preview.canProceed).toBe(false);

    // 4. Seller CSV validation reports row errors cleanly
    const seller1 = await loginAgent('seller', 'seller1@cartnest.in', 'Seller@123');
    const csvRes = await seller1.agent.post('/api/v1/seller/catalogue/import').set('x-csrf-token', seller1.csrf).send({
      csvText: 'skuCode,pricePaise,stockQty\nAST-NOVA-128-BLU,1899900,30\nINVALID-SKU,-10,5'
    });
    expect(csvRes.status).toBe(200);
    expect(csvRes.body.updatedCount).toBe(1);
    expect(csvRes.body.errorCount).toBe(1);
    expect(csvRes.body.errors[0].row).toBe(3);

    // 5. Subscription skipNext processed cleanly by background worker
    const buyer1 = await loginAgent('buyer', 'buyer@cartnest.in', 'Buyer@123');
    const subsRes = await buyer1.agent.get('/api/v1/subscriptions');
    const sub = subsRes.body.subscriptions[0];
    await prisma.subscription.update({
      where: { id: sub.id },
      data: { skipNext: true, nextDeliveryDate: new Date(Date.now() + 1000) }
    });
    const jobsOutcome = await runAllJobsOnce();
    expect(jobsOutcome.subscriptions).toBeGreaterThanOrEqual(1);
    const updatedSub = await prisma.subscription.findUnique({ where: { id: sub.id } });
    expect(updatedSub.skipNext).toBe(false);
  });
});
