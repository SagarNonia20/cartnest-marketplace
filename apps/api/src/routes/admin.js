import express from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { requireAuth } from '../middleware/auth.js';
import { executeReturnRefund } from '../services/returnAndLedgerService.js';

const router = express.Router();

router.use('/admin', requireAuth('ADMIN', ['ADMIN']));

router.get(
  '/admin/overview',
  asyncHandler(async (_req, res) => {
    const [
      ordersCount,
      paidOrders,
      activeSellers,
      pendingSellers,
      returnsCount,
      ledgerEntries,
      payouts,
      openTickets
    ] = await Promise.all([
      prisma.order.count(),
      prisma.order.findMany({ where: { paymentStatus: { in: ['PAID', 'COD_COLLECTED', 'PARTIALLY_REFUNDED'] } }, select: { totalPayablePaise: true, paidAmountPaise: true, refundedAmountPaise: true, createdAt: true } }),
      prisma.sellerProfile.count({ where: { status: 'APPROVED' } }),
      prisma.sellerProfile.count({ where: { status: 'PENDING' } }),
      prisma.returnRequest.count(),
      prisma.sellerLedgerEntry.findMany(),
      prisma.sellerPayout.findMany(),
      prisma.supportTicket.count({ where: { status: { in: ['OPEN', 'ESCALATED'] } } })
    ]);

    const gmvPaise = paidOrders.reduce((a, o) => a + (o.paidAmountPaise || o.totalPayablePaise), 0);
    const totalRefundedPaise = paidOrders.reduce((a, o) => a + o.refundedAmountPaise, 0);
    const commissionsPaise = Math.abs(ledgerEntries.filter((e) => e.entryType === 'COMMISSION_FEE').reduce((a, e) => a + e.amountPaise, 0));
    const netSellerOwedPaise = ledgerEntries.reduce((a, e) => a + e.amountPaise, 0);
    const paidOutPaise = payouts.reduce((a, p) => a + p.amountPaise, 0);
    const outstandingLiabilitiesPaise = Math.max(0, netSellerOwedPaise - paidOutPaise);

    res.json({
      success: true,
      metrics: {
        gmvPaise,
        totalRefundedPaise,
        commissionsPaise,
        activeSellers,
        pendingSellers,
        ordersCount,
        returnRatePct: ordersCount ? Number(((returnsCount / ordersCount) * 100).toFixed(1)) : 0,
        outstandingLiabilitiesPaise,
        openTickets
      }
    });
  })
);

router.get(
  '/admin/sellers',
  asyncHandler(async (_req, res) => {
    const sellers = await prisma.sellerProfile.findMany({
      include: { user: { select: { email: true, fullName: true } }, _count: { select: { offers: true, subOrders: true } } },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }]
    });
    res.json({
      success: true,
      sellers: sellers.map((s) => ({ ...s, bankAccountNumber: `XXXX${s.bankAccountNumber.slice(-4)}` }))
    });
  })
);

router.post(
  '/admin/sellers/:id/review',
  asyncHandler(async (req, res) => {
    const { decision, reason = '' } = z.object({
      decision: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED', 'PENDING']),
      reason: z.string().max(400).optional()
    }).parse(req.body);

    const before = await prisma.sellerProfile.findUnique({ where: { id: req.params.id } });
    if (!before) return res.status(404).json({ success: false, message: 'Seller not found' });

    const updated = await prisma.$transaction(async (tx) => {
      const s = await tx.sellerProfile.update({
        where: { id: before.id },
        data: {
          status: decision,
          rejectionReason: decision === 'REJECTED' || decision === 'SUSPENDED' ? reason || 'KYC documentation review failed' : null
        }
      });

      await tx.auditLog.create({
        data: {
          actorUserId: req.user.id,
          actorRole: 'ADMIN',
          action: `SELLER_${decision}`,
          targetType: 'SellerProfile',
          targetId: s.id,
          reason: reason || `Seller store status updated to ${decision}`,
          beforeState: { status: before.status },
          afterState: { status: s.status }
        }
      });

      await tx.notification.create({
        data: {
          userId: before.userId,
          type: 'SELLER_KYC_UPDATE',
          title: `Seller Store Status: ${decision}`,
          message: reason || `Your store "${before.storeName}" is now ${decision}.`,
          linkUrl: '/onboarding'
        }
      });

      return s;
    });

    res.json({ success: true, seller: { ...updated, bankAccountNumber: `XXXX${updated.bankAccountNumber.slice(-4)}` } });
  })
);

router.get(
  '/admin/catalogue',
  asyncHandler(async (_req, res) => {
    const products = await prisma.product.findMany({
      include: { brand: true, department: true, variants: { take: 3 } },
      orderBy: { createdAt: 'desc' },
      take: 150
    });
    res.json({ success: true, products });
  })
);

