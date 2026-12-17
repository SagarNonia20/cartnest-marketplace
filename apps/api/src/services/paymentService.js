import crypto from 'node:crypto';
import { prisma } from '../config/db.js';
import { env } from '../config/env.js';
import { safeEqualString } from '../utils/crypto.js';

export function signRazorpayOrderPayment(gatewayOrderId, gatewayPaymentId, secret = env.razorpayKeySecret) {
  return crypto.createHmac('sha256', secret).update(`${gatewayOrderId}|${gatewayPaymentId}`).digest('hex');
}

export function verifyWebhookSignature(rawBody, signature, secret = env.razorpayWebhookSecret) {
  if (!signature) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return safeEqualString(expected, signature);
}

export async function createPaymentOrder({ orderId, userId }) {
  const order = await prisma.order.findFirst({
    where: { id: orderId, buyerId: userId }
  });
  if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 });
  if (order.paymentStatus === 'PAID') {
    throw Object.assign(new Error('Order is already paid'), { statusCode: 400 });
  }

  const existingTx = await prisma.paymentTransaction.findFirst({
    where: { orderId: order.id, status: { in: ['CREATED', 'PENDING'] } },
    orderBy: { createdAt: 'desc' }
  });
  if (existingTx) {
    return {
      gateway: existingTx.gateway,
      keyId: env.razorpayKeyId,
      gatewayOrderId: existingTx.gatewayOrderId,
      amountPaise: existingTx.amountPaise,
      currency: existingTx.currency,
      orderId: order.id,
      orderNumber: order.orderNumber
    };
  }

  const gatewayOrderId = `order_cn_${crypto.randomBytes(8).toString('hex')}`;
  const txRecord = await prisma.paymentTransaction.create({
    data: {
      orderId: order.id,
      gateway: env.paymentMode === 'razorpay' ? 'RAZORPAY_TEST' : 'LOCAL_SIM',
      gatewayOrderId,
      idempotencyKey: `gw_create_${order.id}_${Date.now()}`,
      amountPaise: order.totalPayablePaise,
      currency: 'INR',
      status: 'CREATED'
    }
  });

  return {
    gateway: txRecord.gateway,
    keyId: env.razorpayKeyId,
    gatewayOrderId: txRecord.gatewayOrderId,
    amountPaise: txRecord.amountPaise,
    currency: 'INR',
    orderId: order.id,
    orderNumber: order.orderNumber
  };
}

