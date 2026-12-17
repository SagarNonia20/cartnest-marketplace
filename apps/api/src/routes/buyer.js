import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { attachOptionalBuyer, requireAuth, getCookieOptions } from '../middleware/auth.js';
import { getOrCreateCart, getHydratedCart } from '../services/cartService.js';
import { searchCatalogProducts } from '../services/catalogService.js';
import { indianAddressSchema, STORE_CONFIG, formatINR, formatISTDateTime, isLanguageEnabled } from '@cartnest/shared';

const router = express.Router();

// Helper to resolve either authenticated buyer cart or guest cookie cart
async function resolveCartContext(req, res) {
  if (req.user) {
    const cart = await getOrCreateCart({ userId: req.user.id });
    return { cart, isGuest: false };
  }
  let guestToken = req.cookies?.cn_guest_cart || req.headers['x-guest-token'];
  if (!guestToken) {
    guestToken = crypto.randomBytes(16).toString('hex');
    res.cookie('cn_guest_cart', guestToken, getCookieOptions({ httpOnly: true, maxAgeMs: 30 * 86400000 }));
  }
  const cart = await getOrCreateCart({ guestToken });
  return { cart, isGuest: true, guestToken };
}

// ==========================================
// CART ROUTES (Guest & Authenticated)
// ==========================================
router.get(
  '/cart',
  attachOptionalBuyer,
  asyncHandler(async (req, res) => {
    const guestToken = req.cookies?.cn_guest_cart || req.headers['x-guest-token'];
    let cart = null;
    if (req.user) {
      cart = await prisma.cart.findUnique({ where: { userId: req.user.id } });
    } else if (guestToken) {
      cart = await prisma.cart.findUnique({ where: { guestToken } });
    }
    const pinCode = String(req.query.pinCode || req.user?.deliveryPinCode || '560100');
    const summary = await getHydratedCart(cart?.id, pinCode);
    res.json({ success: true, ...summary });
  })
);

router.post(
  '/cart/items',
  attachOptionalBuyer,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      offerId: z.string().min(1),
      quantity: z.number().int().min(1).max(99).default(1),
      isGift: z.boolean().optional().default(false),
      giftMessage: z.string().max(240).optional().default('')
    });
    const { offerId, quantity, isGift, giftMessage } = schema.parse(req.body);

    const offer = await prisma.sellerOffer.findUnique({
      where: { id: offerId },
      include: { seller: true }
    });
    if (!offer || offer.status !== 'PUBLISHED' || offer.seller.status !== 'APPROVED') {
      return res.status(404).json({ success: false, message: 'Offer is unavailable.' });
    }
    const available = Math.max(0, offer.stockQty - offer.reservedQty);
    if (available < quantity) {
      return res.status(409).json({ success: false, message: `Only ${available} unit(s) currently available.` });
    }

    const { cart } = await resolveCartContext(req, res);
    const existing = await prisma.cartItem.findUnique({
      where: { cartId_offerId_savedForLater: { cartId: cart.id, offerId, savedForLater: false } }
    });

    if (existing) {
      const nextQty = Math.min(99, existing.quantity + quantity);
      await prisma.cartItem.update({
        where: { id: existing.id },
        data: { quantity: nextQty, isSelected: true, isGift: isGift || existing.isGift, giftMessage: giftMessage || existing.giftMessage }
      });
    } else {
      await prisma.cartItem.create({
        data: { cartId: cart.id, offerId, quantity, isSelected: true, isGift, giftMessage }
      });
    }

    const summary = await getHydratedCart(cart.id, req.user?.deliveryPinCode || '560100');
    res.status(201).json({ success: true, ...summary });
  })
);

