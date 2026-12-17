import express from 'express';
import { z } from 'zod';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  createPortalSession,
  resolvePortalSession,
  PORTAL_COOKIE_NAMES,
  requireAuth
} from '../middleware/auth.js';
import {
  hashPassword,
  verifyPassword,
  generateOtpCode,
  sha256Hmac,
  safeEqualString
} from '../utils/crypto.js';
import { mergeGuestCartOnLogin } from '../services/cartService.js';
import { sellerKycSchema, normalizeIndianMobile, INDIAN_MOBILE_REGEX } from '@cartnest/shared';

const router = express.Router();

function parsePortal(portalParam) {
  const upper = String(portalParam || '').toUpperCase();
  if (!['BUYER', 'SELLER', 'ADMIN'].includes(upper)) {
    throw Object.assign(new Error('Invalid portal'), { statusCode: 400 });
  }
  return upper;
}

function serializeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    phone: user.phone,
    fullName: user.fullName,
    role: user.role,
    isVerified: user.isVerified,
    locale: user.locale,
    deliveryPinCode: user.deliveryPinCode,
    notificationPrefs: user.notificationPrefs,
    membershipTier: user.membershipTier,
    membershipExpiresAt: user.membershipExpiresAt,
    membershipAutoRenew: user.membershipAutoRenew,
    isBusinessAccount: user.isBusinessAccount,
    businessGstin: user.businessGstin,
    businessName: user.businessName,
    rewardPoints: user.rewardPoints,
    storeCreditPaise: user.storeCreditPaise
  };
}

async function issueOtp({ identifier, purpose, recipientName = 'User' }) {
  const code = generateOtpCode();
  const codeHash = sha256Hmac(`${identifier}:${purpose}:${code}`);
  await prisma.verificationCode.create({
    data: {
      identifier,
      purpose,
      codeHash,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000)
    }
  });

  if (env.enableDevShortcuts) {
    await prisma.devInboxMessage.create({
      data: {
        recipient: identifier,
        channel: 'OTP',
        subject: `CartNest Verification Code (${purpose})`,
        body: `Hello ${recipientName}, your single-use verification code is ${code}. Valid for 10 minutes.`,
        otpCode: code
      }
    });
  }
  return env.enableDevShortcuts ? code : undefined;
}

const buyerRegisterSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().refine((v) => !v || INDIAN_MOBILE_REGEX.test(v), 'Invalid Indian mobile').optional(),
  password: z.string().min(6, 'Password must be at least 6 characters').max(120)
});

router.post(
  '/auth/:portal/register',
  asyncHandler(async (req, res) => {
    const portal = parsePortal(req.params.portal);
    if (portal === 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Admin self-registration is disabled.' });
    }

    if (portal === 'BUYER') {
      const data = buyerRegisterSchema.parse(req.body);
      const normalizedPhone = data.phone ? normalizeIndianMobile(data.phone) : null;
      const existing = await prisma.user.findUnique({ where: { email: data.email } });
      if (existing) {
        return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
      }
      if (normalizedPhone) {
        const phoneExists = await prisma.user.findUnique({ where: { phone: normalizedPhone } });
        if (phoneExists) {
          return res.status(409).json({ success: false, message: 'An account with this mobile number already exists.' });
        }
      }

      const user = await prisma.user.create({
        data: {
          email: data.email,
          phone: normalizedPhone,
          fullName: data.fullName,
          passwordHash: hashPassword(data.password),
          role: 'BUYER',
          isVerified: false,
          deliveryPinCode: '560100'
        }
      });

      const devOtp = await issueOtp({ identifier: user.email, purpose: 'SIGNUP', recipientName: user.fullName });
      const { csrfToken } = await createPortalSession({ userId: user.id, portal: 'BUYER', req, res });

      const guestToken = req.cookies?.cn_guest_cart || req.headers['x-guest-token'];
      if (guestToken) await mergeGuestCartOnLogin(user.id, guestToken);

      return res.status(201).json({
        success: true,
        user: serializeUser(user),
        csrfToken,
        verificationRequired: true,
        ...(env.enableDevShortcuts ? { devOtp } : {})
      });
    }

    // Seller registration
    const sellerRegSchema = buyerRegisterSchema.extend({
      kyc: sellerKycSchema
    });
    const parsed = sellerRegSchema.parse(req.body);
    const normalizedPhone = parsed.phone ? normalizeIndianMobile(parsed.phone) : normalizeIndianMobile(parsed.kyc.supportPhone);
    const existing = await prisma.user.findUnique({ where: { email: parsed.email } });
    if (existing) {
      return res.status(409).json({ success: false, message: 'A seller account with this email already exists.' });
    }

    const baseSlug = parsed.kyc.storeName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const slug = `${baseSlug}-${Math.floor(1000 + Math.random() * 9000)}`;

    const result = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: parsed.email,
          phone: normalizedPhone,
          fullName: parsed.fullName,
          passwordHash: hashPassword(parsed.password),
          role: 'SELLER',
          isVerified: true,
          deliveryPinCode: parsed.kyc.pickupPinCode
        }
      });

      const seller = await tx.sellerProfile.create({
        data: {
          userId: user.id,
          slug,
          storeName: parsed.kyc.storeName,
          legalName: parsed.kyc.legalName,
          ownerName: parsed.kyc.ownerName,
          supportEmail: parsed.kyc.supportEmail,
          supportPhone: normalizeIndianMobile(parsed.kyc.supportPhone) || parsed.kyc.supportPhone,
          gstin: parsed.kyc.gstin,
          pan: parsed.kyc.pan,
          pickupPinCode: parsed.kyc.pickupPinCode,
          pickupAddress: parsed.kyc.pickupAddress,
          returnAddress: parsed.kyc.returnAddress,
          bankAccountName: parsed.kyc.bankAccountName,
          bankAccountNumber: parsed.kyc.bankAccountNumber,
          ifscCode: parsed.kyc.ifscCode,
          status: 'PENDING',
          kycDocs: req.body.kycDocs || [{ type: 'GST_CERTIFICATE', status: 'SUBMITTED' }]
        }
      });

      await tx.sellerWarehouse.create({
        data: {
          sellerId: seller.id,
          name: 'Primary Dispatch Hub',
          code: 'MAIN-WH-01',
          pinCode: parsed.kyc.pickupPinCode,
          address: parsed.kyc.pickupAddress,
          city: 'India',
          state: 'India',
          isDefault: true
        }
      });

      return { user, seller };
    });

    const devOtp = await issueOtp({ identifier: result.user.email, purpose: 'SELLER_VERIFY', recipientName: result.user.fullName });
    const { csrfToken } = await createPortalSession({ userId: result.user.id, portal: 'SELLER', req, res });

    return res.status(201).json({
      success: true,
      user: serializeUser(result.user),
      seller: { ...result.seller, bankAccountNumber: `XXXX${result.seller.bankAccountNumber.slice(-4)}` },
      csrfToken,
      ...(env.enableDevShortcuts ? { devOtp } : {})
    });
  })
);

