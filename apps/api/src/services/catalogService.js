import { prisma } from '../config/db.js';
import { DEPARTMENTS, rankFeaturedOffers } from '@cartnest/shared';

function levenshtein(a, b) {
  const s = a.toLowerCase();
  const t = b.toLowerCase();
  if (s === t) return 0;
  if (!s.length) return t.length;
  if (!t.length) return s.length;
  const dp = Array.from({ length: t.length + 1 }, (_, i) => i);
  for (let i = 1; i <= s.length; i += 1) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= t.length; j += 1) {
      const temp = dp[j];
      dp[j] = s[i - 1] === t[j - 1] ? prev : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[t.length];
}

export async function getPinServiceability(pinCode) {
  if (!pinCode || !/^[1-9][0-9]{5}$/.test(pinCode)) {
    return {
      pinCode: pinCode || '',
      isServiceable: false,
      codAvailable: false,
      message: 'Please enter a valid 6-digit Indian PIN code.'
    };
  }

  const prefix = pinCode.slice(0, 3);
  const zone = await prisma.shippingZone.findUnique({ where: { pinPrefix: prefix } });

  if (zone && !zone.isServiceable) {
    return {
      pinCode,
      city: zone.city,
      state: zone.state,
      isServiceable: false,
      codAvailable: false,
      grocerySlotEligible: false,
      message: `Delivery is currently unavailable for PIN ${pinCode} (${zone.city}).`
    };
  }

  const resolved = zone || {
    city: 'Pan-India Serviceable Hub',
    state: 'India',
    zoneType: 'TIER2',
    isServiceable: true,
    codAvailable: true,
    standardDays: 4,
    expressDays: 2,
    grocerySlotEligible: false
  };

  return {
    pinCode,
    city: resolved.city,
    state: resolved.state,
    zoneType: resolved.zoneType,
    isServiceable: resolved.isServiceable,
    codAvailable: resolved.codAvailable,
    standardDays: resolved.standardDays,
    expressDays: resolved.expressDays,
    grocerySlotEligible: resolved.grocerySlotEligible,
    message: `Delivering to ${resolved.city}, ${resolved.state} (${pinCode})`
  };
}

export function attachOfferPricing(product, pinServiceability) {
  const variants = (product.variants || []).map((v) => {
    const rawOffers = (v.offers || [])
      .filter((o) => o.status === 'PUBLISHED' && o.seller?.status === 'APPROVED')
      .map((o) => ({
        ...o,
        sellerName: o.seller.storeName,
        sellerSlug: o.seller.slug,
        sellerRating: o.seller.ratingAvg,
        sellerRatingCount: o.seller.ratingCount,
        isServiceable: pinServiceability ? pinServiceability.isServiceable : true
      }));

    const ranked = rankFeaturedOffers(rawOffers);
    const allPublished = [...rawOffers].sort((a, b) => a.pricePaise - b.pricePaise);
    const featuredOffer = ranked[0] || allPublished[0] || null;

    return {
      ...v,
      featuredOffer,
      offers: ranked.length ? ranked : allPublished
    };
  });

  const defaultVariant = variants.find((v) => v.isDefault) || variants[0] || null;
  const primaryOffer = defaultVariant?.featuredOffer || variants.find((v) => v.featuredOffer)?.featuredOffer || null;

  return {
    ...product,
    variants,
    defaultVariant,
    primaryOffer
  };
}