router.patch(
  '/cart/items/:id',
  attachOptionalBuyer,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      quantity: z.number().int().min(1).max(99).optional(),
      isSelected: z.boolean().optional(),
      isGift: z.boolean().optional(),
      giftMessage: z.string().max(240).optional(),
      savedForLater: z.boolean().optional()
    });
    const data = schema.parse(req.body);
    const { cart } = await resolveCartContext(req, res);

    const item = await prisma.cartItem.findFirst({ where: { id: req.params.id, cartId: cart.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Cart item not found.' });

    if (data.savedForLater !== undefined && data.savedForLater !== item.savedForLater) {
      const conflict = await prisma.cartItem.findUnique({
        where: {
          cartId_offerId_savedForLater: {
            cartId: cart.id,
            offerId: item.offerId,
            savedForLater: data.savedForLater
          }
        }
      });
      if (conflict) {
        await prisma.cartItem.update({
          where: { id: conflict.id },
          data: { quantity: conflict.quantity + item.quantity }
        });
        await prisma.cartItem.delete({ where: { id: item.id } });
      } else {
        await prisma.cartItem.update({ where: { id: item.id }, data });
      }
    } else {
      await prisma.cartItem.update({ where: { id: item.id }, data });
    }

    const summary = await getHydratedCart(cart.id, req.user?.deliveryPinCode || '560100');
    res.json({ success: true, ...summary });
  })
);

router.delete(
  '/cart/items/:id',
  attachOptionalBuyer,
  asyncHandler(async (req, res) => {
    const { cart } = await resolveCartContext(req, res);
    const item = await prisma.cartItem.findFirst({ where: { id: req.params.id, cartId: cart.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Cart item not found.' });

    await prisma.cartItem.delete({ where: { id: item.id } });
    const summary = await getHydratedCart(cart.id, req.user?.deliveryPinCode || '560100');
    res.json({
      success: true,
      removedItem: { offerId: item.offerId, quantity: item.quantity, isGift: item.isGift, giftMessage: item.giftMessage, savedForLater: item.savedForLater },
      ...summary
    });
  })
);

// ==========================================
// PROFILE, ADDRESSES, SESSIONS & NOTIFICATIONS
// ==========================================
router.get(
  '/account/profile',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const [addresses, sessions, notifications] = await Promise.all([
      prisma.address.findMany({ where: { userId: req.user.id }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] }),
      prisma.session.findMany({
        where: { userId: req.user.id, revokedAt: null },
        orderBy: { createdAt: 'desc' },
        select: { id: true, portal: true, userAgent: true, ipAddress: true, createdAt: true, expiresAt: true }
      }),
      prisma.notification.findMany({ where: { userId: req.user.id }, orderBy: { createdAt: 'desc' }, take: 30 })
    ]);
    res.json({ success: true, addresses, sessions, notifications });
  })
);

router.patch(
  '/account/profile',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      fullName: z.string().trim().min(2).max(100).optional(),
      locale: z.string().optional(),
      deliveryPinCode: z.string().regex(/^[1-9][0-9]{5}$/).optional(),
      notificationPrefs: z.record(z.any()).optional(),
      isBusinessAccount: z.boolean().optional(),
      businessName: z.string().max(120).optional(),
      businessGstin: z.string().max(15).optional()
    });
    const data = schema.parse(req.body);
    if (data.locale && !isLanguageEnabled(data.locale)) {
      return res.status(400).json({ success: false, message: 'Selected language translation pack is not enabled yet.' });
    }
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data
    });
    res.json({ success: true, user: updated });
  })
);

router.post(
  '/account/addresses',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = indianAddressSchema.parse(req.body);
    if (data.isDefault) {
      await prisma.address.updateMany({ where: { userId: req.user.id }, data: { isDefault: false } });
    }
    const address = await prisma.address.create({ data: { ...data, userId: req.user.id } });
    if (data.isDefault) {
      await prisma.user.update({ where: { id: req.user.id }, data: { deliveryPinCode: data.pinCode } });
    }
    res.status(201).json({ success: true, address });
  })
);