router.post(
  '/auth/:portal/login',
  asyncHandler(async (req, res) => {
    const portal = parsePortal(req.params.portal);
    const schema = z.object({
      identifier: z.string().trim().min(3),
      password: z.string().min(1)
    });
    const { identifier, password } = schema.parse(req.body);

    const normalizedPhone = normalizeIndianMobile(identifier);
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: identifier.toLowerCase() },
          ...(normalizedPhone ? [{ phone: normalizedPhone }] : [])
        ]
      }
    });

    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }
    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account is suspended.' });
    }

    if (portal === 'ADMIN' && user.role !== 'ADMIN') {
      return res.status(403).json({ success: false, message: 'Administrator privileges required.' });
    }
    if (portal === 'SELLER' && user.role !== 'SELLER') {
      // Allow seller staff if assigned
      const staff = await prisma.sellerStaff.findFirst({ where: { userId: user.id } });
      if (!staff) {
        return res.status(403).json({ success: false, message: 'Use the Buyer portal or register a Seller store first.' });
      }
    }

    const { csrfToken } = await createPortalSession({ userId: user.id, portal, req, res });

    if (portal === 'BUYER') {
      const guestToken = req.cookies?.cn_guest_cart || req.headers['x-guest-token'];
      if (guestToken) {
        await mergeGuestCartOnLogin(user.id, guestToken);
        res.clearCookie('cn_guest_cart', { path: '/' });
      }
    }

    let seller = null;
    if (portal === 'SELLER') {
      seller = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
      if (!seller) {
        const staff = await prisma.sellerStaff.findFirst({ where: { userId: user.id }, include: { seller: true } });
        seller = staff?.seller || null;
      }
      if (seller) {
        seller = { ...seller, bankAccountNumber: `XXXX${seller.bankAccountNumber.slice(-4)}` };
      }
    }

    res.json({
      success: true,
      user: serializeUser(user),
      ...(seller ? { seller } : {}),
      csrfToken
    });
  })
);

router.post(
  '/auth/:portal/verify-otp',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      identifier: z.string().trim().min(3),
      purpose: z.string().default('SIGNUP'),
      code: z.string().trim().length(6)
    });
    const { identifier, purpose, code } = schema.parse(req.body);

    const record = await prisma.verificationCode.findFirst({
      where: { identifier: identifier.toLowerCase(), purpose },
      orderBy: { createdAt: 'desc' }
    });

    if (!record || record.usedAt || record.expiresAt < new Date() || record.attempts >= 5) {
      return res.status(400).json({ success: false, message: 'OTP expired, already used, or invalid.' });
    }

    const expectedHash = sha256Hmac(`${identifier.toLowerCase()}:${purpose}:${code}`);
    if (!safeEqualString(record.codeHash, expectedHash)) {
      await prisma.verificationCode.update({
        where: { id: record.id },
        data: { attempts: { increment: 1 } }
      });
      return res.status(400).json({ success: false, message: 'Incorrect verification code.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.verificationCode.update({
        where: { id: record.id },
        data: { usedAt: new Date() }
      });
      await tx.user.updateMany({
        where: { email: identifier.toLowerCase() },
        data: { isVerified: true }
      });
    });

    res.json({ success: true, message: 'Verification successful.' });
  })
);

