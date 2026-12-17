import crypto from 'node:crypto';
import { env } from '../config/env.js';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 }).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.startsWith('scrypt$')) return false;
  const parts = storedHash.split('$');
  if (parts.length !== 3) return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function generateToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hmac(value, secret = env.sessionSecret) {
  return crypto.createHmac('sha256', secret).update(String(value)).digest('hex');
}

export function safeEqualString(a, b) {
  if (!a || !b) return false;
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function generateOtpCode() {
  return String(crypto.randomInt(100000, 999999));
}

const REDACT_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'sessiontoken',
  'csrftoken',
  'otp',
  'otpcode',
  'bankaccountnumber',
  'cvv',
  'pin',
  'secret',
  'authorization',
  'cookie'
]);

export function redactForLog(obj) {
  if (obj === null || obj === undefined) return obj;
  if (Array.isArray(obj)) return obj.map(redactForLog);
  if (typeof obj !== 'object') return obj;

  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACT_KEYS.has(k.toLowerCase())) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = typeof v === 'object' ? redactForLog(v) : v;
    }
  }
  return out;
}