router.patch(
  '/account/addresses/:id',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.address.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Address not found' });
    const data = indianAddressSchema.partial().parse(req.body);
    if (data.isDefault) {
      await prisma.address.updateMany({ where: { userId: req.user.id }, data: { isDefault: false } });
    }
    const address = await prisma.address.update({ where: { id: existing.id }, data });
    res.json({ success: true, address });
  })
);

router.delete(
  '/account/addresses/:id',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    await prisma.address.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
    res.json({ success: true });
  })
);

router.post(
  '/account/notifications/read-all',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    await prisma.notification.updateMany({ where: { userId: req.user.id, isRead: false }, data: { isRead: true } });
    res.json({ success: true });
  })
);

// ==========================================
// WISHLISTS, ALERTS, REVIEWS & Q&A
// ==========================================
router.get(
  '/wishlists',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const wishlists = await prisma.wishlist.findMany({
      where: { userId: req.user.id },
      include: {
        items: {
          include: {
            product: {
              include: {
                brand: true,
                variants: { include: { offers: { where: { status: 'PUBLISHED' }, take: 1 } }, take: 1 }
              }
            },
            variant: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, wishlists });
  })
);

router.post(
  '/wishlists',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const { name, privacy } = z.object({
      name: z.string().trim().min(1).max(60),
      privacy: z.enum(['PRIVATE', 'SHARED', 'PUBLIC']).default('PRIVATE')
    }).parse(req.body);
    const shareSlug = privacy === 'PRIVATE' ? null : `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${crypto.randomBytes(3).toString('hex')}`;
    const wishlist = await prisma.wishlist.create({
      data: { userId: req.user.id, name, privacy, shareSlug }
    });
    res.status(201).json({ success: true, wishlist });
  })
);

router.post(
  '/wishlists/:id/items',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const wl = await prisma.wishlist.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!wl) return res.status(404).json({ success: false, message: 'Wishlist not found' });
    const { productId, variantId, note } = z.object({
      productId: z.string().min(1),
      variantId: z.string().nullable().optional(),
      note: z.string().max(160).optional()
    }).parse(req.body);
    const item = await prisma.wishlistItem.upsert({
      where: { wishlistId_productId_variantId: { wishlistId: wl.id, productId, variantId: variantId || null } },
      update: { note },
      create: { wishlistId: wl.id, productId, variantId: variantId || null, note }
    });
    res.status(201).json({ success: true, item });
  })
);

router.delete(
  '/wishlists/:id/items/:itemId',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const wl = await prisma.wishlist.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!wl) return res.status(404).json({ success: false, message: 'Wishlist not found' });
    await prisma.wishlistItem.deleteMany({ where: { id: req.params.itemId, wishlistId: wl.id } });
    res.json({ success: true });
  })
);

router.get(
  '/wishlists/shared/:shareSlug',
  asyncHandler(async (req, res) => {
    const wl = await prisma.wishlist.findUnique({
      where: { shareSlug: req.params.shareSlug },
      include: { items: { include: { product: { include: { variants: { take: 1, include: { offers: { take: 1 } } } } } } } }
    });
    if (!wl || wl.privacy === 'PRIVATE') return res.status(404).json({ success: false, message: 'Shared wishlist not found' });
    res.json({ success: true, wishlist: wl });
  })
);

router.get(
  '/alerts',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const alerts = await prisma.dealAlert.findMany({
      where: { userId: req.user.id },
      include: { product: { select: { slug: true, title: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, alerts });
  })
);

router.post(
  '/alerts',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = z.object({
      productId: z.string().min(1),
      variantId: z.string().optional(),
      alertType: z.enum(['PRICE_DROP', 'BACK_IN_STOCK']),
      targetPricePaise: z.number().int().positive().optional()
    }).parse(req.body);
    const alert = await prisma.dealAlert.create({
      data: { ...data, userId: req.user.id }
    });
    res.status(201).json({ success: true, alert });
  })
);

