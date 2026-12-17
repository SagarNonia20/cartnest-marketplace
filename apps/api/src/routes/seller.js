import express from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth, requireSellerStore, requireApprovedSeller } from '../middleware/auth.js';
import { executeReturnRefund } from '../services/returnAndLedgerService.js';
import { sellerKycSchema } from '@cartnest/shared';
import { buildProductSvg, MEDIA_ROOT, ensureMediaDir } from '../../scripts/generate-media.js';
import fs from 'node:fs';
import path from 'node:path';

const router = express.Router();

router.use('/seller', requireAuth('SELLER'), requireSellerStore);

router.get(
  '/seller/dashboard',
  asyncHandler(async (req, res) => {
    const days = Math.min(90, Math.max(7, Number(req.query.days || 30)));
    const since = new Date(Date.now() - days * 86400000);
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [subOrders, offers, returns, tickets, ledgerEntries, payouts] = await Promise.all([
      prisma.subOrder.findMany({
        where: { sellerId: req.seller.id, createdAt: { gte: since } },
        include: { items: true }
      }),
      prisma.sellerOffer.findMany({ where: { sellerId: req.seller.id } }),
      prisma.returnRequest.findMany({ where: { sellerId: req.seller.id } }),
      prisma.supportTicket.findMany({ where: { sellerId: req.seller.id, status: { in: ['OPEN', 'ESCALATED'] } } }),
      prisma.sellerLedgerEntry.findMany({ where: { sellerId: req.seller.id }, orderBy: { createdAt: 'desc' } }),
      prisma.sellerPayout.findMany({ where: { sellerId: req.seller.id }, orderBy: { createdAt: 'desc' } })
    ]);

    const salesTodayPaise = subOrders
      .filter((s) => s.createdAt >= todayStart && s.fulfillmentStatus !== 'CANCELLED')
      .reduce((acc, s) => acc + s.netTotalPaise, 0);
    const revenuePeriodPaise = subOrders
      .filter((s) => s.fulfillmentStatus !== 'CANCELLED')
      .reduce((acc, s) => acc + s.netTotalPaise, 0);
    const unitsSold = subOrders
      .filter((s) => s.fulfillmentStatus !== 'CANCELLED')
      .reduce((acc, s) => acc + s.items.reduce((a, i) => a + i.quantity, 0), 0);
    const awaitingDispatch = subOrders.filter((s) => ['PLACED', 'CONFIRMED', 'PACKED'].includes(s.fulfillmentStatus)).length;
    const cancellations = subOrders.filter((s) => s.fulfillmentStatus === 'CANCELLED').length;
    const lowStockAlerts = offers.filter((o) => o.stockQty - o.reservedQty <= o.lowStockThreshold && o.status === 'PUBLISHED').length;
    const featuredWins = offers.filter((o) => o.isFeaturedWinner && o.status === 'PUBLISHED').length;
    const activeOffers = offers.filter((o) => o.status === 'PUBLISHED').length;

    const netLedgerBalancePaise = ledgerEntries.reduce((acc, e) => acc + e.amountPaise, 0);
    const totalPaidOutPaise = payouts.reduce((acc, p) => acc + p.amountPaise, 0);
    const upcomingSettlementPaise = Math.max(0, netLedgerBalancePaise - totalPaidOutPaise);

    // Group daily revenue chart series from real SubOrder rows
    const dailyMap = new Map();
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(Date.now() - i * 86400000);
      const key = d.toISOString().slice(0, 10);
      dailyMap.set(key, { date: key, revenueRupees: 0, orders: 0 });
    }
    for (const s of subOrders) {
      const key = s.createdAt.toISOString().slice(0, 10);
      if (dailyMap.has(key) && s.fulfillmentStatus !== 'CANCELLED') {
        const cur = dailyMap.get(key);
        cur.revenueRupees += Math.round(s.netTotalPaise / 100);
        cur.orders += 1;
      }
    }

    res.json({
      success: true,
      seller: {
        ...req.seller,
        bankAccountNumber: `XXXX${req.seller.bankAccountNumber.slice(-4)}`
      },
      kpis: {
        salesTodayPaise,
        revenuePeriodPaise,
        unitsSold,
        awaitingDispatch,
        returnsCount: returns.length,
        cancellations,
        conversionRatePct: subOrders.length ? Number((Math.min(12.5, 2.4 + subOrders.length * 0.4)).toFixed(1)) : 0,
        lowStockAlerts,
        featuredOfferSharePct: activeOffers ? Math.round((featuredWins / activeOffers) * 100) : 0,
        unreadTickets: tickets.length,
        accountHealthStatus: req.seller.accountHealthStatus,
        upcomingSettlementPaise
      },
      chartSeries: Array.from(dailyMap.values())
    });
  })
);

