import express from 'express';
import { prisma } from '../config/db.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { attachOptionalBuyer } from '../middleware/auth.js';
import {
  searchCatalogProducts,
  getAutocompleteSuggestions,
  getPinServiceability
} from '../services/catalogService.js';
import { getProductBySlugHydrated } from '../services/cartService.js';
import { STORE_CONFIG, SPECIAL_COLLECTION_HUBS } from '@cartnest/shared';

const router = express.Router();

router.get(
  '/storefront/home',
  attachOptionalBuyer,
  asyncHandler(async (req, res) => {
    const pinCode = String(req.query.pinCode || req.user?.deliveryPinCode || '560100');
    const recentSlugs = String(req.query.recent || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 8);

    const [campaigns, departments, under499Res, trendingRes, lightningRes, appliancesRes, localMakersRes, computersRes, brands] = await Promise.all([
      prisma.homepageCampaign.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' }
      }),
      prisma.department.findMany({
        where: { isActive: true },
        orderBy: { displayOrder: 'asc' }
      }),
      searchCatalogProducts({ maxPrice: 49900, sort: 'discount', limit: 8, pinCode }),
      searchCatalogProducts({ sort: 'featured', limit: 10, pinCode }),
      searchCatalogProducts({ minDiscount: 35, sort: 'discount', limit: 8, pinCode }),
      searchCatalogProducts({ department: 'appliances', limit: 4, pinCode }),
      searchCatalogProducts({ collection: 'local-makers', limit: 4, pinCode }),
      searchCatalogProducts({ department: 'computers', limit: 4, pinCode }),
      prisma.brand.findMany({ where: { isFeatured: true }, take: 8 })
    ]);

    // Recently viewed or first-time visitor alternative
    let recentlyViewed = [];
    if (recentSlugs.length > 0) {
      const rv = await prisma.product.findMany({
        where: { slug: { in: recentSlugs }, approvalStatus: 'APPROVED' },
        include: {
          brand: true,
          department: true,
          variants: { include: { offers: { where: { status: 'PUBLISHED' }, include: { seller: true }, take: 1 } }, take: 1 }
        }
      });
      recentlyViewed = rv.map((p) => ({
        id: p.id,
        slug: p.slug,
        title: p.title,
        imageUrl: p.variants[0]?.imageUrl || p.mediaUrls?.[0],
        pricePaise: p.variants[0]?.offers[0]?.pricePaise || p.variants[0]?.mrpPaise || 0,
        mrpPaise: p.variants[0]?.offers[0]?.mrpPaise || p.variants[0]?.mrpPaise || 0,
        avgRating: p.avgRating,
        reviewCount: p.reviewCount,
        departmentSlug: p.department.slug
      }));
    }

    // Buy Again from past buyer orders or top grocery/everyday staples fallback
    let buyAgain = [];
    if (req.user) {
      const pastItems = await prisma.orderItem.findMany({
        where: { order: { buyerId: req.user.id } },
        orderBy: { order: { createdAt: 'desc' } },
        take: 6
      });
      const seen = new Set();
      for (const pi of pastItems) {
        if (!seen.has(pi.productId)) {
          seen.add(pi.productId);
          const p = await prisma.product.findUnique({ where: { id: pi.productId }, select: { slug: true } });
          if (p) {
            buyAgain.push({
              id: pi.productId,
              slug: p.slug,
              title: pi.productTitle,
              imageUrl: pi.imageUrl,
              pricePaise: pi.unitPricePaise,
              mrpPaise: pi.unitMrpPaise,
              offerId: pi.offerId
            });
          }
        }
      }
    }
    if (buyAgain.length === 0) {
      buyAgain = (await searchCatalogProducts({ department: 'grocery', limit: 6, pinCode })).items;
    }

    const recommended = (await searchCatalogProducts({ sort: 'rating', limit: 8, pinCode })).items;
    const frequentlyBought = (await searchCatalogProducts({ department: 'electronics', limit: 4, pinCode })).items;

    res.json({
      success: true,
      storeConfig: STORE_CONFIG,
      heroPanels: campaigns.filter((c) => c.slotType === 'HERO_PANEL').slice(0, 4),
      fullBanners: campaigns.filter((c) => c.slotType === 'FULL_BANNER'),
      shoppingCards: campaigns.filter((c) => c.slotType === 'CARD_2X2').slice(0, 4),
      departments,
      featuredBrands: brands,
      specialHubs: SPECIAL_COLLECTION_HUBS,
      rows: {
        dealsUnder499: under499Res.items,
        appliancesCard: appliancesRes.items,
        localMakersCard: localMakersRes.items,
        computersCard: computersRes.items,
        trending: trendingRes.items,
        limitedTimeOffers: lightningRes.items,
        recommended,
        recentlyViewed: recentlyViewed.length ? recentlyViewed : trendingRes.items.slice(4, 10),
        continueShopping: trendingRes.items.slice(2, 8),
        buyAgain,
        frequentlyBoughtTogether: frequentlyBought
      }
    });
  })
);