router.post(
  '/products/:id/reviews',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      rating: z.number().int().min(1).max(5),
      title: z.string().trim().min(3).max(120),
      body: z.string().trim().min(10).max(2000),
      mediaUrls: z.array(z.string()).max(4).optional().default([])
    });
    const data = schema.parse(req.body);

    const deliveredOrder = await prisma.orderItem.findFirst({
      where: {
        productId: req.params.id,
        order: { buyerId: req.user.id },
        subOrder: { fulfillmentStatus: 'DELIVERED' }
      }
    });

    const review = await prisma.review.upsert({
      where: { productId_userId: { productId: req.params.id, userId: req.user.id } },
      update: { ...data, isVerifiedPurchase: Boolean(deliveredOrder), orderId: deliveredOrder?.orderId || null },
      create: {
        productId: req.params.id,
        userId: req.user.id,
        orderId: deliveredOrder?.orderId || null,
        isVerifiedPurchase: Boolean(deliveredOrder),
        ...data
      }
    });

    // Recompute real aggregate rating & review count from stored visible reviews
    const agg = await prisma.review.aggregate({
      where: { productId: req.params.id, moderationStatus: 'VISIBLE' },
      _avg: { rating: true },
      _count: { rating: true }
    });
    await prisma.product.update({
      where: { id: req.params.id },
      data: {
        avgRating: Number((agg._avg.rating || data.rating).toFixed(1)),
        reviewCount: agg._count.rating
      }
    });

    res.status(201).json({ success: true, review });
  })
);

router.post(
  '/reviews/:id/helpful',
  asyncHandler(async (req, res) => {
    const review = await prisma.review.update({
      where: { id: req.params.id },
      data: { helpfulCount: { increment: 1 } }
    });
    res.json({ success: true, review });
  })
);

router.post(
  '/reviews/:id/report',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const review = await prisma.review.update({
      where: { id: req.params.id },
      data: { reportedCount: { increment: 1 }, moderationStatus: 'FLAGGED' }
    });
    res.json({ success: true, review });
  })
);

router.post(
  '/products/:id/questions',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const { question } = z.object({ question: z.string().trim().min(5).max(400) }).parse(req.body);
    const q = await prisma.productQuestion.create({
      data: { productId: req.params.id, userId: req.user.id, question }
    });
    res.status(201).json({ success: true, question: q });
  })
);

// ==========================================
// MEMBERSHIP, SUBSCRIPTIONS, WALLET & BUSINESS
// ==========================================
router.post(
  '/membership/subscribe',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const { plan } = z.object({
      plan: z.enum(['PLUS_MONTHLY', 'PLUS_QUARTERLY', 'PLUS_ANNUAL'])
    }).parse(req.body);
    const days = plan === 'PLUS_MONTHLY' ? 30 : plan === 'PLUS_QUARTERLY' ? 90 : 365;
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: {
        membershipTier: plan,
        membershipExpiresAt: new Date(Date.now() + days * 86400000),
        membershipAutoRenew: true
      }
    });
    res.json({ success: true, user: updated });
  })
);

router.post(
  '/membership/cancel',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const updated = await prisma.user.update({
      where: { id: req.user.id },
      data: { membershipTier: 'NONE', membershipAutoRenew: false }
    });
    res.json({ success: true, user: updated });
  })
);

router.get(
  '/subscriptions',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const subscriptions = await prisma.subscription.findMany({
      where: { userId: req.user.id },
      include: {
        address: true,
        offer: { include: { seller: true, variant: { include: { product: true } } } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, subscriptions });
  })
);

router.post(
  '/subscriptions',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = z.object({
      offerId: z.string().min(1),
      addressId: z.string().min(1),
      quantity: z.number().int().min(1).max(20).default(1),
      frequencyDays: z.number().int().min(7).max(90).default(30)
    }).parse(req.body);

    const address = await prisma.address.findFirst({ where: { id: data.addressId, userId: req.user.id } });
    if (!address) return res.status(404).json({ success: false, message: 'Address not found' });

    const sub = await prisma.subscription.create({
      data: {
        userId: req.user.id,
        offerId: data.offerId,
        addressId: data.addressId,
        quantity: data.quantity,
        frequencyDays: data.frequencyDays,
        nextDeliveryDate: new Date(Date.now() + data.frequencyDays * 86400000)
      }
    });
    res.status(201).json({ success: true, subscription: sub });
  })
);