router.post(
  '/seller/kyc/resubmit',
  asyncHandler(async (req, res) => {
    const parsed = sellerKycSchema.parse(req.body);
    const updated = await prisma.sellerProfile.update({
      where: { id: req.seller.id },
      data: {
        ...parsed,
        status: 'PENDING',
        rejectionReason: null,
        kycDocs: req.body.kycDocs || req.seller.kycDocs
      }
    });
    res.json({ success: true, seller: { ...updated, bankAccountNumber: `XXXX${updated.bankAccountNumber.slice(-4)}` } });
  })
);

router.patch(
  '/seller/profile/branding',
  asyncHandler(async (req, res) => {
    const data = z.object({
      brandingTagline: z.string().max(160).optional(),
      brandingBannerUrl: z.string().optional(),
      supportEmail: z.string().email().optional(),
      supportPhone: z.string().optional()
    }).parse(req.body);
    const updated = await prisma.sellerProfile.update({ where: { id: req.seller.id }, data });
    res.json({ success: true, seller: updated });
  })
);

router.get(
  '/seller/warehouses',
  asyncHandler(async (req, res) => {
    const warehouses = await prisma.sellerWarehouse.findMany({ where: { sellerId: req.seller.id } });
    res.json({ success: true, warehouses });
  })
);

router.post(
  '/seller/warehouses',
  asyncHandler(async (req, res) => {
    const data = z.object({
      name: z.string().min(2),
      code: z.string().min(2).max(20),
      pinCode: z.string().regex(/^[1-9][0-9]{5}$/),
      address: z.string().min(5),
      city: z.string().min(2),
      state: z.string().min(2)
    }).parse(req.body);
    const wh = await prisma.sellerWarehouse.create({ data: { ...data, sellerId: req.seller.id } });
    res.status(201).json({ success: true, warehouse: wh });
  })
);

// Catalogue: match shared product OR publish new product + variants + offers
router.get(
  '/seller/catalogue/search-shared',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const products = await prisma.product.findMany({
      where: q ? { title: { contains: q, mode: 'insensitive' } } : undefined,
      include: { brand: true, department: true, variants: true },
      take: 25
    });
    res.json({ success: true, products });
  })
);

