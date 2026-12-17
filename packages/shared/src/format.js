import { STORE_CONFIG } from './config.js';

/**
 * Format integer paise into Indian Rupee notation (e.g. ₹1,23,456 or ₹1,23,456.50).
 * Accepts integer paise only; avoids floating point drift.
 */
export function formatINR(paise, { showPaise = 'auto' } = {}) {
  const safePaise = Number.isFinite(Number(paise)) ? Math.round(Number(paise)) : 0;
  const isNegative = safePaise < 0;
  const absPaise = Math.abs(safePaise);
  const rupees = absPaise / 100;
  const hasFraction = absPaise % 100 !== 0;

  const useFraction = showPaise === true || (showPaise === 'auto' && hasFraction);

  const formatted = new Intl.NumberFormat(STORE_CONFIG.locale, {
    style: 'currency',
    currency: STORE_CONFIG.currency,
    minimumFractionDigits: useFraction ? 2 : 0,
    maximumFractionDigits: useFraction ? 2 : 0
  }).format(rupees);

  return isNegative ? `-${formatted}` : formatted;
}

export function rupeesToPaise(rupees) {
  const num = Number(rupees);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function paiseToRupees(paise) {
  return Math.round(Number(paise || 0)) / 100;
}

export function calcDiscountPercent(mrpPaise, sellingPaise) {
  if (!mrpPaise || mrpPaise <= sellingPaise || sellingPaise < 0) return 0;
  return Math.round(((mrpPaise - sellingPaise) / mrpPaise) * 100);
}

export function formatISTDate(dateInput, options = {}) {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: STORE_CONFIG.timezone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...options
  }).format(date);
}

export function formatISTDateTime(dateInput) {
  if (!dateInput) return '';
  const date = new Date(dateInput);
  if (Number.isNaN(date.getTime())) return '';
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: STORE_CONFIG.timezone,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    }).format(date) + ' IST'
  );
}

export function maskPhone(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `${digits.length > 10 ? '+91-' : ''}XXXXXX${digits.slice(-4)}`;
}

export function maskEmail(email) {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  const head = local.slice(0, Math.min(2, local.length));
  return `${head}***@${domain}`;
}

export function maskGSTIN(gstin) {
  if (!gstin || gstin.length < 8) return '***';
  return `${gstin.slice(0, 2)}XXXXX${gstin.slice(-4)}`;
}

export function maskPAN(pan) {
  if (!pan || pan.length < 6) return '***';
  return `${pan.slice(0, 2)}XXXX${pan.slice(-2)}`;
}