router.patch(
  '/subscriptions/:id',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.subscription.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Subscription not found' });
    const data = z.object({
      skipNext: z.boolean().optional(),
      status: z.enum(['ACTIVE', 'PAUSED', 'CANCELLED']).optional(),
      frequencyDays: z.number().int().min(7).max(90).optional(),
      quantity: z.number().int().min(1).max(20).optional()
    }).parse(req.body);

    const updated = await prisma.subscription.update({ where: { id: existing.id }, data });
    res.json({ success: true, subscription: updated });
  })
);

router.get(
  '/account/wallet',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const transactions = await prisma.storeCreditTransaction.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' },
      take: 30
    });
    res.json({
      success: true,
      storeCreditPaise: req.user.storeCreditPaise,
      rewardPoints: req.user.rewardPoints,
      transactions
    });
  })
);

router.post(
  '/gift-cards/redeem',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const { code } = z.object({ code: z.string().trim().min(4) }).parse(req.body);
    const result = await prisma.$transaction(async (tx) => {
      const gc = await tx.giftCard.findUnique({ where: { code: code.toUpperCase() } });
      if (!gc || !gc.isActive || gc.remainingPaise <= 0) {
        throw Object.assign(new Error('Gift card is invalid or already redeemed.'), { statusCode: 400 });
      }
      const creditPaise = gc.remainingPaise;
      await tx.giftCard.update({
        where: { id: gc.id },
        data: { remainingPaise: 0, isActive: false, redeemedByUserId: req.user.id }
      });
      const user = await tx.user.update({
        where: { id: req.user.id },
        data: { storeCreditPaise: { increment: creditPaise } }
      });
      await tx.storeCreditTransaction.create({
        data: {
          userId: req.user.id,
          deltaPaise: creditPaise,
          balanceAfterPaise: user.storeCreditPaise,
          reason: `Gift card ${gc.code} redeemed`,
          referenceType: 'GIFT_CARD',
          referenceId: gc.id
        }
      });
      return { creditPaise, balancePaise: user.storeCreditPaise };
    });
    res.json({ success: true, ...result });
  })
);

router.get(
  '/business/approvals',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const approvals = await prisma.businessApprovalRequest.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, approvals });
  })
);

router.post(
  '/business/approvals',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = z.object({
      totalPaise: z.number().int().positive(),
      itemsSnapshot: z.array(z.any()).min(1)
    }).parse(req.body);
    const reqApproval = await prisma.businessApprovalRequest.create({
      data: { userId: req.user.id, ...data, status: 'PENDING' }
    });
    res.status(201).json({ success: true, approval: reqApproval });
  })
);