router.post(
  '/admin/catalogue/:id/moderate',
  asyncHandler(async (req, res) => {
    const { approvalStatus, recallNotice = null, reason = '' } = z.object({
      approvalStatus: z.enum(['APPROVED', 'PENDING', 'REJECTED', 'RECALLED']),
      recallNotice: z.string().max(400).nullable().optional(),
      reason: z.string().max(300).optional()
    }).parse(req.body);

    const before = await prisma.product.findUnique({ where: { id: req.params.id } });
    if (!before) return res.status(404).json({ success: false, message: 'Product not found' });

    const product = await prisma.$transaction(async (tx) => {
      const p = await tx.product.update({
        where: { id: before.id },
        data: { approvalStatus, recallNotice }
      });
      await tx.auditLog.create({
        data: {
          actorUserId: req.user.id,
          actorRole: 'ADMIN',
          action: `PRODUCT_${approvalStatus}`,
          targetType: 'Product',
          targetId: p.id,
          reason: reason || recallNotice || `Catalogue status set to ${approvalStatus}`,
          beforeState: { approvalStatus: before.approvalStatus },
          afterState: { approvalStatus: p.approvalStatus, recallNotice }
        }
      });
      return p;
    });

    res.json({ success: true, product });
  })
);

router.get(
  '/admin/users',
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      select: { id: true, email: true, fullName: true, role: true, isVerified: true, isActive: true, membershipTier: true, createdAt: true }
    });
    res.json({ success: true, users });
  })
);

router.patch(
  '/admin/users/:id',
  asyncHandler(async (req, res) => {
    const { isActive, role, reason = '' } = z.object({
      isActive: z.boolean().optional(),
      role: z.enum(['BUYER', 'SELLER', 'ADMIN']).optional(),
      reason: z.string().optional()
    }).parse(req.body);

    const before = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!before) return res.status(404).json({ success: false, message: 'User not found' });

    const user = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({ where: { id: before.id }, data: { ...(isActive !== undefined ? { isActive } : {}), ...(role ? { role } : {}) } });
      await tx.auditLog.create({
        data: {
          actorUserId: req.user.id,
          actorRole: 'ADMIN',
          action: 'USER_UPDATED',
          targetType: 'User',
          targetId: u.id,
          reason: reason || 'Admin account update',
          beforeState: { isActive: before.isActive, role: before.role },
          afterState: { isActive: u.isActive, role: u.role }
        }
      });
      return u;
    });

    res.json({ success: true, user });
  })
);

router.get(
  '/admin/orders',
  asyncHandler(async (_req, res) => {
    const orders = await prisma.order.findMany({
      include: {
        buyer: { select: { email: true, fullName: true } },
        subOrders: { include: { seller: { select: { storeName: true } }, items: true } }
      },
      orderBy: { createdAt: 'desc' },
      take: 60
    });
    res.json({ success: true, orders });
  })
);