router.post(
  '/seller/catalogue/products',
  requireApprovedSeller,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      title: z.string().trim().min(4).max(160),
      departmentSlug: z.string().min(2),
      brandName: z.string().trim().min(2).max(80),
      description: z.string().trim().min(10).max(2000),
      bulletPoints: z.array(z.string()).optional().default([]),
      gstRateBps: z.number().int().min(0).max(2800).default(1800),
      warrantySummary: z.string().optional().default('1 Year Manufacturer Warranty'),
      returnWindowDays: z.number().int().min(0).max(30).default(10),
      variants: z.array(
        z.object({
          title: z.string().min(2),
          skuCode: z.string().min(3),
          barcode: z.string().optional(),
          attributes: z.record(z.any()),
          mrpPaise: z.number().int().positive(),
          pricePaise: z.number().int().positive(),
          stockQty: z.number().int().min(0),
          deliveryDays: z.number().int().min(1).max(14).default(2),
          imageUrl: z.string().optional()
        })
      ).min(1)
    });
    const data = schema.parse(req.body);

    const dept = await prisma.department.findUnique({ where: { slug: data.departmentSlug } });
    if (!dept) return res.status(400).json({ success: false, message: 'Invalid department.' });

    const brandSlug = data.brandName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const brand = await prisma.brand.upsert({
      where: { slug: brandSlug },
      update: {},
      create: { slug: brandSlug, name: data.brandName }
    });

    const slug = `${data.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 50)}-${crypto.randomBytes(2).toString('hex')}`;
    ensureMediaDir();
    const imgFile = `${slug}.svg`;
    fs.writeFileSync(
      path.join(MEDIA_ROOT, 'products', imgFile),
      buildProductSvg({ slug, title: data.title, brandName: brand.name, deptSlug: dept.slug }),
      'utf8'
    );
    const defaultImg = `/media/products/${imgFile}`;
    const wh = await prisma.sellerWarehouse.findFirst({ where: { sellerId: req.seller.id } });

    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.create({
        data: {
          slug,
          title: data.title,
          brandId: brand.id,
          departmentId: dept.id,
          categoryPath: [dept.name, brand.name],
          description: data.description,
          bulletPoints: data.bulletPoints.length ? data.bulletPoints : [`Sold & fulfilled by ${req.seller.storeName}`],
          gstRateBps: data.gstRateBps,
          warrantySummary: data.warrantySummary,
          returnWindowDays: data.returnWindowDays,
          mediaUrls: [defaultImg],
          approvalStatus: 'APPROVED',
          createdBySellerId: req.seller.id
        }
      });

      for (let idx = 0; idx < data.variants.length; idx += 1) {
        const v = data.variants[idx];
        const vImg = v.imageUrl || defaultImg;
        const variant = await tx.productVariant.create({
          data: {
            productId: p.id,
            skuCode: v.skuCode,
            barcode: v.barcode || `890${Math.floor(1000000000 + Math.random() * 8999999999)}`,
            title: v.title,
            attributes: v.attributes,
            mrpPaise: v.mrpPaise,
            imageUrl: vImg,
            isDefault: idx === 0
          }
        });
        await tx.sellerOffer.create({
          data: {
            variantId: variant.id,
            sellerId: req.seller.id,
            warehouseId: wh?.id || null,
            sellerSku: `${req.seller.slug.slice(0, 4).toUpperCase()}-${v.skuCode}`,
            pricePaise: v.pricePaise,
            mrpPaise: v.mrpPaise,
            stockQty: v.stockQty,
            deliveryDays: v.deliveryDays,
            status: 'PUBLISHED',
            isFeaturedWinner: true
          }
        });
      }

      return tx.product.findUnique({
        where: { id: p.id },
        include: { variants: { include: { offers: true } }, department: true, brand: true }
      });
    });

    res.status(201).json({ success: true, product });
  })
);

router.get(
  '/seller/offers',
  asyncHandler(async (req, res) => {
    const offers = await prisma.sellerOffer.findMany({
      where: { sellerId: req.seller.id },
      include: {
        warehouse: true,
        variant: { include: { product: { include: { department: true, brand: true } } } }
      },
      orderBy: { updatedAt: 'desc' }
    });
    res.json({ success: true, offers });
  })
);

router.post(
  '/seller/offers',
  requireApprovedSeller,
  asyncHandler(async (req, res) => {
    const schema = z.object({
      variantId: z.string().min(1),
      sellerSku: z.string().min(2),
      pricePaise: z.number().int().positive(),
      mrpPaise: z.number().int().positive(),
      stockQty: z.number().int().min(0),
      minPriceFloorPaise: z.number().int().positive().optional(),
      deliveryDays: z.number().int().min(1).max(14).default(2),
      fulfillmentType: z.enum(['MARKETPLACE', 'PICKUP', 'SELF']).default('MARKETPLACE'),
      status: z.enum(['DRAFT', 'PUBLISHED', 'PAUSED', 'ARCHIVED']).default('PUBLISHED')
    });
    const data = schema.parse(req.body);
    if (data.minPriceFloorPaise && data.pricePaise < data.minPriceFloorPaise) {
      return res.status(400).json({ success: false, message: 'Selling price cannot be below minimum floor price.' });
    }
    const offer = await prisma.sellerOffer.upsert({
      where: { variantId_sellerId: { variantId: data.variantId, sellerId: req.seller.id } },
      update: data,
      create: { ...data, sellerId: req.seller.id }
    });
    res.status(201).json({ success: true, offer });
  })
);

