/**
 * Deterministic paise allocation using the largest-remainder (Hamilton) method.
 * Ensures sum(allocations) === totalDiscountPaise exactly, with zero rounding drift.
 *
 * @param {Array<{ id: string, subtotalPaise: number }>} lines
 * @param {number} totalDiscountPaise
 * @returns {Record<string, number>}
 */
export function allocateDiscountPaise(lines, totalDiscountPaise) {
  const safeTotal = Math.max(0, Math.round(totalDiscountPaise || 0));
  const result = {};
  if (!lines.length || safeTotal === 0) {
    for (const line of lines) result[line.id] = 0;
    return result;
  }

  const grossSum = lines.reduce((acc, l) => acc + Math.max(0, Math.round(l.subtotalPaise)), 0);
  if (grossSum <= 0) {
    for (const line of lines) result[line.id] = 0;
    return result;
  }

  const clampedDiscount = Math.min(safeTotal, grossSum);

  const shares = lines.map((line) => {
    const sub = Math.max(0, Math.round(line.subtotalPaise));
    const exact = (sub * clampedDiscount) / grossSum;
    const floored = Math.min(sub, Math.floor(exact));
    return {
      id: line.id,
      sub,
      floored,
      remainder: exact - floored
    };
  });

  let allocated = shares.reduce((acc, s) => acc + s.floored, 0);
  let remaining = clampedDiscount - allocated;

  // Deterministic tie-breaker: largest remainder first, then original id order
  const sorted = [...shares].sort((a, b) => {
    if (b.remainder !== a.remainder) return b.remainder - a.remainder;
    return String(a.id).localeCompare(String(b.id));
  });

  for (const s of sorted) {
    if (remaining <= 0) break;
    if (s.floored < s.sub) {
      s.floored += 1;
      remaining -= 1;
    }
  }

  for (const s of shares) {
    result[s.id] = s.floored;
  }
  return result;
}

/**
 * Decomposes a GST-inclusive amount into taxable base + GST without ever adding tax on top.
 * Guarantees taxableValuePaise + gstAmountPaise === inclusiveTotalPaise.
 *
 * @param {number} inclusiveTotalPaise
 * @param {number} gstRateBps e.g. 1800 for 18%, 1200 for 12%, 500 for 5%, 0 for 0%
 */
export function decomposeInclusiveGst(inclusiveTotalPaise, gstRateBps = 1800) {
  const safeTotal = Math.max(0, Math.round(inclusiveTotalPaise || 0));
  const safeBps = Math.max(0, Math.round(gstRateBps || 0));
  if (safeBps === 0) {
    return { taxableValuePaise: safeTotal, gstAmountPaise: 0 };
  }
  const taxableValuePaise = Math.round((safeTotal * 10000) / (10000 + safeBps));
  const gstAmountPaise = safeTotal - taxableValuePaise;
  return { taxableValuePaise, gstAmountPaise };
}

/**
 * Computes featured offer ("Buy Box") score transparently using documented rules:
 * - Lower effective price (+shipping) carries 50% weight
 * - Faster delivery SLA carries 25% weight
 * - Seller rating & fulfilment reliability carries 25% weight
 * Only serviceable, in-stock active offers are eligible.
 */
export function rankFeaturedOffers(offers, { minPricePaise } = {}) {
  const eligible = offers.filter((o) => o.isActive && o.availableQty > 0 && o.isServiceable !== false);
  if (eligible.length === 0) return [];

  const minEffective =
    minPricePaise ??
    Math.min(...eligible.map((o) => o.pricePaise + (o.shippingFeePaise || 0)));

  return [...eligible]
    .map((offer) => {
      const effective = offer.pricePaise + (offer.shippingFeePaise || 0);
      const priceScore = minEffective > 0 ? (minEffective / effective) * 50 : 50;
      const days = Math.max(1, offer.deliveryDays || 3);
      const speedScore = Math.max(0, 25 - (days - 1) * 4);
      const ratingScore = ((Number(offer.sellerRating || 4.2) / 5) * 18) + (offer.fulfillmentType === 'MARKETPLACE' ? 7 : offer.fulfillmentType === 'PICKUP' ? 4 : 2);
      const totalScore = Number((priceScore + speedScore + ratingScore).toFixed(2));
      return { ...offer, buyBoxScore: totalScore };
    })
    .sort((a, b) => {
      if (b.buyBoxScore !== a.buyBoxScore) return b.buyBoxScore - a.buyBoxScore;
      return a.pricePaise - b.pricePaise;
    });
}
