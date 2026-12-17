import express from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { previewCheckout, confirmCheckout } from '../services/checkoutService.js';
import {
  createPaymentOrder,
  finalizePaymentAttempt,
  signRazorpayOrderPayment,
  verifyWebhookSignature,
  retryOrderPayment
} from '../services/paymentService.js';
import { safeEqualString } from '../utils/crypto.js';

const router = express.Router();

const previewSchema = z.object({
  addressId: z.string().optional(),
  pinCodeOverride: z.string().optional(),
  deliverySpeed: z.enum(['STANDARD', 'EXPRESS', 'SCHEDULED_GROCERY']).default('STANDARD'),
  deliverySlotLabel: z.string().optional(),
  couponCode: z.string().optional(),
  useStoreCredit: z.boolean().optional().default(false),
  giftCardCode: z.string().optional(),
  buyNowOfferId: z.string().nullable().optional(),
  buyNowQuantity: z.number().int().min(1).max(99).optional()
});

router.post(
  '/checkout/preview',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = previewSchema.parse(req.body || {});
    const preview = await previewCheckout({
      userId: req.user.id,
      ...data
    });
    res.json({ success: true, preview });
  })
);

const confirmSchema = previewSchema.extend({
  idempotencyKey: z.string().min(8).max(120),
  expectedTotalPaise: z.number().int().nonnegative().optional(),
  paymentMethod: z.enum([
    'RAZORPAY_UPI',
    'RAZORPAY_CARD',
    'RAZORPAY_NETBANKING',
    'RAZORPAY_WALLET',
    'RAZORPAY_EMI',
    'COD',
    'STORE_CREDIT'
  ]),
  businessGstin: z.string().optional()
});

router.post(
  '/checkout/confirm',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = confirmSchema.parse(req.body);
    const result = await confirmCheckout({
      userId: req.user.id,
      ...data
    });

    if (result.totalChanged) {
      return res.status(409).json({
        success: false,
        code: 'TOTAL_CHANGED',
        message: 'Order pricing or fees updated. Please review and accept the new total.',
        preview: result.preview
      });
    }

    res.status(result.idempotentReplay ? 200 : 201).json({
      success: true,
      order: result.order,
      idempotentReplay: result.idempotentReplay
    });
  })
);

router.post(
  '/payments/create-order',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const { orderId } = z.object({ orderId: z.string().min(1) }).parse(req.body);
    const gatewayOrder = await createPaymentOrder({ orderId, userId: req.user.id });
    res.json({ success: true, paymentOrder: gatewayOrder });
  })
);

router.post(
  '/payments/verify',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      orderId: z.string().min(1),
      gatewayOrderId: z.string().min(1),
      gatewayPaymentId: z.string().min(1),
      signature: z.string().min(1),
      amountPaise: z.number().int().positive(),
      currency: z.string().default('INR'),
      idempotencyKey: z.string().optional()
    });
    const payload = schema.parse(req.body);
    const expected = signRazorpayOrderPayment(payload.gatewayOrderId, payload.gatewayPaymentId);
    if (!safeEqualString(expected, payload.signature)) {
      return res.status(400).json({ success: false, message: 'Invalid Razorpay payment signature.' });
    }

    const result = await finalizePaymentAttempt({
      orderId: payload.orderId,
      gatewayOrderId: payload.gatewayOrderId,
      gatewayPaymentId: payload.gatewayPaymentId,
      amountPaise: payload.amountPaise,
      currency: payload.currency,
      outcome: 'SUCCESS',
      idempotencyKey: payload.idempotencyKey,
      rawPayload: payload
    });

    res.json({ success: true, ...result });
  })
);

router.post(
  '/payments/simulate',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    if (!env.enableDevShortcuts && env.paymentMode !== 'simulator') {
      return res.status(403).json({ success: false, message: 'Payment simulator is disabled in live production mode.' });
    }
    const schema = z.object({
      orderId: z.string().min(1),
      gatewayOrderId: z.string().optional(),
      outcome: z.enum(['SUCCESS', 'FAIL', 'CANCEL', 'PENDING']),
      idempotencyKey: z.string().optional()
    });
    const data = schema.parse(req.body);
    const gatewayPaymentId = data.outcome === 'SUCCESS' ? `pay_sim_${data.idempotencyKey || Date.now()}` : undefined;

    const result = await finalizePaymentAttempt({
      orderId: data.orderId,
      gatewayOrderId: data.gatewayOrderId,
      gatewayPaymentId,
      outcome: data.outcome,
      idempotencyKey: data.idempotencyKey,
      rawPayload: { simulated: true, outcome: data.outcome }
    });

    res.json({ success: true, simulated: true, ...result });
  })
);

router.post(
  '/payments/webhook',
  asyncHandler(async (req, res) => {
    const signature = req.headers['x-razorpay-signature'];
    const rawBody = req.rawBody || JSON.stringify(req.body);
    if (!verifyWebhookSignature(rawBody, signature)) {
      return res.status(401).json({ success: false, message: 'Invalid webhook signature.' });
    }

    const schema = z.object({
      eventId: z.string().min(1),
      event: z.enum(['payment.captured', 'payment.failed']),
      orderId: z.string().min(1),
      gatewayOrderId: z.string().optional(),
      gatewayPaymentId: z.string().optional(),
      amountPaise: z.number().int().positive(),
      currency: z.string().default('INR')
    });
    const data = schema.parse(req.body);

    const result = await finalizePaymentAttempt({
      orderId: data.orderId,
      gatewayOrderId: data.gatewayOrderId,
      gatewayPaymentId: data.gatewayPaymentId,
      amountPaise: data.amountPaise,
      currency: data.currency,
      outcome: data.event === 'payment.captured' ? 'SUCCESS' : 'FAIL',
      idempotencyKey: `webhook_${data.eventId}`,
      rawPayload: req.body
    });

    res.json({ success: true, ...result });
  })
);

router.post(
  '/orders/:id/retry-payment',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const order = await retryOrderPayment({ orderId: req.params.id, userId: req.user.id });
    res.json({ success: true, order });
  })
);

export default router;
