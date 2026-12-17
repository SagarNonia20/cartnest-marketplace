import { prisma } from '../config/db.js';
import { getPinServiceability, attachOfferPricing } from './catalogService.js';

export async function getOrCreateCart({ userId, guestToken }) {
  if (userId) {
    let cart = await prisma.cart.findUnique({ where: { userId } });
    if (!cart) {
      cart = await prisma.cart.create({ data: { userId } });
    }
    return cart;
  }

  if (guestToken) {
    let cart = await prisma.cart.findUnique({ where: { guestToken } });
    if (!cart) {
      cart = await prisma.cart.create({ data: { guestToken } });
    }
    return cart;
  }

  return null;
}

/**
 * Safely merges guest cart items into authenticated buyer cart on login,
 * preserving each item's exact sellerOfferId (variant + seller choice), gift wrap & notes.
 */
export async function mergeGuestCartOnLogin(userId, guestToken) {
  if (!guestToken) return;
  const guestCart = await prisma.cart.findUnique({
    where: { guestToken },
    include: { items: true }
  });
  if (!guestCart || guestCart.items.length === 0) {
    if (guestCart) await prisma.cart.delete({ where: { id: guestCart.id } }).catch(() => {});
    return;
  }

  const userCart = await getOrCreateCart({ userId });

  await prisma.$transaction(async (tx) => {
    for (const item of guestCart.items) {
      const existing = await tx.cartItem.findUnique({
        where: {
          cartId_offerId_savedForLater: {
            cartId: userCart.id,
            offerId: item.offerId,
            savedForLater: item.savedForLater
          }
        }
      });

      if (existing) {
        await tx.cartItem.update({
          where: { id: existing.id },
          data: {
            quantity: existing.quantity + item.quantity,
            isSelected: item.isSelected || existing.isSelected,
            isGift: item.isGift || existing.isGift,
            giftMessage: item.giftMessage || existing.giftMessage
          }
        });
      } else {
        await tx.cartItem.create({
          data: {
            cartId: userCart.id,
            offerId: item.offerId,
            quantity: item.quantity,
            isSelected: item.isSelected,
            isGift: item.isGift,
            giftMessage: item.giftMessage,
            savedForLater: item.savedForLater
          }
        });
      }
    }
    await tx.cart.delete({ where: { id: guestCart.id } });
  });
}

export async function getHydratedCart(cartId, pinCode = '560100') {
  if (!cartId) {
    return { activeItems: [], savedItems: [], selectedSubtotalPaise: 0, itemCount: 0, sellerCount: 0 };
  }

  const pinInfo = await getPinServiceability(pinCode);
  const items = await prisma.cartItem.findMany({
    where: { cartId },
    orderBy: { createdAt: 'asc' },
    include: {
      offer: {
        include: {
          seller: true,
          variant: {
            include: {
              product: {
                include: { brand: true, department: true }
              }
            }
          }
        }
      }
    }
  });

  const formatted = items.map((ci) => {
    const o = ci.offer;
    const availableStock = Math.max(0, o.stockQty - o.reservedQty);
    const effectiveUnitPrice = o.bulkPricePaise && ci.quantity >= o.bulkMinQty ? o.bulkPricePaise : o.pricePaise;
    return {
      id: ci.id,
      offerId: ci.offerId,
      quantity: ci.quantity,
      isSelected: ci.isSelected,
      isGift: ci.isGift,
      giftMessage: ci.giftMessage || '',
      savedForLater: ci.savedForLater,
      unitPricePaise: effectiveUnitPrice,
      unitMrpPaise: o.mrpPaise,
      lineSubtotalPaise: effectiveUnitPrice * ci.quantity,
      availableStock,
      isAvailable: o.status === 'PUBLISHED' && o.seller.status === 'APPROVED' && availableStock >= ci.quantity,
      deliveryDays: o.deliveryDays || pinInfo.standardDays || 3,
      seller: {
        id: o.seller.id,
        storeName: o.seller.storeName,
        slug: o.seller.slug,
        ratingAvg: o.seller.ratingAvg
      },
      variant: {
        id: o.variant.id,
        title: o.variant.title,
        skuCode: o.variant.skuCode,
        imageUrl: o.variant.imageUrl,
        attributes: o.variant.attributes
      },
      product: {
        id: o.variant.product.id,
        slug: o.variant.product.slug,
        title: o.variant.product.title,
        brandName: o.variant.product.brand.name,
        isMembershipEligible: o.variant.product.isMembershipEligible,
        codEligible: o.variant.product.codEligible,
        gstRateBps: o.variant.product.gstRateBps
      }
    };
  });

  const activeItems = formatted.filter((i) => !i.savedForLater);
  const savedItems = formatted.filter((i) => i.savedForLater);
  const selected = activeItems.filter((i) => i.isSelected);
  const selectedSubtotalPaise = selected.reduce((acc, i) => acc + i.lineSubtotalPaise, 0);
  const itemCount = activeItems.reduce((acc, i) => acc + i.quantity, 0);
  const sellerIds = new Set(selected.map((i) => i.seller.id));

  return {
    cartId,
    activeItems,
    savedItems,
    selectedSubtotalPaise,
    itemCount,
    selectedCount: selected.reduce((acc, i) => acc + i.quantity, 0),
    sellerCount: sellerIds.size,
    pinInfo
  };
}

export async function getProductBySlugHydrated(slug, pinCode = '560100') {
  const pinInfo = await getPinServiceability(pinCode);
  const product = await prisma.product.findUnique({
    where: { slug },
    include: {
      brand: true,
      department: true,
      variants: {
        orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }],
        include: {
          priceHistory: { orderBy: { recordedAt: 'asc' } },
          offers: {
            where: { status: 'PUBLISHED' },
            include: { seller: true, warehouse: true }
          }
        }
      },
      reviews: {
        where: { moderationStatus: 'VISIBLE' },
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: { id: true, fullName: true } }
        }
      },
      questions: {
        orderBy: { upvotes: 'desc' },
        include: {
          user: { select: { id: true, fullName: true } }
        }
      }
    }
  });

  if (!product) return null;

  const hydrated = attachOfferPricing(product, pinInfo);

  // Real review star distribution from stored reviews
  const starCounts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  for (const r of product.reviews) {
    if (starCounts[r.rating] !== undefined) starCounts[r.rating] += 1;
  }

  return {
    ...hydrated,
    pinInfo,
    reviewStats: {
      totalStored: product.reviews.length,
      displayedAvg: product.avgRating,
      displayedCount: product.reviewCount,
      distribution: starCounts
    }
  };
}