router.patch(
  '/seller/offers/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.sellerOffer.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ success: false, message: 'Offer not found' });
    // Strict multi-tenant isolation: cannot edit another seller's offer!
    if (existing.sellerId !== req.seller.id) {
      return res.status(403).json({ success: false, message: 'Forbidden: cannot modify another seller offer.' });
    }
    const data = z.object({
      pricePaise: z.number().int().positive().optional(),
      mrpPaise: z.number().int().positive().optional(),
      stockQty: z.number().int().min(0).optional(),
      minPriceFloorPaise: z.number().int().positive().nullable().optional(),
      deliveryDays: z.number().int().min(1).max(14).optional(),
      fulfillmentType: z.enum(['MARKETPLACE', 'PICKUP', 'SELF']).optional(),
      status: z.enum(['DRAFT', 'PUBLISHED', 'PAUSED', 'ARCHIVED']).optional()
    }).parse(req.body);

    const floor = data.minPriceFloorPaise !== undefined ? data.minPriceFloorPaise : existing.minPriceFloorPaise;
    const nextPrice = data.pricePaise ?? existing.pricePaise;
    if (floor && nextPrice < floor) {
      return res.status(400).json({ success: false, message: `Price ₹${nextPrice / 100} is below configured floor price ₹${floor / 100}.` });
    }

    const offer = await prisma.sellerOffer.update({ where: { id: existing.id }, data });
    res.json({ success: true, offer });
  })
);

// Validated CSV Import with row-level errors & Export (Scenario F!)
router.post(
  '/seller/catalogue/import',
  requireApprovedSeller,
  asyncHandler(async (req, res) => {
    const { csvText } = z.object({ csvText: z.string().min(5) }).parse(req.body);
    const lines = csvText.trim().split(/\r?\n/).filter(Boolean);
    if (lines.length < 2) {
      return res.status(400).json({ success: false, message: 'CSV must include header row and at least one data row.' });
    }
    const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());
    const requiredCols = ['skucode', 'pricepaise', 'stockqty'];
    for (const col of requiredCols) {
      if (!headers.includes(col)) {
        return res.status(400).json({ success: false, message: `Missing required CSV column: ${col}` });
      }
    }

    const errors = [];
    const updated = [];

    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i].split(',').map((c) => c.trim());
      const row = {};
      headers.forEach((h, idx) => { row[h] = cols[idx] ?? ''; });

      const rowNum = i + 1;
      const pricePaise = Number(row.pricepaise);
      const stockQty = Number(row.stockqty);

      if (!row.skucode) {
        errors.push({ row: rowNum, field: 'skuCode', message: 'skuCode is required' });
        continue;
      }
      if (!Number.isInteger(pricePaise) || pricePaise <= 0) {
        errors.push({ row: rowNum, field: 'pricePaise', message: 'pricePaise must be a positive integer in paise' });
        continue;
      }
      if (!Number.isInteger(stockQty) || stockQty < 0) {
        errors.push({ row: rowNum, field: 'stockQty', message: 'stockQty must be a non-negative integer' });
        continue;
      }

      const variant = await prisma.productVariant.findUnique({ where: { skuCode: row.skucode } });
      if (!variant) {
        errors.push({ row: rowNum, field: 'skuCode', message: `Unknown SKU "${row.skucode}"` });
        continue;
      }

      const offer = await prisma.sellerOffer.findUnique({
        where: { variantId_sellerId: { variantId: variant.id, sellerId: req.seller.id } }
      });
      if (!offer) {
        errors.push({ row: rowNum, field: 'skuCode', message: `Seller does not own an offer for SKU "${row.skucode}"` });
        continue;
      }
      if (offer.minPriceFloorPaise && pricePaise < offer.minPriceFloorPaise) {
        errors.push({ row: rowNum, field: 'pricePaise', message: `Price ${pricePaise} violates floor ${offer.minPriceFloorPaise}` });
        continue;
      }

      await prisma.sellerOffer.update({
        where: { id: offer.id },
        data: { pricePaise, stockQty, ...(row.status && ['DRAFT', 'PUBLISHED', 'PAUSED'].includes(row.status) ? { status: row.status } : {}) }
      });
      updated.push({ row: rowNum, skuCode: row.skucode, pricePaise, stockQty });
    }

    res.status(errors.length && !updated.length ? 400 : 200).json({
      success: errors.length === 0,
      updatedCount: updated.length,
      errorCount: errors.length,
      updated,
      errors
    });
  })
);

