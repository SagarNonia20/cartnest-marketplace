import crypto from 'node:crypto';
import { prisma } from '../config/db.js';
import {
  STORE_CONFIG,
  allocateDiscountPaise,
  decomposeInclusiveGst
} from '@cartnest/shared';
import { getPinServiceability } from './catalogService.js';

export async function previewCheckout({
  userId,
  addressId,
  pinCodeOverride,
  deliverySpeed = 'STANDARD',
  deliverySlotLabel = '',
  couponCode = '',
  useStoreCredit = false,
  giftCardCode = '',
  buyNowOfferId = null,
  buyNowQuantity = 1
}) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw Object.assign(new Error('Buyer not found'), { statusCode: 404 });

  let address = null;
  if (addressId) {
    address = await prisma.address.findFirst({ where: { id: addressId, userId } });
    if (!address) throw Object.assign(new Error('Address not found'), { statusCode: 404 });
  } else {
    address = await prisma.address.findFirst({ where: { userId }, orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] });
  }

  const effectivePin = pinCodeOverride || address?.pinCode || user.deliveryPinCode || '560100';
  const pinInfo = await getPinServiceability(effectivePin);

  let rawLines = [];
  if (buyNowOfferId) {
    const offer = await prisma.sellerOffer.findUnique({
      where: { id: buyNowOfferId },
      include: {
        seller: true,
        variant: { include: { product: true } }
      }
    });
    if (!offer || offer.status !== 'PUBLISHED' || offer.seller.status !== 'APPROVED') {
      throw Object.assign(new Error('Selected offer is no longer available.'), { statusCode: 400 });
    }
    const qty = Math.max(1, Number(buyNowQuantity) || 1);
    rawLines = [{ offer, quantity: qty, isGift: false, giftMessage: '' }];
  } else {
    const cart = await prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          where: { savedForLater: false, isSelected: true },
          include: {
            offer: {
              include: {
                seller: true,
                variant: { include: { product: true } }
              }
            }
          }
        }
      }
    });
    if (!cart || cart.items.length === 0) {
      throw Object.assign(new Error('No selected items in cart to checkout.'), { statusCode: 400 });
    }
    rawLines = cart.items.map((ci) => ({
      offer: ci.offer,
      quantity: ci.quantity,
      isGift: ci.isGift,
      giftMessage: ci.giftMessage || ''
    }));
  }

  // Validate stock & seller status
  const stockIssues = [];
  const items = rawLines.map(({ offer, quantity, isGift, giftMessage }) => {
    const available = Math.max(0, offer.stockQty - offer.reservedQty);
    if (offer.status !== 'PUBLISHED' || offer.seller.status !== 'APPROVED' || available < quantity) {
      stockIssues.push({
        offerId: offer.id,
        title: offer.variant.product.title,
        requested: quantity,
        available
      });
    }
    const unitPricePaise = offer.bulkPricePaise && quantity >= offer.bulkMinQty ? offer.bulkPricePaise : offer.pricePaise;
    return {
      offerId: offer.id,
      sellerId: offer.sellerId,
      sellerName: offer.seller.storeName,
      sellerSlug: offer.seller.slug,
      productId: offer.variant.productId,
      variantId: offer.variantId,
      productTitle: offer.variant.product.title,
      variantTitle: offer.variant.title,
      skuCode: offer.variant.skuCode,
      imageUrl: offer.variant.imageUrl,
      quantity,
      unitMrpPaise: offer.mrpPaise,
      unitPricePaise,
      lineSubtotalPaise: unitPricePaise * quantity,
      gstRateBps: offer.variant.product.gstRateBps,
      codEligible: offer.variant.product.codEligible,
      isMembershipEligible: offer.variant.product.isMembershipEligible,
      deliveryDays: offer.deliveryDays || pinInfo.standardDays || 3,
      isGift,
      giftMessage
    };
  });

  const subtotalPaise = items.reduce((acc, i) => acc + i.lineSubtotalPaise, 0);

  // Coupon validation
  let couponError = null;
  let coupon = null;
  let couponDiscountPaise = 0;

  if (couponCode && couponCode.trim()) {
    const codeUpper = couponCode.trim().toUpperCase();
    coupon = await prisma.coupon.findUnique({ where: { code: codeUpper } });
    const now = new Date();
    if (!coupon || !coupon.isActive) {
      couponError = `Coupon "${codeUpper}" is invalid or inactive.`;
    } else if (coupon.endsAt && coupon.endsAt < now) {
      couponError = `Coupon "${codeUpper}" has expired.`;
    } else if (coupon.startsAt && coupon.startsAt > now) {
      couponError = `Coupon "${codeUpper}" is not active yet.`;
    } else if (coupon.usedCount >= coupon.maxUses) {
      couponError = `Coupon "${codeUpper}" usage limit reached.`;
    } else if (subtotalPaise < coupon.minOrderPaise) {
      couponError = `Minimum order of ₹${(coupon.minOrderPaise / 100).toFixed(0)} required for "${codeUpper}".`;
    } else {
      const eligibleLines = coupon.sellerId
        ? items.filter((i) => i.sellerId === coupon.sellerId)
        : items;
      const eligibleSubtotal = eligibleLines.reduce((acc, i) => acc + i.lineSubtotalPaise, 0);
      if (eligibleSubtotal === 0) {
        couponError = `Coupon "${codeUpper}" does not apply to the sellers in your order.`;
      } else {
        if (coupon.discountType === 'PERCENT') {
          couponDiscountPaise = Math.round((eligibleSubtotal * coupon.discountValue) / 10000);
        } else {
          couponDiscountPaise = coupon.discountValue;
        }
        if (coupon.maxDiscountPaise) {
          couponDiscountPaise = Math.min(couponDiscountPaise, coupon.maxDiscountPaise);
        }
        couponDiscountPaise = Math.min(couponDiscountPaise, eligibleSubtotal);
      }
    }
  }

  // Deterministic discount allocation across lines
  const discountAlloc = allocateDiscountPaise(
    items.map((i) => ({ id: i.offerId, subtotalPaise: i.lineSubtotalPaise })),
    couponDiscountPaise
  );

  const enrichedItems = items.map((i) => {
    const discountAllocatedPaise = discountAlloc[i.offerId] || 0;
    const netPaidPaise = i.lineSubtotalPaise - discountAllocatedPaise;
    const { taxableValuePaise, gstAmountPaise } = decomposeInclusiveGst(netPaidPaise, i.gstRateBps);
    return {
      ...i,
      discountAllocatedPaise,
      netPaidPaise,
      taxableValuePaise,
      gstAmountPaise
    };
  });

  // Membership & Shipping Calculation
  const hasActiveMembership =
    user.membershipTier !== 'NONE' && (!user.membershipExpiresAt || user.membershipExpiresAt > new Date());
  const allPlusEligible = enrichedItems.every((i) => i.isMembershipEligible);

  let shippingFeePaise = 0;
  if (deliverySpeed === 'EXPRESS') {
    shippingFeePaise = hasActiveMembership && allPlusEligible ? 0 : STORE_CONFIG.expressShippingFeePaise;
  } else {
    shippingFeePaise =
      (hasActiveMembership && allPlusEligible) || subtotalPaise >= STORE_CONFIG.freeShippingThresholdPaise
        ? 0
        : STORE_CONFIG.standardShippingFeePaise;
  }

  // Gift card preview
  let giftCardUsedPaise = 0;
  let giftCardError = null;
  let giftCard = null;
  if (giftCardCode && giftCardCode.trim()) {
    const gcCode = giftCardCode.trim().toUpperCase();
    giftCard = await prisma.giftCard.findUnique({ where: { code: gcCode } });
    if (!giftCard || !giftCard.isActive || giftCard.remainingPaise <= 0 || (giftCard.expiresAt && giftCard.expiresAt < new Date())) {
      giftCardError = `Gift card "${gcCode}" is invalid or exhausted.`;
    } else {
      const dueBeforeCredits = subtotalPaise - couponDiscountPaise + shippingFeePaise;
      giftCardUsedPaise = Math.min(giftCard.remainingPaise, dueBeforeCredits);
    }
  }

  // Store credit preview
  let storeCreditUsedPaise = 0;
  if (useStoreCredit && user.storeCreditPaise > 0) {
    const dueAfterGift = subtotalPaise - couponDiscountPaise + shippingFeePaise - giftCardUsedPaise;
    storeCreditUsedPaise = Math.min(user.storeCreditPaise, Math.max(0, dueAfterGift));
  }

  const totalAfterDiscountAndShipping = subtotalPaise - couponDiscountPaise + shippingFeePaise;
  const totalPayablePaise = Math.max(0, totalAfterDiscountAndShipping - giftCardUsedPaise - storeCreditUsedPaise);

  // Group into Seller Shipments for preview
  const sellerMap = new Map();
  for (const item of enrichedItems) {
    if (!sellerMap.has(item.sellerId)) {
      sellerMap.set(item.sellerId, {
        sellerId: item.sellerId,
        sellerName: item.sellerName,
        sellerSlug: item.sellerSlug,
        items: [],
        subtotalPaise: 0,
        discountAllocatedPaise: 0,
        netTotalPaise: 0,
        taxableValuePaise: 0,
        gstAmountPaise: 0,
        etaDays: item.deliveryDays
      });
    }
    const group = sellerMap.get(item.sellerId);
    group.items.push(item);
    group.subtotalPaise += item.lineSubtotalPaise;
    group.discountAllocatedPaise += item.discountAllocatedPaise;
    group.netTotalPaise += item.netPaidPaise;
    group.taxableValuePaise += item.taxableValuePaise;
    group.gstAmountPaise += item.gstAmountPaise;
    group.etaDays = Math.max(group.etaDays, item.deliveryDays);
  }

  const shipments = Array.from(sellerMap.values());
  const codAllowed =
    pinInfo.isServiceable &&
    pinInfo.codAvailable &&
    enrichedItems.every((i) => i.codEligible) &&
    totalPayablePaise >= STORE_CONFIG.codMinOrderPaise &&
    totalPayablePaise <= STORE_CONFIG.codMaxOrderPaise;

  const totalTaxIncludedPaise = enrichedItems.reduce((acc, i) => acc + i.gstAmountPaise, 0);

  return {
    address,
    pinInfo,
    hasActiveMembership,
    deliverySpeed,
    deliverySlotLabel: deliverySlotLabel || (deliverySpeed === 'EXPRESS' ? 'Guaranteed 1-Day Express' : 'Standard Delivery'),
    items: enrichedItems,
    shipments,
    stockIssues,
    coupon: couponError ? null : coupon ? { id: coupon.id, code: coupon.code, title: coupon.title } : null,
    couponError,
    giftCardError,
    giftCardApplied: giftCard && !giftCardError ? { id: giftCard.id, code: giftCard.code, appliedPaise: giftCardUsedPaise } : null,
    subtotalPaise,
    couponDiscountPaise,
    shippingFeePaise,
    totalTaxIncludedPaise,
    giftCardUsedPaise,
    storeCreditUsedPaise,
    availableStoreCreditPaise: user.storeCreditPaise,
    totalOrderValuePaise: totalAfterDiscountAndShipping,
    totalPayablePaise,
    codAllowed,
    canProceed: pinInfo.isServiceable && stockIssues.length === 0 && !couponError && !giftCardError
  };
}