// ==========================================
// ORDERS, INVOICES, CANCELLATIONS, RETURNS & TICKETS
// ==========================================
router.get(
  '/orders',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const status = String(req.query.status || '').trim();
    const orders = await prisma.order.findMany({
      where: { buyerId: req.user.id },
      include: {
        subOrders: {
          include: {
            seller: { select: { id: true, storeName: true, slug: true } },
            items: true,
            shipmentEvents: { orderBy: { eventTime: 'asc' } }
          }
        },
        returns: true,
        refunds: true
      },
      orderBy: { createdAt: 'desc' }
    });

    const filtered = orders.filter((o) => {
      if (status && !o.subOrders.some((s) => s.fulfillmentStatus === status) && o.paymentStatus !== status) {
        return false;
      }
      if (q) {
        const hay = `${o.orderNumber} ${o.subOrders.map((s) => s.items.map((i) => i.productTitle).join(' ')).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    res.json({ success: true, orders: filtered });
  })
);

router.get(
  '/orders/:id',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findFirst({
      where: { id: req.params.id, buyerId: req.user.id },
      include: {
        subOrders: {
          include: {
            seller: { select: { id: true, storeName: true, slug: true, gstin: true, pickupAddress: true } },
            items: true,
            shipmentEvents: { orderBy: { eventTime: 'asc' } }
          }
        },
        payments: true,
        refunds: true,
        returns: true
      }
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found.' });
    res.json({ success: true, order });
  })
);

router.get(
  '/orders/:orderId/suborders/:subOrderId/invoice',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({ where: { id: req.params.orderId } });
    if (!order || order.buyerId !== req.user.id) {
      return res.status(403).json({ success: false, message: 'Access denied to this GST invoice.' });
    }
    const subOrder = await prisma.subOrder.findFirst({
      where: { id: req.params.subOrderId, orderId: order.id },
      include: { seller: true, items: true }
    });
    if (!subOrder) return res.status(404).json({ success: false, message: 'Sub-order invoice not found.' });

    const linesHtml = subOrder.items
      .map(
        (item) => `
      <tr>
        <td>${item.productTitle} (${item.variantTitle})</td>
        <td>${item.skuCode}</td>
        <td>${item.quantity}</td>
        <td>${formatINR(item.taxableValuePaise)}</td>
        <td>${(item.gstRateBps / 100).toFixed(0)}% (${formatINR(item.gstAmountPaise)})</td>
        <td>${formatINR(item.netPaidPaise)}</td>
      </tr>`
      )
      .join('');

    const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Tax Invoice ${subOrder.invoiceNumber}</title>
      <style>body{font-family:Arial,sans-serif;padding:24px;max-width:860px;margin:auto;color:#111}table{width:100%;border-collapse:collapse;margin:16px 0}th,td{border:1px solid #cbd5e1;padding:8px;text-align:left}th{background:#f8fafc}</style></head>
      <body>
      <h1>TAX INVOICE · ${subOrder.invoiceNumber}</h1>
      <p><strong>Marketplace:</strong> ${STORE_CONFIG.legalEntityName} | <strong>Order:</strong> ${order.orderNumber} | <strong>Date:</strong> ${formatISTDateTime(order.createdAt)}</p>
      <p><strong>Sold By:</strong> ${subOrder.seller.legalName} (GSTIN: ${subOrder.seller.gstin})<br/>${subOrder.seller.pickupAddress}</p>
      <p><strong>Ship To:</strong> ${order.addressSnapshot.fullName}, ${order.addressSnapshot.line1}, ${order.addressSnapshot.line2}, ${order.addressSnapshot.city}, ${order.addressSnapshot.state} - ${order.addressSnapshot.pinCode}</p>
      ${order.businessGstin ? `<p><strong>Buyer Business GSTIN:</strong> ${order.businessGstin}</p>` : ''}
      <table><thead><tr><th>Item</th><th>SKU</th><th>Qty</th><th>Taxable Value</th><th>GST (Inclusive)</th><th>Total</th></tr></thead><tbody>${linesHtml}</tbody></table>
      <p><strong>Shipping Allocated:</strong> ${formatINR(subOrder.shippingAllocatedPaise)} | <strong>Net Invoice Total:</strong> ${formatINR(subOrder.netTotalPaise)}</p>
      </body></html>`;

    if (req.query.format === 'json') {
      return res.json({ success: true, invoiceNumber: subOrder.invoiceNumber, order, subOrder });
    }
    res.set('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  })
);

router.post(
  '/orders/:orderId/items/:itemId/cancel',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findFirst({ where: { id: req.params.orderId, buyerId: req.user.id } });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const item = await prisma.orderItem.findFirst({
      where: { id: req.params.itemId, orderId: order.id },
      include: { subOrder: true }
    });
    if (!item || item.status !== 'ACTIVE') {
      return res.status(400).json({ success: false, message: 'Item cannot be cancelled.' });
    }
    if (['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(item.subOrder.fulfillmentStatus)) {
      return res.status(400).json({ success: false, message: 'Item already shipped; please initiate a return after delivery.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.orderItem.update({ where: { id: item.id }, data: { status: 'CANCELLED' } });
      await tx.sellerOffer.update({ where: { id: item.offerId }, data: { stockQty: { increment: item.quantity } } });
      await tx.subOrder.update({ where: { id: item.subOrderId }, data: { fulfillmentStatus: 'CANCELLED' } });
    });

    res.json({ success: true, message: 'Item cancelled and inventory restored.' });
  })
);

router.post(
  '/orders/:orderId/returns',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const schema = z.object({
      orderItemId: z.string().min(1),
      type: z.enum(['RETURN', 'EXCHANGE', 'REPLACEMENT']).default('RETURN'),
      reason: z.string().trim().min(3).max(120),
      description: z.string().trim().min(5).max(1000),
      quantity: z.number().int().min(1).default(1),
      pickupSlot: z.string().optional(),
      evidenceUrls: z.array(z.string()).max(4).optional().default([])
    });
    const data = schema.parse(req.body);

    const orderItem = await prisma.orderItem.findFirst({
      where: { id: data.orderItemId, orderId: req.params.orderId, order: { buyerId: req.user.id } },
      include: { subOrder: true, order: true }
    });
    if (!orderItem) return res.status(404).json({ success: false, message: 'Order item not found' });
    if (orderItem.subOrder.fulfillmentStatus !== 'DELIVERED') {
      return res.status(400).json({ success: false, message: 'Returns can only be requested after delivery.' });
    }
    if (orderItem.returnedQty + data.quantity > orderItem.quantity) {
      return res.status(400).json({ success: false, message: 'Return quantity exceeds remaining delivered units.' });
    }

    const product = await prisma.product.findUnique({ where: { id: orderItem.productId } });
    if (product && (!product.isReturnable || (orderItem.subOrder.deliveredAt && Date.now() - orderItem.subOrder.deliveredAt.getTime() > product.returnWindowDays * 86400000))) {
      return res.status(400).json({ success: false, message: `Return window (${product.returnWindowDays} days) has expired or item is non-returnable.` });
    }

    const unitNetPaise = Math.round(orderItem.netPaidPaise / orderItem.quantity);
    const refundAmountPaise = data.quantity === orderItem.quantity ? orderItem.netPaidPaise : unitNetPaise * data.quantity;

    const rr = await prisma.returnRequest.create({
      data: {
        returnNumber: `RET-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`,
        orderId: orderItem.orderId,
        subOrderId: orderItem.subOrderId,
        orderItemId: orderItem.id,
        buyerId: req.user.id,
        sellerId: orderItem.sellerId,
        type: data.type,
        reason: data.reason,
        description: data.description,
        evidenceUrls: data.evidenceUrls,
        quantity: data.quantity,
        refundAmountPaise,
        pickupSlot: data.pickupSlot || 'Tomorrow 10:00 AM - 2:00 PM',
        status: 'REQUESTED'
      }
    });

    await prisma.subOrder.update({
      where: { id: orderItem.subOrderId },
      data: { fulfillmentStatus: 'RETURN_REQUESTED' }
    });

    res.status(201).json({ success: true, returnRequest: rr });
  })
);

router.get(
  '/tickets',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const tickets = await prisma.supportTicket.findMany({
      where: { userId: req.user.id },
      orderBy: { updatedAt: 'desc' }
    });
    res.json({ success: true, tickets });
  })
);