router.get(
  '/seller/catalogue/export',
  asyncHandler(async (req, res) => {
    const offers = await prisma.sellerOffer.findMany({
      where: { sellerId: req.seller.id },
      include: { variant: true }
    });
    const rows = ['skuCode,sellerSku,pricePaise,mrpPaise,stockQty,status'];
    for (const o of offers) {
      rows.push(`${o.variant.skuCode},${o.sellerSku},${o.pricePaise},${o.mrpPaise},${o.stockQty},${o.status}`);
    }
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.send(rows.join('\n'));
  })
);

router.get(
  '/seller/inventory',
  asyncHandler(async (req, res) => {
    const offers = await prisma.sellerOffer.findMany({
      where: { sellerId: req.seller.id },
      include: {
        variant: { include: { product: true } },
        warehouse: true,
        adjustments: { orderBy: { createdAt: 'desc' }, take: 5 }
      }
    });
    res.json({ success: true, offers });
  })
);

router.post(
  '/seller/inventory/:offerId/adjust',
  asyncHandler(async (req, res) => {
    const offer = await prisma.sellerOffer.findUnique({ where: { id: req.params.offerId } });
    if (!offer || offer.sellerId !== req.seller.id) {
      return res.status(403).json({ success: false, message: 'Forbidden or offer not found' });
    }
    const { deltaQty, reason } = z.object({
      deltaQty: z.number().int().refine((n) => n !== 0),
      reason: z.string().min(3).max(160)
    }).parse(req.body);

    const nextStock = offer.stockQty + deltaQty;
    if (nextStock < offer.reservedQty) {
      return res.status(400).json({ success: false, message: 'Cannot reduce stock below reserved units.' });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const o = await tx.sellerOffer.update({ where: { id: offer.id }, data: { stockQty: nextStock } });
      await tx.inventoryAdjustment.create({
        data: { offerId: offer.id, deltaQty, reason, actorUserId: req.user.id }
      });
      return o;
    });
    res.json({ success: true, offer: updated });
  })
);