router.post(
  '/auth/:portal/forgot-password',
  asyncHandler(async (req, res) => {
    const { email } = z.object({ email: z.string().trim().email().toLowerCase() }).parse(req.body);
    const user = await prisma.user.findUnique({ where: { email } });
    let devOtp;
    if (user) {
      devOtp = await issueOtp({ identifier: user.email, purpose: 'PASSWORD_RESET', recipientName: user.fullName });
    }
    res.json({
      success: true,
      message: 'If an account matches this email, a verification code has been sent.',
      ...(env.enableDevShortcuts && devOtp ? { devOtp } : {})
    });
  })
);

router.post(
  '/auth/:portal/reset-password',
  asyncHandler(async (req, res) => {
    const schema = z.object({
      email: z.string().trim().email().toLowerCase(),
      code: z.string().trim().length(6),
      newPassword: z.string().min(6).max(120)
    });
    const { email, code, newPassword } = schema.parse(req.body);

    const record = await prisma.verificationCode.findFirst({
      where: { identifier: email, purpose: 'PASSWORD_RESET' },
      orderBy: { createdAt: 'desc' }
    });
    if (!record || record.usedAt || record.expiresAt < new Date() || record.attempts >= 5) {
      return res.status(400).json({ success: false, message: 'Reset code is invalid or expired.' });
    }

    const expectedHash = sha256Hmac(`${email}:PASSWORD_RESET:${code}`);
    if (!safeEqualString(record.codeHash, expectedHash)) {
      await prisma.verificationCode.update({ where: { id: record.id }, data: { attempts: { increment: 1 } } });
      return res.status(400).json({ success: false, message: 'Incorrect reset code.' });
    }

    await prisma.$transaction(async (tx) => {
      await tx.verificationCode.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      const user = await tx.user.update({
        where: { email },
        data: { passwordHash: hashPassword(newPassword) }
      });
      await tx.session.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: new Date() }
      });
    });

    res.json({ success: true, message: 'Password updated. Please sign in again.' });
  })
);

router.post(
  '/auth/:portal/logout',
  asyncHandler(async (req, res) => {
    const portal = parsePortal(req.params.portal);
    const session = await resolvePortalSession(req, portal);
    if (session) {
      await prisma.session.update({
        where: { id: session.id },
        data: { revokedAt: new Date() }
      });
    }
    const names = PORTAL_COOKIE_NAMES[portal];
    res.clearCookie(names.sid, { path: '/' });
    res.clearCookie(names.csrf, { path: '/' });
    res.json({ success: true });
  })
);

router.get(
  '/auth/:portal/me',
  asyncHandler(async (req, res) => {
    const portal = parsePortal(req.params.portal);
    const session = await resolvePortalSession(req, portal);
    if (!session) {
      return res.json({ success: true, authenticated: false, user: null });
    }

    let seller = null;
    if (portal === 'SELLER') {
      seller = await prisma.sellerProfile.findUnique({ where: { userId: session.user.id } });
      if (!seller) {
        const staff = await prisma.sellerStaff.findFirst({ where: { userId: session.user.id }, include: { seller: true } });
        seller = staff?.seller || null;
      }
      if (seller) {
        seller = { ...seller, bankAccountNumber: `XXXX${seller.bankAccountNumber.slice(-4)}` };
      }
    }

    res.json({
      success: true,
      authenticated: true,
      user: serializeUser(session.user),
      ...(seller ? { seller } : {}),
      csrfToken: session.csrfToken
    });
  })
);

router.get(
  '/dev/inbox',
  asyncHandler(async (req, res) => {
    if (!env.enableDevShortcuts) {
      return res.status(404).json({ success: false, message: 'Not available in production' });
    }
    const recipient = req.query.recipient ? String(req.query.recipient).toLowerCase() : undefined;
    const messages = await prisma.devInboxMessage.findMany({
      where: recipient ? { recipient } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 50
    });
    res.json({ success: true, messages });
  })
);

router.delete(
  '/account/sessions/:id',
  requireAuth('BUYER'),
  asyncHandler(async (req, res) => {
    await prisma.session.updateMany({
      where: { id: req.params.id, userId: req.user.id },
      data: { revokedAt: new Date() }
    });
    res.json({ success: true });
  })
);

export default router;