router.get(
  '/catalog/departments',
  asyncHandler(async (_req, res) => {
    const departments = await prisma.department.findMany({
      where: { isActive: true },
      orderBy: { displayOrder: 'asc' },
      include: { _count: { select: { products: true } } }
    });
    res.json({ success: true, departments });
  })
);

router.get(
  '/catalog/brands',
  asyncHandler(async (_req, res) => {
    const brands = await prisma.brand.findMany({
      orderBy: { name: 'asc' },
      include: { _count: { select: { products: true } } }
    });
    res.json({ success: true, brands });
  })
);

router.get(
  '/catalog/brands/:slug',
  asyncHandler(async (req, res) => {
    const brand = await prisma.brand.findUnique({ where: { slug: req.params.slug } });
    if (!brand) return res.status(404).json({ success: false, message: 'Brand not found' });
    const products = await searchCatalogProducts({
      brand: brand.slug,
      pinCode: String(req.query.pinCode || '560100'),
      sort: String(req.query.sort || 'featured'),
      page: Number(req.query.page || 1)
    });
    res.json({ success: true, brand, ...products });
  })
);

router.get(
  '/catalog/sellers/:slug',
  asyncHandler(async (req, res) => {
    const seller = await prisma.sellerProfile.findUnique({
      where: { slug: req.params.slug },
      select: {
        id: true,
        slug: true,
        storeName: true,
        brandingTagline: true,
        brandingBannerUrl: true,
        ratingAvg: true,
        ratingCount: true,
        fulfillmentScore: true,
        pickupPinCode: true,
        status: true,
        createdAt: true
      }
    });
    if (!seller || seller.status !== 'APPROVED') {
      return res.status(404).json({ success: false, message: 'Seller storefront not found' });
    }
    const products = await searchCatalogProducts({
      seller: seller.slug,
      pinCode: String(req.query.pinCode || '560100'),
      page: Number(req.query.page || 1)
    });
    res.json({ success: true, seller, ...products });
  })
);

router.get(
  '/catalog/autocomplete',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '');
    const department = String(req.query.department || '');
    const result = await getAutocompleteSuggestions(q, department);
    res.json({ success: true, ...result });
  })
);

router.get(
  '/catalog/products',
  asyncHandler(async (req, res) => {
    const reservedKeys = new Set([
      'q', 'department', 'brand', 'collection', 'seller', 'minPrice', 'maxPrice',
      'minDiscount', 'minRating', 'inStockOnly', 'membershipOnly', 'sort', 'page', 'limit', 'pinCode'
    ]);
    const attrs = {};
    for (const [k, v] of Object.entries(req.query)) {
      if (!reservedKeys.has(k) && v) {
        attrs[k] = String(v);
      }
    }

    const result = await searchCatalogProducts({
      q: String(req.query.q || ''),
      department: String(req.query.department || ''),
      brand: String(req.query.brand || ''),
      collection: String(req.query.collection || ''),
      seller: String(req.query.seller || ''),
      minPrice: req.query.minPrice,
      maxPrice: req.query.maxPrice,
      minDiscount: req.query.minDiscount,
      minRating: req.query.minRating,
      inStockOnly: req.query.inStockOnly === 'true',
      membershipOnly: req.query.membershipOnly === 'true',
      sort: String(req.query.sort || 'featured'),
      page: Number(req.query.page || 1),
      limit: Number(req.query.limit || 24),
      pinCode: String(req.query.pinCode || '560100'),
      attrs
    });

    res.set('Cache-Control', 'public, max-age=30');
    res.json({ success: true, ...result });
  })
);