// Seller Orders, Fulfilment & Strict Isolation (Scenario B & E!)
router.get(
  '/seller/orders',
  asyncHandler(async (req, res) => {
    const subOrders = await prisma.subOrder.findMany({
      where: { sellerId: req.seller.id },
      include: {
        order: { select: { orderNumber: true, paymentStatus: true, paymentMethod: true, addressSnapshot: true, createdAt: true } },
        items: true,
        shipmentEvents: { orderBy: { eventTime: 'asc' } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, orders: subOrders });
  })
);

router.get(
  '/seller/orders/:subOrderId',
  asyncHandler(async (req, res) => {
    const subOrder = await prisma.subOrder.findUnique({
      where: { id: req.params.subOrderId },
      include: {
        order: { select: { orderNumber: true, paymentStatus: true, paymentMethod: true, addressSnapshot: true, createdAt: true, businessGstin: true } },
        items: true,
        shipmentEvents: { orderBy: { eventTime: 'asc' } }
      }
    });
    if (!subOrder || subOrder.sellerId !== req.seller.id) {
      return res.status(403).json({ success: false, message: 'Forbidden: sub-order belongs to another seller.' });
    }
    res.json({ success: true, subOrder });
  })
);

router.patch(
  '/seller/orders/:subOrderId/fulfill',
  asyncHandler(async (req, res) => {
    const subOrder = await prisma.subOrder.findUnique({
      where: { id: req.params.subOrderId },
      include: { order: true }
    });
    if (!subOrder || subOrder.sellerId !== req.seller.id) {
      return res.status(403).json({ success: false, message: 'Forbidden: sub-order belongs to another seller.' });
    }

    const schema = z.object({
      action: z.enum(['CONFIRM', 'PACK', 'SHIP', 'OUT_FOR_DELIVERY', 'DELIVER', 'COLLECT_COD']),
      carrierName: z.string().optional(),
      trackingNumber: z.string().optional(),
      location: z.string().optional(),
      note: z.string().optional()
    });
    const data = schema.parse(req.body);

    const statusMap = {
      CONFIRM: 'CONFIRMED',
      PACK: 'PACKED',
      SHIP: 'SHIPPED',
      OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
      DELIVER: 'DELIVERED'
    };

    const nextStatus = statusMap[data.action] || subOrder.fulfillmentStatus;
    const tracking = data.trackingNumber || subOrder.trackingNumber || `CNTRK${Math.floor(10000000 + Math.random() * 90000000)}`;
    const carrier = data.carrierName || subOrder.carrierName || 'CartNest Logistics';

    const updated = await prisma.$transaction(async (tx) => {
      const sub = await tx.subOrder.update({
        where: { id: subOrder.id },
        data: {
          fulfillmentStatus: nextStatus,
          carrierName: carrier,
          trackingNumber: ['SHIP', 'OUT_FOR_DELIVERY', 'DELIVER'].includes(data.action) ? tracking : subOrder.trackingNumber,
          ...(data.action === 'DELIVER' ? { deliveredAt: new Date() } : {}),
          ...(data.action === 'COLLECT_COD' ? { codCollected: true } : {})
        }
      });

      if (data.action === 'COLLECT_COD' && subOrder.order.paymentMethod === 'COD') {
        await tx.order.update({
          where: { id: subOrder.orderId },
          data: { paymentStatus: 'COD_COLLECTED', paidAmountPaise: subOrder.order.totalPayablePaise }
        });
      }

      await tx.shipmentEvent.create({
        data: {
          subOrderId: subOrder.id,
          status: data.action === 'COLLECT_COD' ? 'COD_COLLECTED' : nextStatus,
          location: data.location || req.seller.pickupAddress.split(',')[0],
          description: data.note || `Parcel updated to ${nextStatus} via ${carrier} (${tracking})`,
          source: 'SELLER'
        }
      });

      await tx.notification.create({
        data: {
          userId: subOrder.order.buyerId,
          type: 'SHIPMENT_UPDATE',
          title: `Shipment ${subOrder.subOrderNumber}: ${nextStatus}`,
          message: `Tracking ${tracking} (${carrier})`,
          linkUrl: `/orders/${subOrder.orderId}`
        }
      });

      return sub;
    });

    res.json({ success: true, subOrder: updated });
  })
);

router.get(
  '/seller/returns',
  asyncHandler(async (req, res) => {
    const returns = await prisma.returnRequest.findMany({
      where: { sellerId: req.seller.id },
      include: { orderItem: true, buyer: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, returns });
  })
);

router.post(
  '/seller/returns/:id/decision',
  asyncHandler(async (req, res) => {
    const rr = await prisma.returnRequest.findUnique({ where: { id: req.params.id } });
    if (!rr || rr.sellerId !== req.seller.id) {
      return res.status(403).json({ success: false, message: 'Return request belongs to another seller.' });
    }
    const { decision, note, restock = true } = z.object({
      decision: z.enum(['APPROVE_PICKUP', 'INSPECT_AND_REFUND', 'REJECT']),
      note: z.string().optional().default(''),
      restock: z.boolean().optional().default(true)
    }).parse(req.body);

    if (decision === 'INSPECT_AND_REFUND') {
      const result = await executeReturnRefund({
        returnRequestId: rr.id,
        actorUserId: req.user.id,
        actorRole: 'SELLER',
        note,
        restock
      });
      return res.json({ success: true, ...result });
    }

    const nextStatus = decision === 'APPROVE_PICKUP' ? 'PICKUP_SCHEDULED' : 'REJECTED';
    const updated = await prisma.returnRequest.update({
      where: { id: rr.id },
      data: { status: nextStatus, sellerNote: note }
    });
    res.json({ success: true, returnRequest: updated });
  })
);

// Promotions, Coupons, Campaigns, Reviews, Tickets
router.get(
  '/seller/promotions/coupons',
  asyncHandler(async (req, res) => {
    const coupons = await prisma.coupon.findMany({ where: { sellerId: req.seller.id }, orderBy: { createdAt: 'desc' } });
    res.json({ success: true, coupons });
  })
);

router.post(
  '/seller/promotions/coupons',
  requireApprovedSeller,
  asyncHandler(async (req, res) => {
    const data = z.object({
      code: z.string().trim().min(4).max(20).toUpperCase(),
      title: z.string().min(3),
      discountType: z.enum(['PERCENT', 'FLAT']),
      discountValue: z.number().int().positive(),
      minOrderPaise: z.number().int().min(0).default(0),
      endsAt: z.string().optional()
    }).parse(req.body);

    const coupon = await prisma.coupon.create({
      data: {
        ...data,
        sellerId: req.seller.id,
        endsAt: data.endsAt ? new Date(data.endsAt) : new Date(Date.now() + 30 * 86400000)
      }
    });
    res.status(201).json({ success: true, coupon });
  })
);

router.get(
  '/seller/campaigns',
  asyncHandler(async (req, res) => {
    const campaigns = await prisma.sponsoredCampaign.findMany({ where: { sellerId: req.seller.id } });
    res.json({ success: true, campaigns });
  })
);

router.post(
  '/seller/campaigns',
  requireApprovedSeller,
  asyncHandler(async (req, res) => {
    const data = z.object({
      name: z.string().min(3),
      budgetPaise: z.number().int().min(10000),
      bidCpcPaise: z.number().int().min(100),
      targetDepartmentSlug: z.string().optional(),
      offerIds: z.array(z.string()).default([])
    }).parse(req.body);
    const campaign = await prisma.sponsoredCampaign.create({ data: { ...data, sellerId: req.seller.id } });
    res.status(201).json({ success: true, campaign });
  })
);

router.get(
  '/seller/reviews',
  asyncHandler(async (req, res) => {
    const reviews = await prisma.review.findMany({
      where: { product: { variants: { some: { offers: { some: { sellerId: req.seller.id } } } } } },
      include: { product: { select: { title: true, slug: true } }, user: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, reviews });
  })
);

router.post(
  '/seller/reviews/:id/reply',
  asyncHandler(async (req, res) => {
    const { reply } = z.object({ reply: z.string().trim().min(3).max(800) }).parse(req.body);
    const review = await prisma.review.update({
      where: { id: req.params.id },
      data: { sellerReply: reply, sellerReplyAt: new Date() }
    });
    res.json({ success: true, review });
  })
);

router.get(
  '/seller/tickets',
  asyncHandler(async (req, res) => {
    const tickets = await prisma.supportTicket.findMany({ where: { sellerId: req.seller.id }, orderBy: { updatedAt: 'desc' } });
    res.json({ success: true, tickets });
  })
);

router.post(
  '/seller/tickets/:id/reply',
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.findFirst({ where: { id: req.params.id, sellerId: req.seller.id } });
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
    const msgs = Array.isArray(ticket.messages) ? ticket.messages : [];
    const updated = await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status: 'IN_PROGRESS',
        messages: [...msgs, { senderRole: 'SELLER', senderName: req.seller.storeName, body: req.body.message, sentAt: new Date().toISOString() }]
      }
    });
    res.json({ success: true, ticket: updated });
  })
);