export async function confirmCheckout({
  userId,
  idempotencyKey,
  expectedTotalPaise,
  addressId,
  pinCodeOverride,
  deliverySpeed = 'STANDARD',
  deliverySlotLabel = '',
  paymentMethod = 'RAZORPAY_UPI',
  couponCode = '',
  useStoreCredit = false,
  giftCardCode = '',
  businessGstin = '',
  buyNowOfferId = null,
  buyNowQuantity = 1
}) {
  if (!idempotencyKey) {
    throw Object.assign(new Error('Idempotency key is required for checkout.'), { statusCode: 400 });
  }

  // Return existing order if idempotencyKey already processed
  const existingOrder = await prisma.order.findUnique({
    where: { idempotencyKey },
    include: { subOrders: { include: { items: true, seller: true, shipmentEvents: true } }, payments: true }
  });
  if (existingOrder) {
    return { order: existingOrder, idempotentReplay: true };
  }

  const preview = await previewCheckout({
    userId,
    addressId,
    pinCodeOverride,
    deliverySpeed,
    deliverySlotLabel,
    couponCode,
    useStoreCredit,
    giftCardCode,
    buyNowOfferId,
    buyNowQuantity
  });

  if (!preview.pinInfo.isServiceable) {
    throw Object.assign(new Error(preview.pinInfo.message || 'PIN code is not serviceable.'), { statusCode: 400 });
  }
  if (preview.couponError) {
    throw Object.assign(new Error(preview.couponError), { statusCode: 400 });
  }
  if (preview.giftCardError) {
    throw Object.assign(new Error(preview.giftCardError), { statusCode: 400 });
  }
  if (preview.stockIssues.length > 0) {
    throw Object.assign(new Error('One or more items do not have sufficient stock.'), { statusCode: 409, details: preview.stockIssues });
  }
  if (!preview.address) {
    throw Object.assign(new Error('Delivery address is required.'), { statusCode: 400 });
  }
  if (paymentMethod === 'COD' && !preview.codAllowed) {
    throw Object.assign(new Error('Cash on Delivery is not eligible for this address or order total.'), { statusCode: 400 });
  }

  if (expectedTotalPaise !== undefined && Number(expectedTotalPaise) !== preview.totalPayablePaise) {
    return {
      totalChanged: true,
      expectedTotalPaise: Number(expectedTotalPaise),
      preview
    };
  }

  const order = await prisma.$transaction(async (tx) => {
    // Re-check idempotency inside transaction
    const txExisting = await tx.order.findUnique({ where: { idempotencyKey } });
    if (txExisting) return txExisting;

    // Transactional row-level lock on every SellerOffer to prevent overselling last unit (Scenario D!)
    for (const item of preview.items) {
      const lockedRows = await tx.$queryRaw`
        SELECT id, "stockQty", "reservedQty", status
        FROM "SellerOffer"
        WHERE id = ${item.offerId}
        FOR UPDATE
      `;
      const row = lockedRows?.[0];
      if (!row || row.status !== 'PUBLISHED' || (row.stockQty - row.reservedQty) < item.quantity) {
        const err = new Error(`Last unit or sufficient stock no longer available for "${item.productTitle}".`);
        err.statusCode = 409;
        throw err;
      }

      if (paymentMethod === 'COD' || preview.totalPayablePaise === 0) {
        await tx.sellerOffer.update({
          where: { id: item.offerId },
          data: { stockQty: { decrement: item.quantity } }
        });
        await tx.inventoryAdjustment.create({
          data: {
            offerId: item.offerId,
            deltaQty: -item.quantity,
            reason: `ORDER_CONFIRMED_${paymentMethod}`,
            actorUserId: userId,
            referenceId: idempotencyKey
          }
        });
      } else {
        await tx.sellerOffer.update({
          where: { id: item.offerId },
          data: { reservedQty: { increment: item.quantity } }
        });
      }
    }

    // Deduct store credit & gift card safely
    if (preview.storeCreditUsedPaise > 0) {
      const updatedUser = await tx.user.update({
        where: { id: userId },
        data: { storeCreditPaise: { decrement: preview.storeCreditUsedPaise } }
      });
      await tx.storeCreditTransaction.create({
        data: {
          userId,
          deltaPaise: -preview.storeCreditUsedPaise,
          balanceAfterPaise: updatedUser.storeCreditPaise,
          reason: 'Applied at checkout',
          referenceType: 'ORDER',
          referenceId: idempotencyKey
        }
      });
    }

    if (preview.giftCardApplied && preview.giftCardUsedPaise > 0) {
      await tx.giftCard.update({
        where: { id: preview.giftCardApplied.id },
        data: { remainingPaise: { decrement: preview.giftCardUsedPaise } }
      });
    }

    if (preview.coupon) {
      await tx.coupon.update({
        where: { id: preview.coupon.id },
        data: { usedCount: { increment: 1 } }
      });
    }

    const orderNum = `CN-${new Date().getFullYear()}-${crypto.randomInt(100000, 999999)}`;
    const isInstantPaid = preview.totalPayablePaise === 0;
    const isCod = paymentMethod === 'COD' && !isInstantPaid;

    const paymentStatus = isInstantPaid ? 'PAID' : isCod ? 'COD_PENDING' : 'PENDING';
    const reservationExpiresAt =
      paymentStatus === 'PENDING' ? new Date(Date.now() + 15 * 60 * 1000) : null;

    const createdOrder = await tx.order.create({
      data: {
        orderNumber: orderNum,
        buyerId: userId,
        addressSnapshot: {
          fullName: preview.address.fullName,
          mobile: preview.address.mobile,
          pinCode: preview.address.pinCode,
          line1: preview.address.line1,
          line2: preview.address.line2,
          landmark: preview.address.landmark,
          city: preview.address.city,
          state: preview.address.state,
          deliveryInstructions: preview.address.deliveryInstructions
        },
        businessGstin: businessGstin || null,
        couponId: preview.coupon?.id || null,
        couponCode: preview.coupon?.code || null,
        couponDiscountPaise: preview.couponDiscountPaise,
        storeCreditUsedPaise: preview.storeCreditUsedPaise,
        giftCardUsedPaise: preview.giftCardUsedPaise,
        shippingFeePaise: preview.shippingFeePaise,
        subtotalPaise: preview.subtotalPaise,
        totalPayablePaise: preview.totalPayablePaise,
        paidAmountPaise: isInstantPaid ? preview.totalOrderValuePaise : 0,
        paymentMethod: isInstantPaid ? 'STORE_CREDIT' : paymentMethod,
        paymentStatus,
        deliverySpeed,
        deliverySlotLabel: preview.deliverySlotLabel,
        isBuyNow: Boolean(buyNowOfferId),
        idempotencyKey,
        reservationExpiresAt
      }
    });

    // Allocate shipping across seller shipments deterministically
    const shipAlloc = allocateDiscountPaise(
      preview.shipments.map((s) => ({ id: s.sellerId, subtotalPaise: s.netTotalPaise })),
      preview.shippingFeePaise
    );

    for (let sIdx = 0; sIdx < preview.shipments.length; sIdx += 1) {
      const sh = preview.shipments[sIdx];
      const shipShare = shipAlloc[sh.sellerId] || 0;
      const subOrder = await tx.subOrder.create({
        data: {
          subOrderNumber: `${orderNum}-S${sIdx + 1}`,
          orderId: createdOrder.id,
          sellerId: sh.sellerId,
          subtotalPaise: sh.subtotalPaise,
          discountAllocatedPaise: sh.discountAllocatedPaise,
          shippingAllocatedPaise: shipShare,
          netTotalPaise: sh.netTotalPaise + shipShare,
          taxableValuePaise: sh.taxableValuePaise,
          gstAmountPaise: sh.gstAmountPaise,
          fulfillmentStatus: isCod || isInstantPaid ? 'CONFIRMED' : 'PLACED',
          invoiceNumber: `INV-${orderNum}-S${sIdx + 1}`,
          estimatedDeliveryAt: new Date(Date.now() + sh.etaDays * 86400000)
        }
      });

      for (const line of sh.items) {
        await tx.orderItem.create({
          data: {
            orderId: createdOrder.id,
            subOrderId: subOrder.id,
            sellerId: line.sellerId,
            productId: line.productId,
            variantId: line.variantId,
            offerId: line.offerId,
            productTitle: line.productTitle,
            variantTitle: line.variantTitle,
            skuCode: line.skuCode,
            imageUrl: line.imageUrl,
            quantity: line.quantity,
            unitMrpPaise: line.unitMrpPaise,
            unitPricePaise: line.unitPricePaise,
            lineSubtotalPaise: line.lineSubtotalPaise,
            discountAllocatedPaise: line.discountAllocatedPaise,
            netPaidPaise: line.netPaidPaise,
            gstRateBps: line.gstRateBps,
            taxableValuePaise: line.taxableValuePaise,
            gstAmountPaise: line.gstAmountPaise
          }
        });

        // If already confirmed (COD / Store Credit), record seller ledger immediately
        if (isCod || isInstantPaid) {
          const sellerProfile = await tx.sellerProfile.findUnique({ where: { id: sh.sellerId } });
          const feeBps = sellerProfile?.commissionBps ?? 800;
          const feePaise = Math.round((line.netPaidPaise * feeBps) / 10000);
          await tx.sellerLedgerEntry.createMany({
            data: [
              {
                sellerId: sh.sellerId,
                subOrderId: subOrder.id,
                entryType: 'SALE_GROSS',
                amountPaise: line.lineSubtotalPaise,
                description: `Sale ${subOrder.subOrderNumber} · ${line.skuCode}`
              },
              ...(line.discountAllocatedPaise > 0
                ? [
                    {
                      sellerId: sh.sellerId,
                      subOrderId: subOrder.id,
                      entryType: 'DISCOUNT_SHARE',
                      amountPaise: -line.discountAllocatedPaise,
                      description: `Allocated promo discount (${preview.coupon?.code || 'PROMO'})`
                    }
                  ]
                : []),
              {
                sellerId: sh.sellerId,
                subOrderId: subOrder.id,
                entryType: 'COMMISSION_FEE',
                amountPaise: -feePaise,
                description: `Marketplace commission (${(feeBps / 100).toFixed(1)}%)`
              }
            ]
          });
        }
      }

      await tx.shipmentEvent.create({
        data: {
          subOrderId: subOrder.id,
          status: isCod || isInstantPaid ? 'CONFIRMED' : 'PLACED',
          location: 'CartNest Order Router',
          description: isCod
            ? 'Order confirmed (Cash on Delivery pending collection)'
            : isInstantPaid
            ? 'Order confirmed via Store Credit / Gift Card'
            : 'Order placed; awaiting payment confirmation'
        }
      });
    }

    // Clear selected cart items ONLY if not a Buy Now checkout AND order is already settled (COD / Store Credit).
    // For online payment, cart is cleared upon payment capture so abandoned payment doesn't wipe buyer's cart!
    if (!buyNowOfferId && (isCod || isInstantPaid)) {
      const cart = await tx.cart.findUnique({ where: { userId } });
      if (cart) {
        await tx.cartItem.deleteMany({
          where: { cartId: cart.id, savedForLater: false, isSelected: true }
        });
      }
    }

    return createdOrder;
  });

  const fullOrder = await prisma.order.findUnique({
    where: { id: order.id },
    include: {
      subOrders: {
        include: { items: true, seller: true, shipmentEvents: { orderBy: { eventTime: 'asc' } } }
      },
      payments: true
    }
  });

  return { order: fullOrder, idempotentReplay: false };
}
