import { describe, it, expect } from 'vitest';
import {
  formatINR,
  calcDiscountPercent,
  formatISTDateTime,
  maskPhone,
  maskEmail,
  maskGSTIN,
  allocateDiscountPaise,
  decomposeInclusiveGst,
  rankFeaturedOffers,
  isValidPinCode,
  normalizeIndianMobile,
  getLanguageCatalog,
  isLanguageEnabled,
  translate,
  DEPARTMENTS
} from '../index.js';

describe('@cartnest/shared format & localization', () => {
  it('formats INR with Indian numbering from integer paise', () => {
    expect(formatINR(12345600)).toBe('₹1,23,456');
    expect(formatINR(49900)).toBe('₹499');
    expect(formatINR(45050)).toBe('₹450.50');
    expect(formatINR(-15000)).toBe('-₹150');
  });

  it('computes integer discount percentage accurately', () => {
    expect(calcDiscountPercent(1699900, 1199900)).toBe(29);
    expect(calcDiscountPercent(50000, 50000)).toBe(0);
  });

  it('formats IST dates and masks sensitive Indian identifiers', () => {
    const formatted = formatISTDateTime('2026-12-17T12:00:00.000Z');
    expect(formatted).toContain('IST');
    expect(maskPhone('+919876543210')).toContain('3210');
    expect(maskEmail('buyer@cartnest.in')).toBe('bu***@cartnest.in');
    expect(maskGSTIN('29AABCC1234D1Z5')).toBe('29XXXXXD1Z5');
  });

  it('validates 6-digit Indian PIN codes and normalizes Indian mobile numbers', () => {
    expect(isValidPinCode('560100')).toBe(true);
    expect(isValidPinCode('060100')).toBe(false);
    expect(isValidPinCode('56010')).toBe(false);
    expect(normalizeIndianMobile('9876543210')).toBe('+919876543210');
    expect(normalizeIndianMobile('+91 98765-43210')).toBe('+919876543210');
    expect(normalizeIndianMobile('1234567890')).toBeNull();
  });

  it('exposes 20 departments', () => {
    expect(DEPARTMENTS).toHaveLength(20);
  });
});

describe('@cartnest/shared commerce & GST math', () => {
  it('allocates discounts deterministically with exact paise reconciliation (Scenario C)', () => {
    const lines = [
      { id: 'line-a', subtotalPaise: 100000 }, // ₹1,000
      { id: 'line-b', subtotalPaise: 50000 }   // ₹500
    ];
    // 10% off ₹1,500 = ₹150 (15000 paise)
    const alloc = allocateDiscountPaise(lines, 15000);
    expect(alloc['line-a']).toBe(10000);
    expect(alloc['line-b']).toBe(5000);
    expect(100000 - alloc['line-a']).toBe(90000); // ₹900 paid
    expect(50000 - alloc['line-b']).toBe(45000);  // ₹450 paid
  });

  it('handles odd-paise splits via largest-remainder without losing a single paisa', () => {
    const lines = [
      { id: 'l1', subtotalPaise: 1000 },
      { id: 'l2', subtotalPaise: 1000 },
      { id: 'l3', subtotalPaise: 1000 }
    ];
    const alloc = allocateDiscountPaise(lines, 100);
    expect(alloc.l1 + alloc.l2 + alloc.l3).toBe(100);
  });

  it('decomposes tax-inclusive price without double counting GST', () => {
    const { taxableValuePaise, gstAmountPaise } = decomposeInclusiveGst(118000, 1800);
    expect(taxableValuePaise).toBe(100000);
    expect(gstAmountPaise).toBe(18000);
    expect(taxableValuePaise + gstAmountPaise).toBe(118000);
  });

  it('ranks featured offers by price, delivery SLA, and seller rating', () => {
    const ranked = rankFeaturedOffers([
      { id: 'o1', pricePaise: 120000, shippingFeePaise: 0, deliveryDays: 4, sellerRating: 4.1, fulfillmentType: 'SELF', isActive: true, availableQty: 5 },
      { id: 'o2', pricePaise: 119000, shippingFeePaise: 0, deliveryDays: 1, sellerRating: 4.8, fulfillmentType: 'MARKETPLACE', isActive: true, availableQty: 5 },
      { id: 'o3', pricePaise: 99000, shippingFeePaise: 0, deliveryDays: 1, sellerRating: 4.9, fulfillmentType: 'MARKETPLACE', isActive: true, availableQty: 0 }
    ]);
    expect(ranked).toHaveLength(2);
    expect(ranked[0].id).toBe('o2');
  });
});

describe('@cartnest/shared i18n completeness guard', () => {
  it('enables only complete languages (en & hi) while keeping regional packs disabled until complete', () => {
    const catalog = getLanguageCatalog();
    expect(catalog.length).toBe(8);
    expect(isLanguageEnabled('en')).toBe(true);
    expect(isLanguageEnabled('hi')).toBe(true);
    expect(isLanguageEnabled('bn')).toBe(false);
    expect(isLanguageEnabled('ta')).toBe(false);
    expect(translate('hi', 'cart.title')).toBe('शॉपिंग कार्ट');
    // Fallback to English if incomplete locale requested directly
    expect(translate('bn', 'checkout.title')).toBe('Checkout');
  });
});