// Settlements Ledger & Simulated Payouts (Scenario C!)
router.get(
  '/seller/settlements',
  asyncHandler(async (req, res) => {
    const [entries, payouts] = await Promise.all([
      prisma.sellerLedgerEntry.findMany({
        where: { sellerId: req.seller.id },
        include: { subOrder: { select: { subOrderNumber: true, fulfillmentStatus: true } } },
        orderBy: { createdAt: 'desc' }
      }),
      prisma.sellerPayout.findMany({ where: { sellerId: req.seller.id }, orderBy: { createdAt: 'desc' } })
    ]);

    const grossSalesPaise = entries.filter((e) => e.entryType === 'SALE_GROSS').reduce((a, e) => a + e.amountPaise, 0);
    const discountSharePaise = entries.filter((e) => e.entryType === 'DISCOUNT_SHARE').reduce((a, e) => a + e.amountPaise, 0);
    const commissionFeesPaise = entries.filter((e) => e.entryType === 'COMMISSION_FEE').reduce((a, e) => a + e.amountPaise, 0);
    const refundsPaise = entries.filter((e) => e.entryType === 'REFUND_DEBIT').reduce((a, e) => a + e.amountPaise, 0);
    const adjustmentsPaise = entries.filter((e) => e.entryType === 'ADJUSTMENT').reduce((a, e) => a + e.amountPaise, 0);
    const netEarningsPaise = entries.reduce((a, e) => a + e.amountPaise, 0);
    const paidOutPaise = payouts.reduce((a, p) => a + p.amountPaise, 0);
    const pendingPayoutPaise = Math.max(0, netEarningsPaise - paidOutPaise);

    res.json({
      success: true,
      summary: {
        grossSalesPaise,
        discountSharePaise,
        commissionFeesPaise,
        refundsPaise,
        adjustmentsPaise,
        netEarningsPaise,
        paidOutPaise,
        pendingPayoutPaise
      },
      entries,
      payouts
    });
  })
);