router.get(
  '/catalog/products/:slug',
  asyncHandler(async (req, res) => {
    const pinCode = String(req.query.pinCode || '560100');
    const product = await getProductBySlugHydrated(req.params.slug, pinCode);
    if (!product || product.approvalStatus === 'REJECTED') {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }

    const related = await searchCatalogProducts({
      department: product.department.slug,
      limit: 6,
      pinCode
    });

    res.json({
      success: true,
      product,
      relatedProducts: related.items.filter((i) => i.id !== product.id).slice(0, 5)
    });
  })
);

router.get(
  '/serviceability',
  asyncHandler(async (req, res) => {
    const pinCode = String(req.query.pinCode || '');
    const result = await getPinServiceability(pinCode);
    res.json({ success: true, ...result });
  })
);

router.get(
  '/coupons/public',
  asyncHandler(async (_req, res) => {
    const coupons = await prisma.coupon.findMany({
      where: {
        isActive: true,
        OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }]
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, coupons });
  })
);

router.get(
  '/pages/:slug',
  asyncHandler(async (req, res) => {
    const staticPages = {
      about: {
        title: `About ${STORE_CONFIG.storeName}`,
        body: `${STORE_CONFIG.legalEntityName} operates ${STORE_CONFIG.storeName}, an Indian multi-vendor digital marketplace built for transparent pricing, GST-compliant invoicing, local artisan empowerment (CartNest Karigar), and reliable pan-India fulfilment.`
      },
      privacy: {
        title: 'Privacy Notice',
        body: `${STORE_CONFIG.storeName} collects only the minimum profile, shipping PIN/address, and transaction metadata necessary to process orders and support requests. Identity KYC records (PAN, GSTIN, bank account) are strictly masked in public views and logs.`
      },
      terms: {
        title: 'Conditions of Use & Sale',
        body: `All listed prices are in Indian Rupees (INR) inclusive of applicable Goods & Services Tax (GST). Each marketplace order may be split into seller-specific shipments with independent seller invoices and return windows.`
      },
      returns: {
        title: 'Returns, Replacements & Refunds Policy',
        body: 'Most electronics, fashion, home and lifestyle products carry a 10-day return or replacement window from delivery. Sealed fresh grocery items carry a 2-day quality issue replacement window.'
      },
      'safety-notices': {
        title: 'Product Safety & Recall Notices',
        body: 'CartNest actively monitors manufacturer safety advisories. Recalled products are flagged across product pages and blocked from new checkout.'
      },
      affiliate: {
        title: 'CartNest Associates (Affiliate Programme)',
        body: 'Creators, reviewers, and publishers in India can register via partner onboarding to earn referral commissions on verified marketplace orders (sandbox programme overview).'
      }
    };
    const page = staticPages[req.params.slug];
    if (!page) return res.status(404).json({ success: false, message: 'Information page not found' });
    res.json({ success: true, slug: req.params.slug, ...page });
  })
);

router.get(
  '/sitemap.xml',
  asyncHandler(async (_req, res) => {
    const [depts, products] = await Promise.all([
      prisma.department.findMany({ select: { slug: true } }),
      prisma.product.findMany({ where: { approvalStatus: 'APPROVED' }, select: { slug: true, updatedAt: true } })
    ]);

    const urls = [
      '<url><loc>http://localhost:5173/</loc></url>',
      ...depts.map((d) => `<url><loc>http://localhost:5173/department/${d.slug}</loc></url>`),
      ...products.map((p) => `<url><loc>http://localhost:5173/product/${p.slug}</loc><lastmod>${p.updatedAt.toISOString()}</lastmod></url>`)
    ].join('');

    res.set('Content-Type', 'application/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  })
);

export default router;