router.post(
  '/tickets',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = z.object({
      sellerId: z.string().optional(),
      orderId: z.string().optional(),
      category: z.string().min(2),
      subject: z.string().min(4).max(160),
      message: z.string().min(5).max(2000)
    }).parse(req.body);

    const ticket = await prisma.supportTicket.create({
      data: {
        ticketNumber: `TKT-${Math.floor(100000 + Math.random() * 900000)}`,
        userId: req.user.id,
        sellerId: data.sellerId || null,
        orderId: data.orderId || null,
        category: data.category,
        subject: data.subject,
        messages: [{ senderRole: 'BUYER', senderName: req.user.fullName, body: data.message, sentAt: new Date().toISOString() }]
      }
    });
    res.status(201).json({ success: true, ticket });
  })
);

router.post(
  '/tickets/:id/escalate',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.findFirst({ where: { id: req.params.id, userId: req.user.id } });
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
    const msgs = Array.isArray(ticket.messages) ? ticket.messages : [];
    const updated = await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status: 'ESCALATED',
        priority: 'HIGH',
        messages: [...msgs, { senderRole: 'BUYER', body: req.body.reason || 'Escalated to Marketplace Resolution Team', sentAt: new Date().toISOString() }]
      }
    });
    res.json({ success: true, ticket: updated });
  })
);