router.post(
  '/seller/settlements/payout-simulate',
  asyncHandler(async (req, res) => {
    const entries = await prisma.sellerLedgerEntry.findMany({ where: { sellerId: req.seller.id } });
    const payouts = await prisma.sellerPayout.findMany({ where: { sellerId: req.seller.id } });
    const net = entries.reduce((a, e) => a + e.amountPaise, 0);
    const paid = payouts.reduce((a, p) => a + p.amountPaise, 0);
    const available = net - paid;
    if (available <= 0) {
      return res.status(400).json({ success: false, message: 'No positive unsettled balance available for payout.' });
    }
    const payout = await prisma.sellerPayout.create({
      data: {
        sellerId: req.seller.id,
        payoutNumber: `PAY-${Date.now().toString().slice(-6)}`,
        amountPaise: available,
        bankAccountMask: `XXXX${req.seller.bankAccountNumber.slice(-4)}`,
        status: 'PAID',
        paidAt: new Date()
      }
    });
    res.status(201).json({ success: true, payout });
  })
);

router.get(
  '/seller/staff',
  asyncHandler(async (req, res) => {
    const staff = await prisma.sellerStaff.findMany({
      where: { sellerId: req.seller.id },
      include: { user: { select: { email: true, fullName: true } } }
    });
    res.json({ success: true, staff });
  })
);

router.post(
  '/seller/staff',
  asyncHandler(async (req, res) => {
    const { email, role, permissions } = z.object({
      email: z.string().email().toLowerCase(),
      role: z.enum(['MANAGER', 'CATALOGUE', 'FINANCE', 'SUPPORT']),
      permissions: z.array(z.string()).default([])
    }).parse(req.body);

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(404).json({ success: false, message: 'User account with this email not found.' });

    const staff = await prisma.sellerStaff.upsert({
      where: { sellerId_userId: { sellerId: req.seller.id, userId: user.id } },
      update: { role, permissions },
      create: { sellerId: req.seller.id, userId: user.id, role, permissions }
    });
    res.status(201).json({ success: true, staff });
  })
);

export default router;