export async function finalizePaymentAttempt({
  orderId,
  gatewayOrderId,
  gatewayPaymentId,
  amountPaise,
  currency = 'INR',
  outcome = 'SUCCESS',
  idempotencyKey,
  rawPayload = {}
}) {
  if (currency !== 'INR') {
    throw Object.assign(new Error('Unsupported currency; expected INR'), { statusCode: 400 });
  }

  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({
      where: { id: orderId },
      include: {
        items: true,
        subOrders: true
      }
    });
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 });

    // Idempotency / duplicate webhook or double-click guard (Scenario D!)
    if (order.paymentStatus === 'PAID') {
      return { order, alreadyProcessed: true, status: 'PAID' };
    }
    if (gatewayPaymentId) {
      const dupPay = await tx.paymentTransaction.findUnique({ where: { gatewayPaymentId } });
      if (dupPay && dupPay.status === 'CAPTURED') {
        return { order, alreadyProcessed: true, status: 'PAID' };
      }
    }
    if (idempotencyKey) {
      const dupKey = await tx.paymentTransaction.findUnique({ where: { idempotencyKey } });
      if (dupKey && ['CAPTURED', 'FAILED'].includes(dupKey.status)) {
        return { order, alreadyProcessed: true, status: order.paymentStatus };
      }
    }

    if (amountPaise !== undefined && Number(amountPaise) !== order.totalPayablePaise) {
      throw Object.assign(new Error('Payment amount mismatch with server order total'), { statusCode: 400 });
    }

    if (outcome === 'SUCCESS') {
      const payId = gatewayPaymentId || `pay_cn_${crypto.randomBytes(8).toString('hex')}`;

      // Check if reservation expired before late webhook arrived
      const wasFailedOrExpired = order.paymentStatus === 'FAILED';
      let canFulfill = true;

      for (const item of order.items) {
        const locked = await tx.$queryRaw`
          SELECT id, "stockQty", "reservedQty" FROM "SellerOffer" WHERE id = ${item.offerId} FOR UPDATE
        `;
        const row = locked?.[0];
        if (!row) {
          canFulfill = false;
          break;
        }
        if (wasFailedOrExpired) {
          if (row.stockQty - row.reservedQty < item.quantity) {
            canFulfill = false;
            break;
          }
        } else if (row.stockQty < item.quantity) {
          canFulfill = false;
          break;
        }
      }

      if (!canFulfill) {
        // Late payment success when inventory already sold out -> reconcile safely via automatic refund
        const refundKey = `late_refund_${order.id}_${payId}`;
        await tx.paymentTransaction.create({
          data: {
            orderId: order.id,
            gateway: 'LOCAL_SIM',
            gatewayOrderId: gatewayOrderId || null,
            gatewayPaymentId: payId,
            idempotencyKey: idempotencyKey || `pay_${order.id}_${payId}`,
            amountPaise: order.totalPayablePaise,
            currency: 'INR',
            status: 'REFUNDED',
            rawPayload,
            verifiedAt: new Date()
          }
        });
        await tx.refund.create({
          data: {
            orderId: order.id,
            subOrderId: order.subOrders[0]?.id || order.id,
            idempotencyKey: refundKey,
            amountPaise: order.totalPayablePaise,
            reason: 'Late payment received after reservation expired and stock sold out; auto-refunded.',
            status: 'PROCESSED',
            processedAt: new Date()
          }
        });
        const refundedOrder = await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: 'REFUNDED', refundedAmountPaise: order.totalPayablePaise }
        });
        return { order: refundedOrder, latePaymentAutoRefunded: true };
      }

      // Convert reservation into committed stock deduction
      for (const item of order.items) {
        await tx.sellerOffer.update({
          where: { id: item.offerId },
          data: wasFailedOrExpired
            ? { stockQty: { decrement: item.quantity } }
            : {
                stockQty: { decrement: item.quantity },
                reservedQty: { decrement: item.quantity }
              }
        });
        await tx.inventoryAdjustment.create({
          data: {
            offerId: item.offerId,
            deltaQty: -item.quantity,
            reason: 'PAYMENT_CAPTURED',
            referenceId: order.orderNumber
          }
        });
      }

      if (gatewayOrderId) {
        await tx.paymentTransaction.updateMany({
          where: { gatewayOrderId },
          data: { status: 'CAPTURED', gatewayPaymentId: payId, rawPayload, verifiedAt: new Date() }
        });
      } else {
        await tx.paymentTransaction.create({
          data: {
            orderId: order.id,
            gateway: 'LOCAL_SIM',
            gatewayPaymentId: payId,
            idempotencyKey: idempotencyKey || `pay_${order.id}_${payId}`,
            amountPaise: order.totalPayablePaise,
            currency: 'INR',
            status: 'CAPTURED',
            rawPayload,
            verifiedAt: new Date()
          }
        });
      }

      const paidOrder = await tx.order.update({
        where: { id: order.id },
        data: {
          paymentStatus: 'PAID',
          paidAmountPaise: order.totalOrderValuePaise ?? order.subtotalPaise - order.couponDiscountPaise + order.shippingFeePaise,
          reservationExpiresAt: null
        }
      });

      // Confirm SubOrders & Post Seller Ledger Entries
      for (const sub of order.subOrders) {
        await tx.subOrder.update({
          where: { id: sub.id },
          data: { fulfillmentStatus: 'CONFIRMED' }
        });
        await tx.shipmentEvent.create({
          data: {
            subOrderId: sub.id,
            status: 'CONFIRMED',
            location: 'CartNest Payment Gateway',
            description: `Payment verified (${payId}). Seller notified for dispatch.`
          }
        });

        const seller = await tx.sellerProfile.findUnique({ where: { id: sub.sellerId } });
        const feeBps = seller?.commissionBps ?? 800;
        const subItems = order.items.filter((i) => i.subOrderId === sub.id);
        for (const item of subItems) {
          const feePaise = Math.round((item.netPaidPaise * feeBps) / 10000);
          await tx.sellerLedgerEntry.createMany({
            data: [
              {
                sellerId: sub.sellerId,
                subOrderId: sub.id,
                orderItemId: item.id,
                entryType: 'SALE_GROSS',
                amountPaise: item.lineSubtotalPaise,
                description: `Sale ${sub.subOrderNumber} · ${item.skuCode}`
              },
              ...(item.discountAllocatedPaise > 0
                ? [
                    {
                      sellerId: sub.sellerId,
                      subOrderId: sub.id,
                      orderItemId: item.id,
                      entryType: 'DISCOUNT_SHARE',
                      amountPaise: -item.discountAllocatedPaise,
                      description: `Allocated discount share (${order.couponCode || 'PROMO'})`
                    }
                  ]
                : []),
              {
                sellerId: sub.sellerId,
                subOrderId: sub.id,
                orderItemId: item.id,
                entryType: 'COMMISSION_FEE',
                amountPaise: -feePaise,
                description: `Marketplace commission (${(feeBps / 100).toFixed(1)}%)`
              }
            ]
          });
        }
      }

      // Clear cart if not Buy Now
      if (!order.isBuyNow) {
        const cart = await tx.cart.findUnique({ where: { userId: order.buyerId } });
        if (cart) {
          await tx.cartItem.deleteMany({
            where: { cartId: cart.id, savedForLater: false, isSelected: true }
          });
        }
      }

      await tx.notification.create({
        data: {
          userId: order.buyerId,
          type: 'ORDER_CONFIRMED',
          title: `Order ${order.orderNumber} Confirmed`,
          message: `Payment of ₹${(order.totalPayablePaise / 100).toFixed(0)} received. Tracking updates will appear shortly.`,
          linkUrl: `/orders/${order.id}`
        }
      });

      return { order: paidOrder, alreadyProcessed: false, status: 'PAID' };
    }

    if (outcome === 'PENDING') {
      await tx.paymentTransaction.create({
        data: {
          orderId: order.id,
          gateway: 'LOCAL_SIM',
          gatewayOrderId: gatewayOrderId || null,
          idempotencyKey: idempotencyKey || `pending_${order.id}_${Date.now()}`,
          amountPaise: order.totalPayablePaise,
          currency: 'INR',
          status: 'PENDING',
          rawPayload
        }
      });
      return { order, alreadyProcessed: false, status: 'PENDING' };
    }

    // FAIL or CANCEL -> Release reserved inventory immediately!
    if (order.paymentStatus === 'PENDING') {
      for (const item of order.items) {
        await tx.$queryRaw`
          UPDATE "SellerOffer"
          SET "reservedQty" = GREATEST(0, "reservedQty" - ${item.quantity})
          WHERE id = ${item.offerId}
        `;
      }
    }

    await tx.paymentTransaction.create({
      data: {
        orderId: order.id,
        gateway: 'LOCAL_SIM',
        gatewayOrderId: gatewayOrderId || null,
        idempotencyKey: idempotencyKey || `fail_${order.id}_${Date.now()}`,
        amountPaise: order.totalPayablePaise,
        currency: 'INR',
        status: 'FAILED',
        rawPayload
      }
    });

    const failedOrder = await tx.order.update({
      where: { id: order.id },
      data: { paymentStatus: 'FAILED', reservationExpiresAt: null }
    });

    for (const sub of order.subOrders) {
      await tx.shipmentEvent.create({
        data: {
          subOrderId: sub.id,
          status: 'PAYMENT_FAILED',
          location: 'CartNest Payment Gateway',
          description: `Payment ${outcome.toLowerCase()}. Reserved stock released. Buyer can retry payment.`
        }
      });
    }

    return { order: failedOrder, alreadyProcessed: false, status: 'FAILED' };
  });
}

export async function retryOrderPayment({ orderId, userId }) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.order.findFirst({
      where: { id: orderId, buyerId: userId },
      include: { items: true }
    });
    if (!order) throw Object.assign(new Error('Order not found'), { statusCode: 404 });
    if (!['FAILED', 'PENDING'].includes(order.paymentStatus)) {
      throw Object.assign(new Error('Order payment cannot be retried in current state'), { statusCode: 400 });
    }

    if (order.paymentStatus === 'FAILED') {
      // Re-reserve stock safely
      for (const item of order.items) {
        const locked = await tx.$queryRaw`
          SELECT id, "stockQty", "reservedQty" FROM "SellerOffer" WHERE id = ${item.offerId} FOR UPDATE
        `;
        const row = locked?.[0];
        if (!row || row.stockQty - row.reservedQty < item.quantity) {
          const err = new Error(`Item "${item.productTitle}" is out of stock for payment retry.`);
          err.statusCode = 409;
          throw err;
        }
        await tx.sellerOffer.update({
          where: { id: item.offerId },
          data: { reservedQty: { increment: item.quantity } }
        });
      }
    }

    return tx.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: 'PENDING',
        reservationExpiresAt: new Date(Date.now() + 15 * 60 * 1000)
      }
    });
  });
}