// ==========================================
// GROUNDED SHOPPING ASSISTANT & SANDBOX SERVICES
// ==========================================
router.post(
  '/assistant/query',
  asyncHandler(async (req, res) => {
    const { prompt = '', maxPriceRupees, department, pinCode = '560100' } = req.body || {};
    const searchRes = await searchCatalogProducts({
      q: String(prompt).replace(/\b(under|below|best|compare|find|show|me|for|inr|rs|rupees)\b/gi, ' ').trim(),
      department: department || '',
      maxPrice: maxPriceRupees ? Number(maxPriceRupees) * 100 : undefined,
      limit: 5,
      pinCode
    });

    const matches = searchRes.items.length
      ? searchRes.items
      : (await searchCatalogProducts({ sort: 'featured', limit: 4, pinCode })).items;

    const lines = matches.map(
      (p) =>
        `• **${p.title}** (${p.brand.name}) — ${formatINR(p.pricePaise)} (MRP ${formatINR(p.mrpPaise)}, ${p.discountPercent}% off), ★ ${p.avgRating} (${p.reviewCount} reviews), Delivery in ~${p.deliveryDays || 3} day(s).`
    );

    res.json({
      success: true,
      mode: 'GROUNDED_LOCAL_CATALOG',
      answer:
        matches.length > 0
          ? `Here are verified CartNest catalogue matches grounded in live seller pricing and delivery data for PIN ${pinCode}:\n\n${lines.join('\n')}`
          : 'No exact matches found in the live catalog for that query.',
      products: matches.map((m) => ({
        id: m.id,
        slug: m.slug,
        title: m.title,
        imageUrl: m.imageUrl,
        pricePaise: m.pricePaise,
        mrpPaise: m.mrpPaise,
        avgRating: m.avgRating,
        reviewCount: m.reviewCount,
        deliveryDays: m.deliveryDays,
        url: `/product/${m.slug}`
      }))
    });
  })
);

router.get(
  '/services/bookings',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const bookings = await prisma.sandboxServiceBooking.findMany({
      where: { userId: req.user.id },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, bookings });
  })
);

router.post(
  '/services/bookings',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    const data = z.object({
      serviceType: z.enum(['RECHARGE', 'BILL_PAY', 'TRAVEL', 'EBOOK', 'AUDIOBOOK', 'MUSIC', 'VIDEO']),
      title: z.string().min(2).max(160),
      amountPaise: z.number().int().nonnegative(),
      details: z.record(z.any()).optional().default({})
    }).parse(req.body);

    const booking = await prisma.sandboxServiceBooking.create({
      data: {
        userId: req.user.id,
        serviceType: data.serviceType,
        title: data.title,
        amountPaise: data.amountPaise,
        details: { ...data.details, sandboxNotice: 'Simulated Demo Transaction — Not a live financial/travel/streaming provider.' },
        referenceCode: `SBX-${data.serviceType.slice(0, 3)}-${Math.floor(100000 + Math.random() * 900000)}`,
        status: 'SANDBOX_CONFIRMED'
      }
    });
    res.status(201).json({ success: true, booking });
  })
);

export default router;