export async function searchCatalogProducts(params = {}) {
  const {
    q = '',
    department = '',
    brand = '',
    collection = '',
    seller = '',
    minPrice,
    maxPrice,
    minDiscount,
    minRating,
    inStockOnly = false,
    membershipOnly = false,
    sort = 'featured',
    page = 1,
    limit = 24,
    pinCode = '560100',
    attrs = {}
  } = params;

  const pinInfo = await getPinServiceability(pinCode);
  const where = { approvalStatus: 'APPROVED' };

  if (department) where.department = { slug: department };
  if (brand) where.brand = { slug: brand };
  if (collection === 'custom-products') where.isCustomMade = true;
  if (collection === 'clearance') where.isClearance = true;
  if (collection === 'local-makers') where.isLocalMaker = true;
  if (collection === 'new-brands') where.isNewBrand = true;
  if (collection === 'wholesale') where.isWholesaleEligible = true;
  if (membershipOnly) where.isMembershipEligible = true;

  if (minRating) {
    where.avgRating = { gte: Number(minRating) };
  }

  const allMatches = await prisma.product.findMany({
    where,
    include: {
      brand: true,
      department: true,
      variants: {
        include: {
          offers: {
            where: { status: 'PUBLISHED' },
            include: { seller: true }
          }
        }
      }
    }
  });

  const queryLower = q.trim().toLowerCase();
  let filtered = allMatches.map((p) => attachOfferPricing(p, pinInfo)).filter((p) => p.primaryOffer || p.variants.some((v) => v.offers.length > 0));

  if (seller) {
    filtered = filtered.filter((p) =>
      p.variants.some((v) => v.offers.some((o) => o.sellerSlug === seller || o.sellerId === seller))
    );
  }

  // Search text matching with typo tolerance fallback
  if (queryLower) {
    const tokens = queryLower.split(/\s+/).filter(Boolean);
    const exactMatches = filtered.filter((p) => {
      const hay = `${p.title} ${p.brand.name} ${p.department.name} ${p.description} ${p.variants.map((v) => `${v.title} ${v.skuCode}`).join(' ')}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });

    if (exactMatches.length > 0) {
      filtered = exactMatches;
    } else {
      // Typo-tolerant distance search across product title words, brand, and department
      filtered = filtered.filter((p) => {
        const words = `${p.title} ${p.brand.name} ${p.department.name}`.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
        return tokens.every((tok) =>
          words.some((w) => w.includes(tok) || (tok.length >= 4 && levenshtein(tok, w) <= 2))
        );
      });
    }
  }

  // Collect facet counts before applying variant-attribute/price filters
  const brandFacetMap = new Map();
  const deptFacetMap = new Map();
  const attrFacetMap = {};

  for (const p of filtered) {
    brandFacetMap.set(p.brand.slug, { slug: p.brand.slug, name: p.brand.name, count: (brandFacetMap.get(p.brand.slug)?.count || 0) + 1 });
    deptFacetMap.set(p.department.slug, { slug: p.department.slug, name: p.department.shortName, count: (deptFacetMap.get(p.department.slug)?.count || 0) + 1 });

    for (const v of p.variants) {
      const vAttrs = v.attributes || {};
      for (const [k, val] of Object.entries(vAttrs)) {
        if (!val) continue;
        if (!attrFacetMap[k]) attrFacetMap[k] = new Map();
        attrFacetMap[k].set(String(val), (attrFacetMap[k].get(String(val)) || 0) + 1);
      }
    }
  }

  // Apply attribute filters (e.g. ram=8 GB, storage=128 GB, size=M)
  for (const [attrKey, attrVal] of Object.entries(attrs)) {
    if (!attrVal) continue;
    const expected = String(attrVal).toLowerCase();
    filtered = filtered.filter((p) =>
      p.variants.some((v) => String(v.attributes?.[attrKey] || '').toLowerCase() === expected)
    );
  }

  if (inStockOnly) {
    filtered = filtered.filter((p) =>
      p.variants.some((v) => v.offers.some((o) => o.stockQty - o.reservedQty > 0))
    );
  }

  if (minPrice !== undefined && minPrice !== '' && Number.isFinite(Number(minPrice))) {
    const minP = Number(minPrice);
    filtered = filtered.filter((p) => p.primaryOffer && p.primaryOffer.pricePaise >= minP);
  }

  if (maxPrice !== undefined && maxPrice !== '' && Number.isFinite(Number(maxPrice))) {
    const maxP = Number(maxPrice);
    filtered = filtered.filter((p) => p.primaryOffer && p.primaryOffer.pricePaise <= maxP);
  }

  if (minDiscount !== undefined && minDiscount !== '' && Number.isFinite(Number(minDiscount))) {
    const minD = Number(minDiscount);
    filtered = filtered.filter((p) => {
      if (!p.primaryOffer || !p.primaryOffer.mrpPaise) return false;
      const pct = Math.round(((p.primaryOffer.mrpPaise - p.primaryOffer.pricePaise) / p.primaryOffer.mrpPaise) * 100);
      return pct >= minD;
    });
  }

  // Sort
  filtered.sort((a, b) => {
    const pa = a.primaryOffer?.pricePaise ?? 0;
    const pb = b.primaryOffer?.pricePaise ?? 0;
    switch (sort) {
      case 'price_asc':
        return pa - pb;
      case 'price_desc':
        return pb - pa;
      case 'rating':
        return b.avgRating - a.avgRating || b.reviewCount - a.reviewCount;
      case 'newest':
        return new Date(b.createdAt) - new Date(a.createdAt);
      case 'discount': {
        const da = a.primaryOffer ? (a.primaryOffer.mrpPaise - pa) / Math.max(1, a.primaryOffer.mrpPaise) : 0;
        const db = b.primaryOffer ? (b.primaryOffer.mrpPaise - pb) / Math.max(1, b.primaryOffer.mrpPaise) : 0;
        return db - da;
      }
      case 'featured':
      default: {
        const sa = (a.primaryOffer?.isSponsored ? 5000 : 0) + a.soldCount30d + a.avgRating * 100;
        const sb = (b.primaryOffer?.isSponsored ? 5000 : 0) + b.soldCount30d + b.avgRating * 100;
        return sb - sa;
      }
    }
  });

  const total = filtered.length;
  const safeLimit = Math.min(60, Math.max(1, Number(limit) || 24));
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const safePage = Math.min(totalPages, Math.max(1, Number(page) || 1));
  const offset = (safePage - 1) * safeLimit;

  const pageItems = filtered.slice(offset, offset + safeLimit).map((p) => {
    const offer = p.primaryOffer;
    const discountPercent =
      offer && offer.mrpPaise > offer.pricePaise
        ? Math.round(((offer.mrpPaise - offer.pricePaise) / offer.mrpPaise) * 100)
        : 0;

    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      brand: { slug: p.brand.slug, name: p.brand.name },
      department: { slug: p.department.slug, name: p.department.name, shortName: p.department.shortName },
      imageUrl: p.defaultVariant?.imageUrl || p.mediaUrls?.[0],
      avgRating: p.avgRating,
      reviewCount: p.reviewCount,
      soldCount30d: p.soldCount30d,
      isCustomMade: p.isCustomMade,
      isClearance: p.isClearance,
      isLocalMaker: p.isLocalMaker,
      isNewBrand: p.isNewBrand,
      isWholesaleEligible: p.isWholesaleEligible,
      isMembershipEligible: p.isMembershipEligible,
      variantCount: p.variants.length,
      defaultVariantId: p.defaultVariant?.id,
      defaultOfferId: offer?.id,
      pricePaise: offer?.pricePaise || 0,
      mrpPaise: offer?.mrpPaise || 0,
      discountPercent,
      stockAvailable: offer ? Math.max(0, offer.stockQty - offer.reservedQty) : 0,
      deliveryDays: pinInfo.isServiceable ? (offer?.deliveryDays || pinInfo.standardDays) : null,
      isSponsored: Boolean(offer?.isSponsored),
      offerTerms: offer?.offerTerms,
      sellerName: offer?.sellerName,
      sellerSlug: offer?.sellerSlug,
      variants: p.variants.map((v) => ({
        id: v.id,
        title: v.title,
        skuCode: v.skuCode,
        attributes: v.attributes,
        imageUrl: v.imageUrl,
        defaultOfferId: v.featuredOffer?.id,
        pricePaise: v.featuredOffer?.pricePaise || v.mrpPaise,
        mrpPaise: v.featuredOffer?.mrpPaise || v.mrpPaise,
        stockAvailable: v.featuredOffer ? Math.max(0, v.featuredOffer.stockQty - v.featuredOffer.reservedQty) : 0
      }))
    };
  });

  const deptMeta = DEPARTMENTS.find((d) => d.slug === department);
  const allowedFacetKeys = deptMeta ? deptMeta.filterKeys : Object.keys(attrFacetMap).slice(0, 6);
  const dynamicFacets = {};
  for (const key of allowedFacetKeys) {
    if (attrFacetMap[key]) {
      dynamicFacets[key] = Array.from(attrFacetMap[key].entries())
        .map(([value, count]) => ({ value, count }))
        .sort((a, b) => b.count - a.count);
    }
  }

  let suggestions = [];
  if (total === 0) {
    suggestions = await prisma.product.findMany({
      where: { approvalStatus: 'APPROVED' },
      take: 4,
      orderBy: { soldCount30d: 'desc' },
      select: { id: true, slug: true, title: true, mediaUrls: true }
    });
  }

  return {
    items: pageItems,
    total,
    page: safePage,
    limit: safeLimit,
    totalPages,
    pinInfo,
    facets: {
      brands: Array.from(brandFacetMap.values()).sort((a, b) => b.count - a.count),
      departments: Array.from(deptFacetMap.values()).sort((a, b) => b.count - a.count),
      attributes: dynamicFacets
    },
    suggestions
  };
}

export async function getAutocompleteSuggestions(q = '', department = '') {
  const query = q.trim().toLowerCase();
  if (!query) {
    return { products: [], brands: [], departments: [] };
  }

  const [products, brands, departments] = await Promise.all([
    prisma.product.findMany({
      where: {
        approvalStatus: 'APPROVED',
        ...(department ? { department: { slug: department } } : {})
      },
      include: {
        brand: true,
        department: true,
        variants: {
          take: 1,
          include: {
            offers: {
              where: { status: 'PUBLISHED' },
              orderBy: { pricePaise: 'asc' },
              take: 1
            }
          }
        }
      }
    }),
    prisma.brand.findMany({ take: 20 }),
    prisma.department.findMany({ orderBy: { displayOrder: 'asc' } })
  ]);

  const matchedProducts = products
    .filter((p) => {
      const text = `${p.title} ${p.brand.name} ${p.department.name}`.toLowerCase();
      if (text.includes(query)) return true;
      return text.split(/\s+/).some((w) => query.length >= 4 && levenshtein(query, w) <= 2);
    })
    .slice(0, 7)
    .map((p) => {
      const offer = p.variants[0]?.offers[0];
      return {
        id: p.id,
        slug: p.slug,
        title: p.title,
        departmentName: p.department.shortName,
        departmentSlug: p.department.slug,
        imageUrl: p.variants[0]?.imageUrl || p.mediaUrls?.[0],
        pricePaise: offer?.pricePaise || p.variants[0]?.mrpPaise || 0
      };
    });

  const matchedBrands = brands
    .filter((b) => b.name.toLowerCase().includes(query))
    .slice(0, 3)
    .map((b) => ({ slug: b.slug, name: b.name }));

  const matchedDepts = departments
    .filter((d) => d.name.toLowerCase().includes(query) || d.shortName.toLowerCase().includes(query))
    .slice(0, 3)
    .map((d) => ({ slug: d.slug, name: d.name }));

  return {
    products: matchedProducts,
    brands: matchedBrands,
    departments: matchedDepts
  };
}