router.get(
  '/admin/returns',
  asyncHandler(async (_req, res) => {
    const returns = await prisma.returnRequest.findMany({
      include: {
        orderItem: true,
        buyer: { select: { email: true, fullName: true } },
        seller: { select: { storeName: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, returns });
  })
);

router.post(
  '/admin/returns/:id/decide',
  asyncHandler(async (req, res) => {
    const { decision, note = '', restock = true } = z.object({
      decision: z.enum(['REFUND', 'REJECT']),
      note: z.string().optional().default(''),
      restock: z.boolean().optional().default(true)
    }).parse(req.body);

    if (decision === 'REFUND') {
      const result = await executeReturnRefund({
        returnRequestId: req.params.id,
        actorUserId: req.user.id,
        actorRole: 'ADMIN',
        note: note || 'Admin dispute refund approved',
        restock
      });
      return res.json({ success: true, ...result });
    }

    const updated = await prisma.returnRequest.update({
      where: { id: req.params.id },
      data: { status: 'REJECTED', adminDecisionNote: note }
    });
    await prisma.auditLog.create({
      data: {
        actorUserId: req.user.id,
        actorRole: 'ADMIN',
        action: 'RETURN_REJECTED',
        targetType: 'ReturnRequest',
        targetId: updated.id,
        reason: note
      }
    });
    res.json({ success: true, returnRequest: updated });
  })
);

router.get(
  '/admin/reviews',
  asyncHandler(async (_req, res) => {
    const reviews = await prisma.review.findMany({
      include: { product: { select: { title: true, slug: true } }, user: { select: { fullName: true, email: true } } },
      orderBy: [{ reportedCount: 'desc' }, { createdAt: 'desc' }],
      take: 100
    });
    res.json({ success: true, reviews });
  })
);

router.post(
  '/admin/reviews/:id/moderate',
  asyncHandler(async (req, res) => {
    const { moderationStatus, reason = '' } = z.object({
      moderationStatus: z.enum(['VISIBLE', 'FLAGGED', 'HIDDEN']),
      reason: z.string().optional().default('')
    }).parse(req.body);

    const review = await prisma.$transaction(async (tx) => {
      const r = await tx.review.update({
        where: { id: req.params.id },
        data: { moderationStatus }
      });

      const agg = await tx.review.aggregate({
        where: { productId: r.productId, moderationStatus: 'VISIBLE' },
        _avg: { rating: true },
        _count: { rating: true }
      });
      await tx.product.update({
        where: { id: r.productId },
        data: { avgRating: Number((agg._avg.rating || 0).toFixed(1)), reviewCount: agg._count.rating }
      });

      await tx.auditLog.create({
        data: {
          actorUserId: req.user.id,
          actorRole: 'ADMIN',
          action: `REVIEW_${moderationStatus}`,
          targetType: 'Review',
          targetId: r.id,
          reason: reason || `Moderated review to ${moderationStatus}`
        }
      });
      return r;
    });

    res.json({ success: true, review });
  })
);

router.get(
  '/admin/shipping-zones',
  asyncHandler(async (_req, res) => {
    const zones = await prisma.shippingZone.findMany({ orderBy: { pinPrefix: 'asc' } });
    res.json({ success: true, zones });
  })
);

router.post(
  '/admin/shipping-zones',
  asyncHandler(async (req, res) => {
    const data = z.object({
      pinPrefix: z.string().min(3).max(6),
      city: z.string().min(2),
      state: z.string().min(2),
      zoneType: z.enum(['METRO', 'TIER1', 'TIER2', 'REMOTE']).default('TIER1'),
      isServiceable: z.boolean().default(true),
      codAvailable: z.boolean().default(true),
      standardDays: z.number().int().min(1).max(14).default(3),
      expressDays: z.number().int().min(1).max(7).default(1),
      grocerySlotEligible: z.boolean().default(true)
    }).parse(req.body);

    const zone = await prisma.shippingZone.upsert({
      where: { pinPrefix: data.pinPrefix },
      update: data,
      create: data
    });
    res.json({ success: true, zone });
  })
);

router.get(
  '/admin/campaigns',
  asyncHandler(async (_req, res) => {
    const campaigns = await prisma.homepageCampaign.findMany({ orderBy: { displayOrder: 'asc' } });
    res.json({ success: true, campaigns });
  })
);

router.post(
  '/admin/campaigns',
  asyncHandler(async (req, res) => {
    const data = z.object({
      id: z.string().optional(),
      slotType: z.string(),
      title: z.string().min(2),
      subtitle: z.string().optional(),
      badgeText: z.string().optional(),
      imageUrl: z.string().default('/media/banners/5g-smartphones-fest.svg'),
      linkUrl: z.string().default('/deals'),
      themeColor: z.string().default('#1d4ed8'),
      displayOrder: z.number().int().default(1),
      isActive: z.boolean().default(true)
    }).parse(req.body);

    const campaign = data.id
      ? await prisma.homepageCampaign.update({ where: { id: data.id }, data })
      : await prisma.homepageCampaign.create({ data });
    res.json({ success: true, campaign });
  })
);

router.get(
  '/admin/tickets',
  asyncHandler(async (_req, res) => {
    const tickets = await prisma.supportTicket.findMany({ orderBy: { updatedAt: 'desc' }, take: 80 });
    res.json({ success: true, tickets });
  })
);

router.post(
  '/admin/tickets/:id/resolve',
  asyncHandler(async (req, res) => {
    const ticket = await prisma.supportTicket.findUnique({ where: { id: req.params.id } });
    if (!ticket) return res.status(404).json({ success: false, message: 'Ticket not found' });
    const msgs = Array.isArray(ticket.messages) ? ticket.messages : [];
    const updated = await prisma.supportTicket.update({
      where: { id: ticket.id },
      data: {
        status: 'RESOLVED',
        messages: [...msgs, { senderRole: 'ADMIN', body: req.body.resolutionNote || 'Resolved by CartNest Escalations', sentAt: new Date().toISOString() }]
      }
    });
    res.json({ success: true, ticket: updated });
  })
);

router.get(
  '/admin/audit-logs',
  asyncHandler(async (_req, res) => {
    const logs = await prisma.auditLog.findMany({
      include: { actor: { select: { email: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100
    });
    res.json({ success: true, logs });
  })
);

router.get(
  '/admin/settings',
  asyncHandler(async (_req, res) => {
    const settings = await prisma.platformSetting.findMany();
    res.json({ success: true, settings });
  })
);

router.patch(
  '/admin/settings',
  asyncHandler(async (req, res) => {
    const { key, value, reason = '' } = z.object({
      key: z.string().min(2),
      value: z.any(),
      reason: z.string().optional().default('')
    }).parse(req.body);

    const setting = await prisma.$transaction(async (tx) => {
      const s = await tx.platformSetting.upsert({
        where: { key },
        update: { value },
        create: { key, value }
      });
      await tx.auditLog.create({
        data: {
          actorUserId: req.user.id,
          actorRole: 'ADMIN',
          action: 'PLATFORM_SETTING_UPDATED',
          targetType: 'PlatformSetting',
          targetId: key,
          reason: reason || `Updated setting ${key}`
        }
      });
      return s;
    });
    res.json({ success: true, setting });
  })
);

export default router;
