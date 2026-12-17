import fs from 'node:fs';
import path from 'node:path';
import { prisma } from '../src/config/db.js';
import { hashPassword } from '../src/utils/crypto.js';
import { DEPARTMENTS, STORE_CONFIG, decomposeInclusiveGst } from '@cartnest/shared';
import { SEED_SELLERS, SEED_BRANDS, buildFullProductCatalog } from './catalog-data.js';
import { MEDIA_ROOT, ensureMediaDir, buildProductSvg, buildBannerSvg } from '../scripts/generate-media.js';

export async function seedDatabase({ silent = false } = {}) {
  const log = (...args) => {
    if (!silent) console.log(...args);
  };

  log('🎨 Generating local studio media assets & manifest...');
  ensureMediaDir();
  const manifest = [];

  // 1. Seed Departments (20)
  log('📂 Seeding 20 departments...');
  const deptMap = {};
  for (let i = 0; i < DEPARTMENTS.length; i += 1) {
    const d = DEPARTMENTS[i];
    const dept = await prisma.department.upsert({
      where: { slug: d.slug },
      update: {
        name: d.name,
        shortName: d.shortName,
        icon: d.icon,
        gstBps: d.gstBps,
        filterKeys: d.filterKeys,
        displayOrder: i + 1,
        isActive: true
      },
      create: {
        slug: d.slug,
        name: d.name,
        shortName: d.shortName,
        icon: d.icon,
        gstBps: d.gstBps,
        filterKeys: d.filterKeys,
        displayOrder: i + 1,
        isActive: true
      }
    });
    deptMap[d.slug] = dept;
  }

  // 2. Seed Brands
  log('🏷️  Seeding brands...');
  const brandMap = {};
  for (const b of SEED_BRANDS) {
    const brand = await prisma.brand.upsert({
      where: { slug: b.slug },
      update: {
        name: b.name,
        tagline: b.tagline,
        isNewBrand: Boolean(b.isNewBrand),
        isLocalMaker: Boolean(b.isLocalMaker),
        isFeatured: Boolean(b.isFeatured)
      },
      create: {
        slug: b.slug,
        name: b.name,
        tagline: b.tagline,
        isNewBrand: Boolean(b.isNewBrand),
        isLocalMaker: Boolean(b.isLocalMaker),
        isFeatured: Boolean(b.isFeatured)
      }
    });
    brandMap[b.slug] = brand;
  }

  // 3. Seed Admin, Demo Buyer, Second Buyer, and 8 Sellers
  log('👤 Seeding demo users, admin, and 8 sellers...');
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@cartnest.in' },
    update: {},
    create: {
      email: 'admin@cartnest.in',
      phone: '+919900000001',
      passwordHash: hashPassword('Admin@123'),
      fullName: 'Siddharth Rao (Admin)',
      role: 'ADMIN',
      isVerified: true,
      deliveryPinCode: '560100'
    }
  });

  const buyerUser = await prisma.user.upsert({
    where: { email: 'buyer@cartnest.in' },
    update: {},
    create: {
      email: 'buyer@cartnest.in',
      phone: '+919876543210',
      passwordHash: hashPassword('Buyer@123'),
      fullName: 'Aarav Sharma',
      role: 'BUYER',
      isVerified: true,
      deliveryPinCode: '560100',
      membershipTier: 'PLUS_ANNUAL',
      membershipExpiresAt: new Date(Date.now() + 300 * 24 * 60 * 60 * 1000),
      membershipAutoRenew: true,
      isBusinessAccount: true,
      businessName: 'Sharma Tech Consulting LLP',
      businessGstin: '29AABCS1234A1Z5',
      rewardPoints: 450,
      storeCreditPaise: 50000 // ₹500 store credit
    }
  });

  const buyer2User = await prisma.user.upsert({
    where: { email: 'buyer2@cartnest.in' },
    update: {},
    create: {
      email: 'buyer2@cartnest.in',
      phone: '+919876543219',
      passwordHash: hashPassword('Buyer@123'),
      fullName: 'Priya Menon',
      role: 'BUYER',
      isVerified: true,
      deliveryPinCode: '400001',
      storeCreditPaise: 25000
    }
  });

  const existingBuyerAddr = await prisma.address.findFirst({ where: { userId: buyerUser.id } });
  let buyerAddress = existingBuyerAddr;
  if (!buyerAddress) {
    buyerAddress = await prisma.address.create({
      data: {
        userId: buyerUser.id,
        fullName: 'Aarav Sharma',
        mobile: '+919876543210',
        pinCode: '560100',
        line1: 'Flat 402, Skylark Residency, 14th Main',
        line2: 'Electronic City Phase II',
        landmark: 'Near Metro Pillar 64',
        city: 'Bengaluru',
        state: 'Karnataka',
        addressType: 'HOME',
        deliveryInstructions: 'Call on arrival; leave with security desk if unavailable.',
        isDefault: true
      }
    });
  }

  const existingBuyer2Addr = await prisma.address.findFirst({ where: { userId: buyer2User.id } });
  if (!existingBuyer2Addr) {
    await prisma.address.create({
      data: {
        userId: buyer2User.id,
        fullName: 'Priya Menon',
        mobile: '+919876543219',
        pinCode: '400001',
        line1: '18B Sea Breeze Apartments, Marine Drive',
        line2: 'Fort',
        city: 'Mumbai',
        state: 'Maharashtra',
        addressType: 'HOME',
        isDefault: true
      }
    });
  }

  const sellerMap = {};
  for (const s of SEED_SELLERS) {
    const sellerUser = await prisma.user.upsert({
      where: { email: s.email },
      update: {},
      create: {
        email: s.email,
        phone: s.phone,
        passwordHash: hashPassword('Seller@123'),
        fullName: s.fullName,
        role: 'SELLER',
        isVerified: true,
        deliveryPinCode: s.pinCode
      }
    });

    const sellerProfile = await prisma.sellerProfile.upsert({
      where: { userId: sellerUser.id },
      update: {
        status: 'APPROVED',
        ratingAvg: s.ratingAvg,
        ratingCount: s.ratingCount,
        fulfillmentScore: s.fulfillmentScore
      },
      create: {
        userId: sellerUser.id,
        slug: s.slug,
        storeName: s.storeName,
        legalName: s.legalName,
        ownerName: s.fullName,
        supportEmail: s.email,
        supportPhone: s.phone,
        gstin: s.gstin,
        pan: s.pan,
        pickupPinCode: s.pinCode,
        pickupAddress: s.address,
        returnAddress: s.address,
        bankAccountName: s.legalName,
        bankAccountNumber: `918273645${SEED_SELLERS.indexOf(s) + 101}`,
        ifscCode: s.ifsc,
        status: 'APPROVED',
        brandingTagline: s.tagline,
        ratingAvg: s.ratingAvg,
        ratingCount: s.ratingCount,
        fulfillmentScore: s.fulfillmentScore,
        accountHealthStatus: 'GOOD',
        kycDocs: [
          { type: 'GST_CERTIFICATE', status: 'VERIFIED', docNumberMask: `${s.gstin.slice(0, 4)}...` },
          { type: 'PAN_CARD', status: 'VERIFIED', docNumberMask: `${s.pan.slice(0, 4)}...` }
        ]
      }
    });

    await prisma.sellerWarehouse.upsert({
      where: { sellerId_code: { sellerId: sellerProfile.id, code: 'MAIN-WH-01' } },
      update: {},
      create: {
        sellerId: sellerProfile.id,
        name: `${s.city} Primary Fulfilment Centre`,
        code: 'MAIN-WH-01',
        pinCode: s.pinCode,
        address: s.address,
        city: s.city,
        state: s.state,
        isDefault: true
      }
    });

    sellerMap[s.key] = sellerProfile;
  }

  // 4. Seed Shipping Zones across major Indian PIN prefixes
  log('🚚 Seeding Indian PIN shipping zones...');
  const zones = [
    { pinPrefix: '560', city: 'Bengaluru', state: 'Karnataka', zoneType: 'METRO', standardDays: 2, expressDays: 1, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '400', city: 'Mumbai', state: 'Maharashtra', zoneType: 'METRO', standardDays: 2, expressDays: 1, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '110', city: 'New Delhi', state: 'Delhi', zoneType: 'METRO', standardDays: 2, expressDays: 1, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '700', city: 'Kolkata', state: 'West Bengal', zoneType: 'METRO', standardDays: 2, expressDays: 1, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '600', city: 'Chennai', state: 'Tamil Nadu', zoneType: 'METRO', standardDays: 2, expressDays: 1, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '500', city: 'Hyderabad', state: 'Telangana', zoneType: 'METRO', standardDays: 2, expressDays: 1, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '411', city: 'Pune', state: 'Maharashtra', zoneType: 'TIER1', standardDays: 3, expressDays: 1, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '302', city: 'Jaipur', state: 'Rajasthan', zoneType: 'TIER1', standardDays: 3, expressDays: 2, grocerySlotEligible: false, codAvailable: true },
    { pinPrefix: '380', city: 'Ahmedabad', state: 'Gujarat', zoneType: 'TIER1', standardDays: 3, expressDays: 2, grocerySlotEligible: true, codAvailable: true },
    { pinPrefix: '226', city: 'Lucknow', state: 'Uttar Pradesh', zoneType: 'TIER2', standardDays: 4, expressDays: 2, grocerySlotEligible: false, codAvailable: true },
    { pinPrefix: '999', city: 'Unserviceable Test Zone', state: 'Remote', zoneType: 'REMOTE', isServiceable: false, standardDays: 7, expressDays: 5, grocerySlotEligible: false, codAvailable: false }
  ];
  for (const z of zones) {
    await prisma.shippingZone.upsert({
      where: { pinPrefix: z.pinPrefix },
      update: z,
      create: z
    });
  }

  // 5. Seed 124 Products + Variants + Offers + Media + PriceHistory + Reviews
  log('📦 Seeding 124 products, variants, overlapping offers, and studio assets...');
  const catalog = buildFullProductCatalog();
  const seededOfferIds = {};
  const seededProductIds = {};

  for (let i = 0; i < catalog.length; i += 1) {
    const item = catalog[i];
    const dept = deptMap[item.deptSlug];
    const brand = brandMap[item.brand] || Object.values(brandMap)[0];
    const primarySeller = sellerMap[item.seller];

    // Write unique local product SVG
    const productImgName = `${item.slug}.svg`;
    const productSvg = buildProductSvg({
      slug: item.slug,
      title: item.title,
      brandName: brand.name,
      deptSlug: item.deptSlug,
      index: i
    });
    fs.writeFileSync(path.join(MEDIA_ROOT, 'products', productImgName), productSvg, 'utf8');
    const mainMediaUrl = `/media/products/${productImgName}`;
    manifest.push({
      path: mainMediaUrl,
      productSlug: item.slug,
      source: 'CartNest Studio Generated Original SVG',
      license: 'Original Asset (MIT/Project Owned)'
    });

    // Generate 2 extra gallery angle images per product so PDP thumbnail rail is rich
    const alt1Name = `${item.slug}-detail.svg`;
    fs.writeFileSync(
      path.join(MEDIA_ROOT, 'products', alt1Name),
      buildProductSvg({
        slug: `${item.slug}-angle`,
        title: `${item.title} (Detail)`,
        brandName: brand.name,
        deptSlug: item.deptSlug,
        variantLabel: 'DETAIL VIEW',
        accentOverride: '#007185',
        index: i + 3
      }),
      'utf8'
    );
    const alt2Name = `${item.slug}-specs.svg`;
    fs.writeFileSync(
      path.join(MEDIA_ROOT, 'products', alt2Name),
      buildProductSvg({
        slug: `${item.slug}-box`,
        title: `${item.title} (In Box)`,
        brandName: brand.name,
        deptSlug: item.deptSlug,
        variantLabel: 'IN THE BOX',
        accentOverride: '#c2410c',
        index: i + 7
      }),
      'utf8'
    );

    const existingProduct = await prisma.product.findUnique({ where: { slug: item.slug } });
    const productData = {
      title: item.title,
      brandId: brand.id,
      departmentId: dept.id,
      categoryPath: [dept.name, brand.name],
      description: `${item.title} engineered for Indian households and professionals. Backed by GST billing, pan-India serviceable PIN delivery, and verified CartNest quality standards.`,
      bulletPoints: [
        `Authentic ${brand.name} quality backed by manufacturer warranty`,
        `Tax-inclusive INR pricing with eligible GST tax invoice on ${STORE_CONFIG.storeName} Business`,
        `Multi-point CartNest packaging & tamper-evident delivery`,
        item.isLocalMaker ? 'Handcrafted directly by verified Indian Karigar artisan collective' : 'Pan-India rapid dispatch from regional fulfilment hub'
      ],
      specs: {
        Brand: brand.name,
        Department: dept.name,
        'Country of Origin': 'India',
        'GST Slab': `${(dept.gstBps / 100).toFixed(0)}% (Inclusive)`
      },
      warrantySummary: dept.slug === 'grocery' || dept.slug === 'beauty' ? 'Sealed Freshness Guarantee' : '1 Year Brand Replacement Warranty',
      returnWindowDays: dept.slug === 'grocery' ? 2 : 10,
      isReturnable: true,
      isCustomMade: Boolean(item.isCustom),
      isClearance: Boolean(item.isClearance),
      isLocalMaker: Boolean(item.isLocalMaker),
      isNewBrand: Boolean(item.isNewBrand),
      isWholesaleEligible: Boolean(item.isWholesale),
      isMembershipEligible: true,
      codEligible: item.price < 5000000,
      gstRateBps: dept.gstBps,
      mediaUrls: [mainMediaUrl, `/media/products/${alt1Name}`, `/media/products/${alt2Name}`],
      videoUrl: i < 15 ? mainMediaUrl : null,
      approvalStatus: 'APPROVED',
      avgRating: item.rating,
      reviewCount: item.reviews,
      soldCount30d: item.sold
    };

    const product = existingProduct
      ? await prisma.product.update({ where: { id: existingProduct.id }, data: productData })
      : await prisma.product.create({ data: { slug: item.slug, ...productData } });

    seededProductIds[item.slug] = product.id;

    // Seed Variants + Offers
    const primaryWarehouse = await prisma.sellerWarehouse.findFirst({ where: { sellerId: primarySeller.id } });
    for (let vIdx = 0; vIdx < item.variants.length; vIdx += 1) {
      const v = item.variants[vIdx];
      const vImgName = `${v.sku.toLowerCase()}.svg`;
      const vSvg = buildProductSvg({
        slug: v.sku,
        title: item.title,
        brandName: brand.name,
        deptSlug: item.deptSlug,
        variantLabel: v.title,
        accentOverride: vIdx === 1 ? '#0f766e' : undefined,
        index: i + vIdx
      });
      fs.writeFileSync(path.join(MEDIA_ROOT, 'variants', vImgName), vSvg, 'utf8');
      const vImgUrl = `/media/variants/${vImgName}`;

      const variant = await prisma.productVariant.upsert({
        where: { skuCode: v.sku },
        update: {
          title: v.title,
          attributes: v.attrs,
          mrpPaise: v.mrp,
          imageUrl: vImgUrl,
          isDefault: vIdx === 0
        },
        create: {
          productId: product.id,
          skuCode: v.sku,
          barcode: `890${String(1000000000 + i * 10 + vIdx)}`,
          title: v.title,
          attributes: v.attrs,
          mrpPaise: v.mrp,
          imageUrl: vImgUrl,
          isDefault: vIdx === 0
        }
      });

      const primaryOffer = await prisma.sellerOffer.upsert({
        where: { variantId_sellerId: { variantId: variant.id, sellerId: primarySeller.id } },
        update: {
          pricePaise: v.price,
          mrpPaise: v.mrp,
          stockQty: v.stock,
          reservedQty: 0,
          status: 'PUBLISHED',
          isFeaturedWinner: true
        },
        create: {
          variantId: variant.id,
          sellerId: primarySeller.id,
          warehouseId: primaryWarehouse?.id || null,
          sellerSku: `${primarySeller.slug.slice(0, 4).toUpperCase()}-${v.sku}`,
          pricePaise: v.price,
          mrpPaise: v.mrp,
          bulkMinQty: 5,
          bulkPricePaise: Math.round(v.price * 0.92),
          stockQty: v.stock,
          reservedQty: 0,
          lowStockThreshold: 5,
          minPriceFloorPaise: Math.round(v.price * 0.8),
          deliveryDays: 1,
          shippingFeePaise: 0,
          fulfillmentType: 'MARKETPLACE',
          status: 'PUBLISHED',
          isFeaturedWinner: true,
          offerTerms: v.price >= 200000 ? 'No Cost EMI available · 5% CartNest Pay cashback' : 'Free delivery with CartNest Plus',
          isSponsored: i % 11 === 0 && vIdx === 0
        }
      });
      seededOfferIds[`${item.slug}:${vIdx}:primary`] = primaryOffer.id;

      // Second seller overlapping offer for multi-seller scenarios
      if (item.secondSeller && vIdx === 0) {
        const secondSeller = sellerMap[item.secondSeller];
        const secondWh = await prisma.sellerWarehouse.findFirst({ where: { sellerId: secondSeller.id } });
        const secondOffer = await prisma.sellerOffer.upsert({
          where: { variantId_sellerId: { variantId: variant.id, sellerId: secondSeller.id } },
          update: {
            pricePaise: item.secondPrice || v.price + 5000,
            mrpPaise: v.mrp,
            stockQty: 18,
            reservedQty: 0,
            status: 'PUBLISHED',
            isFeaturedWinner: false
          },
          create: {
            variantId: variant.id,
            sellerId: secondSeller.id,
            warehouseId: secondWh?.id || null,
            sellerSku: `${secondSeller.slug.slice(0, 4).toUpperCase()}-${v.sku}`,
            pricePaise: item.secondPrice || v.price + 5000,
            mrpPaise: v.mrp,
            bulkMinQty: 5,
            bulkPricePaise: Math.round((item.secondPrice || v.price + 5000) * 0.93),
            stockQty: 18,
            reservedQty: 0,
            deliveryDays: 2,
            shippingFeePaise: 0,
            fulfillmentType: 'PICKUP',
            status: 'PUBLISHED',
            isFeaturedWinner: false,
            offerTerms: '10-day seller replacement warranty'
          }
        });
        seededOfferIds[`${item.slug}:${vIdx}:secondary`] = secondOffer.id;
      }

      // Price History (5 points over 60 days)
      const histCount = await prisma.priceHistory.count({ where: { variantId: variant.id } });
      if (histCount === 0) {
        const now = Date.now();
        await prisma.priceHistory.createMany({
          data: [
            { variantId: variant.id, lowestPricePaise: Math.round(v.mrp * 0.92), mrpPaise: v.mrp, recordedAt: new Date(now - 60 * 86400000) },
            { variantId: variant.id, lowestPricePaise: Math.round(v.mrp * 0.85), mrpPaise: v.mrp, recordedAt: new Date(now - 45 * 86400000) },
            { variantId: variant.id, lowestPricePaise: Math.round(v.price * 1.08), mrpPaise: v.mrp, recordedAt: new Date(now - 30 * 86400000) },
            { variantId: variant.id, lowestPricePaise: Math.round(v.price * 1.03), mrpPaise: v.mrp, recordedAt: new Date(now - 14 * 86400000) },
            { variantId: variant.id, lowestPricePaise: v.price, mrpPaise: v.mrp, recordedAt: new Date(now - 1 * 86400000) }
          ]
        });
      }
    }

    // Seed verified reviews on key showcase items (store real DB reviews for top 25 items)
    if (i < 25) {
      const revExists = await prisma.review.findUnique({
        where: { productId_userId: { productId: product.id, userId: buyer2User.id } }
      });
      if (!revExists) {
        await prisma.review.create({
          data: {
            productId: product.id,
            userId: buyer2User.id,
            rating: i % 3 === 0 ? 5 : 4,
            title: i % 3 === 0 ? 'Superb build quality & fast Bengaluru/Mumbai delivery' : 'Great value for money at this INR price point',
            body: `Delivered well packed to PIN 400001. Quality matches specs and invoice came with full GST breakdown.`,
            isVerifiedPurchase: true,
            helpfulCount: 12 + i
          }
        });
      }
      const qCount = await prisma.productQuestion.count({ where: { productId: product.id } });
      if (qCount === 0) {
        await prisma.productQuestion.create({
          data: {
            productId: product.id,
            userId: buyer2User.id,
            question: 'Does this include a GST tax invoice and valid Indian manufacturer warranty?',
            answer: `Yes, all orders sold by ${primarySeller.storeName} include a downloadable GST invoice and official Indian warranty coverage.`,
            answeredBy: primarySeller.storeName,
            upvotes: 7
          }
        });
      }
    }
  }

  // 6. Seed Homepage Campaigns (4 Hero Panels + Full Banners + 2x2 Cards)
  log('🎪 Seeding homepage campaigns & banners...');
  await prisma.homepageCampaign.deleteMany({});
  const heroPanels = [
    {
      slotType: 'HERO_PANEL',
      title: '5G Smartphones Fest',
      subtitle: 'No-Cost EMI & Exchange up to ₹15,000 off',
      badgeText: 'MOBILES CARNIVAL',
      primaryColor: '#0f172a',
      secondaryColor: '#1d4ed8',
      linkUrl: '/department/mobiles?maxPrice=4000000&sort=featured',
      filterQuery: { department: 'mobiles', maxPrice: 4000000 },
      displayOrder: 1
    },
    {
      slotType: 'HERO_PANEL',
      title: 'Mega Electronics Days',
      subtitle: 'Laptops, ANC Audio & 4K TVs up to 45% off',
      badgeText: 'LIGHTNING DEALS',
      primaryColor: '#3b0764',
      secondaryColor: '#7c3aed',
      linkUrl: '/department/electronics?minDiscount=25',
      filterQuery: { department: 'electronics', minDiscount: 25 },
      displayOrder: 2
    },
    {
      slotType: 'HERO_PANEL',
      title: 'Bazaar Deals Under ₹499',
      subtitle: 'Everyday essentials, beauty & home steals',
      badgeText: 'VALUE BAZAAR',
      primaryColor: '#7c2d12',
      secondaryColor: '#ea580c',
      linkUrl: '/search?maxPrice=49900&sort=discount',
      filterQuery: { maxPrice: 49900 },
      displayOrder: 3
    },
    {
      slotType: 'HERO_PANEL',
      title: 'Karigar Local Makers',
      subtitle: 'Handcrafted Jaipur textiles, brass & Channapatna',
      badgeText: 'ARTISAN INDIA',
      primaryColor: '#064e3b',
      secondaryColor: '#059669',
      linkUrl: '/local-makers',
      filterQuery: { collection: 'local-makers' },
      displayOrder: 4
    },
    {
      slotType: 'FULL_BANNER',
      title: 'Grand Indian Kitchen & Appliances Upgrade',
      subtitle: '5-Star Inverters, Mixer Grinders & Cast Iron Cookware · Use code SAVE10 for extra 10% off',
      badgeText: 'SAVE10 ACTIVE',
      primaryColor: '#131921',
      secondaryColor: '#0e7490',
      linkUrl: '/department/appliances',
      filterQuery: { department: 'appliances' },
      displayOrder: 5
    },
    {
      slotType: 'CARD_2X2',
      title: 'Deals under ₹499 · Everyday Picks',
      subtitle: 'Beauty, Grocery, Home & Stationery',
      badgeText: 'Under ₹499',
      primaryColor: '#b45309',
      secondaryColor: '#f59e0b',
      linkUrl: '/search?maxPrice=49900',
      filterQuery: { maxPrice: 49900 },
      displayOrder: 1
    },
    {
      slotType: 'CARD_2X2',
      title: 'Appliances for your Indian Home',
      subtitle: '4-Star & 5-Star BEE Rated',
      badgeText: 'No Cost EMI',
      primaryColor: '#0f766e',
      secondaryColor: '#14b8a6',
      linkUrl: '/department/appliances',
      filterQuery: { department: 'appliances' },
      displayOrder: 2
    },
    {
      slotType: 'CARD_2X2',
      title: 'Styles from CartNest Karigar',
      subtitle: 'Handloom Kurta, Sarees & Footwear',
      badgeText: 'Local Makers',
      primaryColor: '#9d174d',
      secondaryColor: '#ec4899',
      linkUrl: '/local-makers',
      filterQuery: { collection: 'local-makers' },
      displayOrder: 3
    },
    {
      slotType: 'CARD_2X2',
      title: 'Up to 50% off · Work & Gaming Setup',
      subtitle: 'Laptops, QHD Monitors & Chairs',
      badgeText: 'B2B GST Ready',
      primaryColor: '#1e1b4b',
      secondaryColor: '#4f46e5',
      linkUrl: '/department/computers',
      filterQuery: { department: 'computers' },
      displayOrder: 4
    }
  ];

  for (const camp of heroPanels) {
    const slug = camp.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const bannerFile = `${slug}.svg`;
    fs.writeFileSync(path.join(MEDIA_ROOT, 'banners', bannerFile), buildBannerSvg({ slug, ...camp }), 'utf8');
    const imgUrl = `/media/banners/${bannerFile}`;
    await prisma.homepageCampaign.create({
      data: {
        slotType: camp.slotType,
        title: camp.title,
        subtitle: camp.subtitle,
        badgeText: camp.badgeText,
        imageUrl: imgUrl,
        linkUrl: camp.linkUrl,
        filterQuery: camp.filterQuery,
        themeColor: camp.primaryColor,
        displayOrder: camp.displayOrder,
        isActive: true
      }
    });
    manifest.push({
      path: imgUrl,
      campaign: camp.title,
      source: 'CartNest Studio Generated Banner SVG',
      license: 'Original Asset'
    });
  }

  fs.writeFileSync(path.join(MEDIA_ROOT, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

  // 7. Seed Coupons (Active + Expired for Scenario C & F!)
  log('🎟️  Seeding coupons & gift cards...');
  await prisma.coupon.upsert({
    where: { code: 'SAVE10' },
    update: { isActive: true, discountType: 'PERCENT', discountValue: 1000, minOrderPaise: 50000, endsAt: new Date(Date.now() + 90 * 86400000) },
    create: {
      code: 'SAVE10',
      title: '10% Instant Discount Sitewide',
      description: 'Valid on orders ₹500 and above across all categories.',
      discountType: 'PERCENT',
      discountValue: 1000, // 10% = 1000 bps
      minOrderPaise: 50000,
      maxDiscountPaise: 500000,
      endsAt: new Date(Date.now() + 90 * 86400000),
      isActive: true
    }
  });
  await prisma.coupon.upsert({
    where: { code: 'WELCOME200' },
    update: { isActive: true },
    create: {
      code: 'WELCOME200',
      title: 'Flat ₹200 Off Orders Above ₹1,499',
      description: 'Welcome offer for Indian shoppers.',
      discountType: 'FLAT',
      discountValue: 20000,
      minOrderPaise: 149900,
      endsAt: new Date(Date.now() + 60 * 86400000),
      isActive: true
    }
  });
  await prisma.coupon.upsert({
    where: { code: 'EXPIRED50' },
    update: { isActive: true, endsAt: new Date('2025-01-01T00:00:00Z') },
    create: {
      code: 'EXPIRED50',
      title: 'Expired 50% Promo (Test Fixture)',
      description: 'Expired campaign used to verify coupon expiry validation.',
      discountType: 'PERCENT',
      discountValue: 5000,
      minOrderPaise: 10000,
      endsAt: new Date('2025-01-01T00:00:00Z'),
      isActive: true
    }
  });

  await prisma.giftCard.upsert({
    where: { code: 'CNGIFT1000' },
    update: { isActive: true },
    create: {
      code: 'CNGIFT1000',
      initialPaise: 100000,
      remainingPaise: 100000,
      isActive: true
    }
  });

  // 8. Seed a Sample Wishlist, Subscription, Historical Order, Return, and Seller Ledger/Payouts
  const defaultWishlist = await prisma.wishlist.findFirst({ where: { userId: buyerUser.id } });
  if (!defaultWishlist) {
    const wl = await prisma.wishlist.create({
      data: {
        userId: buyerUser.id,
        name: 'Festival & Tech Upgrade List',
        privacy: 'SHARED',
        shareSlug: 'aarav-festival-tech'
      }
    });
    if (seededProductIds['astraphone-nova-5g']) {
      await prisma.wishlistItem.create({
        data: { wishlistId: wl.id, productId: seededProductIds['astraphone-nova-5g'], note: 'Wait for festive offer' }
      });
    }
  }

  const subCount = await prisma.subscription.count({ where: { userId: buyerUser.id } });
  if (subCount === 0 && seededOfferIds['royalgrain-basmati-5kg:0:primary']) {
    await prisma.subscription.create({
      data: {
        userId: buyerUser.id,
        offerId: seededOfferIds['royalgrain-basmati-5kg:0:primary'],
        addressId: buyerAddress.id,
        quantity: 1,
        frequencyDays: 30,
        nextDeliveryDate: new Date(Date.now() + 7 * 86400000),
        status: 'ACTIVE'
      }
    });
  }

  // Seed one historical delivered order + ledger entries so Buyer Orders & Seller Analytics charts have rich real data!
  const histOrder = await prisma.order.findUnique({ where: { orderNumber: 'CN-2026-10001' } });
  if (!histOrder && seededOfferIds['astraphone-nova-5g:0:primary']) {
    const offer = await prisma.sellerOffer.findUnique({
      where: { id: seededOfferIds['astraphone-nova-5g:0:primary'] },
      include: { variant: { include: { product: true } } }
    });
    const { taxableValuePaise, gstAmountPaise } = decomposeInclusiveGst(offer.pricePaise, offer.variant.product.gstRateBps);
    const createdOrder = await prisma.order.create({
      data: {
        orderNumber: 'CN-2026-10001',
        buyerId: buyerUser.id,
        addressSnapshot: {
          fullName: buyerAddress.fullName,
          mobile: buyerAddress.mobile,
          pinCode: buyerAddress.pinCode,
          line1: buyerAddress.line1,
          line2: buyerAddress.line2,
          city: buyerAddress.city,
          state: buyerAddress.state
        },
        subtotalPaise: offer.pricePaise,
        totalPayablePaise: offer.pricePaise,
        paidAmountPaise: offer.pricePaise,
        paymentMethod: 'RAZORPAY_UPI',
        paymentStatus: 'PAID',
        deliverySpeed: 'EXPRESS',
        idempotencyKey: 'seed-order-10001'
      }
    });

    const sub = await prisma.subOrder.create({
      data: {
        subOrderNumber: 'CN-2026-10001-S1',
        orderId: createdOrder.id,
        sellerId: offer.sellerId,
        subtotalPaise: offer.pricePaise,
        netTotalPaise: offer.pricePaise,
        taxableValuePaise,
        gstAmountPaise,
        fulfillmentStatus: 'DELIVERED',
        invoiceNumber: 'INV-CN-2026-10001',
        trackingNumber: 'CNEXP89401234',
        carrierName: 'CartNest Express',
        deliveredAt: new Date(Date.now() - 3 * 86400000),
        createdAt: new Date(Date.now() - 5 * 86400000)
      }
    });

    await prisma.orderItem.create({
      data: {
        orderId: createdOrder.id,
        subOrderId: sub.id,
        sellerId: offer.sellerId,
        productId: offer.variant.productId,
        variantId: offer.variantId,
        offerId: offer.id,
        productTitle: offer.variant.product.title,
        variantTitle: offer.variant.title,
        skuCode: offer.variant.skuCode,
        imageUrl: offer.variant.imageUrl,
        quantity: 1,
        unitMrpPaise: offer.mrpPaise,
        unitPricePaise: offer.pricePaise,
        lineSubtotalPaise: offer.pricePaise,
        netPaidPaise: offer.pricePaise,
        gstRateBps: offer.variant.product.gstRateBps,
        taxableValuePaise,
        gstAmountPaise
      }
    });

    await prisma.shipmentEvent.createMany({
      data: [
        { subOrderId: sub.id, status: 'PLACED', location: 'Bengaluru', description: 'Order confirmed and routed to Dakshin Tech Retail', eventTime: new Date(Date.now() - 5 * 86400000) },
        { subOrderId: sub.id, status: 'SHIPPED', location: 'Bengaluru Hub', description: 'Dispatched via CartNest Express', eventTime: new Date(Date.now() - 4 * 86400000) },
        { subOrderId: sub.id, status: 'DELIVERED', location: 'Electronic City, Bengaluru', description: 'Delivered to Aarav Sharma', eventTime: new Date(Date.now() - 3 * 86400000) }
      ]
    });

    const commission = Math.round(offer.pricePaise * 0.08);
    await prisma.sellerLedgerEntry.createMany({
      data: [
        { sellerId: offer.sellerId, subOrderId: sub.id, entryType: 'SALE_GROSS', amountPaise: offer.pricePaise, description: 'Sale proceeds for CN-2026-10001-S1' },
        { sellerId: offer.sellerId, subOrderId: sub.id, entryType: 'COMMISSION_FEE', amountPaise: -commission, description: 'Marketplace commission (8%)' }
      ]
    });

    const payoutExists = await prisma.sellerPayout.findUnique({ where: { payoutNumber: 'PAY-CN-2026-0001' } });
    if (!payoutExists) {
      await prisma.sellerPayout.create({
        data: {
          sellerId: offer.sellerId,
          payoutNumber: 'PAY-CN-2026-0001',
          amountPaise: offer.pricePaise - commission,
          bankAccountMask: 'XXXXXX0101',
          status: 'PAID',
          paidAt: new Date(Date.now() - 1 * 86400000)
        }
      });
    }
  }

  // Seed sponsored campaign for Seller 1
  const campCount = await prisma.sponsoredCampaign.count({ where: { sellerId: sellerMap.seller1.id } });
  if (campCount === 0) {
    await prisma.sponsoredCampaign.create({
      data: {
        sellerId: sellerMap.seller1.id,
        name: 'AstraPhone & AeroBook Search Boost',
        budgetPaise: 1000000,
        spentPaise: 245000,
        bidCpcPaise: 800,
        targetDepartmentSlug: 'mobiles',
        offerIds: [seededOfferIds['astraphone-nova-5g:0:primary']].filter(Boolean),
        impressions: 18420,
        clicks: 612,
        conversions: 38,
        status: 'ACTIVE'
      }
    });
  }

  await prisma.platformSetting.upsert({
    where: { key: 'store_config' },
    update: {},
    create: { key: 'store_config', value: STORE_CONFIG }
  });

  await prisma.auditLog.create({
    data: {
      actorUserId: adminUser.id,
      actorRole: 'ADMIN',
      action: 'SEED_DATABASE',
      targetType: 'SYSTEM',
      targetId: 'demo_seed',
      reason: 'Seeded 124 products across 20 departments and 8 sellers'
    }
  });

  log('✅ CartNest seed completed successfully!');
  return { productsCount: catalog.length, sellersCount: SEED_SELLERS.length };
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('seed.js')) {
  seedDatabase()
    .then(() => prisma.$disconnect())
    .catch((err) => {
      console.error('❌ Seed error:', err);
      process.exit(1);
    });
}
