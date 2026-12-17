import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { sha256Hmac, safeEqualString, generateToken } from '../utils/crypto.js';

export const PORTAL_COOKIE_NAMES = {
  BUYER: { sid: 'cn_buyer_sid', csrf: 'cn_buyer_csrf' },
  SELLER: { sid: 'cn_seller_sid', csrf: 'cn_seller_csrf' },
  ADMIN: { sid: 'cn_admin_sid', csrf: 'cn_admin_csrf' }
};

export function getCookieOptions({ httpOnly = true, maxAgeMs = 7 * 24 * 60 * 60 * 1000 } = {}) {
  return {
    httpOnly,
    sameSite: 'lax',
    secure: env.cookieSecure,
    path: '/',
    maxAge: maxAgeMs
  };
}

export async function createPortalSession({ userId, portal, req, res }) {
  const rawToken = generateToken(32);
  const tokenHash = sha256Hmac(rawToken);
  const csrfToken = generateToken(24);
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      tokenHash,
      portal,
      userId,
      csrfToken,
      userAgent: req.headers['user-agent']?.slice(0, 240) || null,
      ipAddress: req.ip || null,
      expiresAt
    }
  });

  const names = PORTAL_COOKIE_NAMES[portal];
  res.cookie(names.sid, rawToken, getCookieOptions({ httpOnly: true }));
  res.cookie(names.csrf, csrfToken, getCookieOptions({ httpOnly: false }));

  return { session, csrfToken };
}

export async function resolvePortalSession(req, portal) {
  const names = PORTAL_COOKIE_NAMES[portal];
  const rawToken = req.cookies?.[names.sid];
  if (!rawToken) return null;

  const tokenHash = sha256Hmac(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: { user: true }
  });

  if (!session || session.revokedAt || session.portal !== portal || session.expiresAt < new Date() || !session.user?.isActive) {
    return null;
  }
  return session;
}

export function attachOptionalBuyer(req, _res, next) {
  resolvePortalSession(req, 'BUYER')
    .then((session) => {
      if (session) {
        req.session = session;
        req.user = session.user;
      }
      next();
    })
    .catch(next);
}

export function requireAuth(portal, allowedRoles = []) {
  return async (req, res, next) => {
    try {
      const session = await resolvePortalSession(req, portal);
      if (!session) {
        return res.status(401).json({ success: false, message: 'Authentication required' });
      }
      if (allowedRoles.length && !allowedRoles.includes(session.user.role)) {
        return res.status(403).json({ success: false, message: 'Forbidden for your account role' });
      }

      const method = req.method.toUpperCase();
      if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
        const headerCsrf = req.headers['x-csrf-token'];
        if (!headerCsrf || !safeEqualString(headerCsrf, session.csrfToken)) {
          return res.status(403).json({ success: false, message: 'Invalid or missing CSRF token' });
        }
      }

      req.session = session;
      req.user = session.user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function requireSellerStore(req, res, next) {
  try {
    let seller = await prisma.sellerProfile.findUnique({
      where: { userId: req.user.id },
      include: { warehouses: true }
    });
    let sellerPermissions = ['OWNER_ALL'];

    if (!seller) {
      const staff = await prisma.sellerStaff.findFirst({
        where: { userId: req.user.id },
        include: { seller: { include: { warehouses: true } } }
      });
      if (staff) {
        seller = staff.seller;
        sellerPermissions = Array.isArray(staff.permissions) ? staff.permissions : [];
      }
    }

    if (!seller) {
      return res.status(404).json({ success: false, message: 'Seller profile not found. Complete registration first.' });
    }

    req.seller = seller;
    req.sellerPermissions = sellerPermissions;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireApprovedSeller(req, res, next) {
  if (!req.seller || req.seller.status !== 'APPROVED') {
    return res.status(403).json({
      success: false,
      message: `Store must be APPROVED before performing this action (current status: ${req.seller?.status || 'NONE'})`
    });
  }
  next();
}
