import { prisma } from '../config/db.js';

/**
 * Processes an item-level return refund idempotently:
 * - Prevents double refund via Refund.idempotencyKey
 * - Prevents duplicate restocking via ReturnRequest.restocked
 * - Leaves other seller suborders untouched (Scenario C!)
 * - Reconciles the returned item's seller ledger accurately
 */
export async function executeReturnRefund({ returnRequestId, actorUserId, actorRole, note = '', restock = true }) {
  return prisma.$transaction(async (tx) => {
    const reqRows = await tx.$queryRaw`
      SELECT id, status, restocked, "refundAmountPaise", "orderId", "subOrderId", "orderItemId", "sellerId", "buyerId", quantity
      FROM "ReturnRequest"
      WHERE id = ${returnRequestId}
      FOR UPDATE
    `;
    const rr = reqRows?.[0];
    if (!rr) throw Object.assign(new Error('Return request not found'), { statusCode: 404 });

    const refundIdempKey = `refund_return_${rr.id}`;
    const existingRefund = await tx.refund.findUnique({ where: { idempotencyKey: refundIdempKey } });
    if (existingRefund || rr.status === 'REFUNDED') {
      return { alreadyRefunded: true, refund: existingRefund };
    }

    const orderItem = await tx.orderItem.findUnique({ where: { id: rr.orderItemId } });
    if (!orderItem) throw Object.assign(new Error('Order item not found'), { statusCode: 404 });

    const refundableLeft = orderItem.netPaidPaise - orderItem.refundedPaise;
    const refundPaise = Math.min(rr.refundAmountPaise, refundableLeft);
    if (refundPaise <= 0) {
      throw Object.assign(new Error('Item has already been fully refunded.'), { statusCode: 409 });
    }

    const refund = await tx.refund.create({
      data: {
        orderId: rr.orderId,
        subOrderId: rr.subOrderId,
        orderItemId: rr.orderItemId,
        idempotencyKey: refundIdempKey,
        amountPaise: refundPaise,
        reason: `Return ${rr.id}: ${note || 'Item returned & inspected'}`,
        method: 'ORIGINAL_SOURCE',
        status: 'PROCESSED',
        processedAt: new Date()
      }
    });

    await tx.orderItem.update({
      where: { id: orderItem.id },
      data: {
        returnedQty: { increment: rr.quantity },
        refundedPaise: { increment: refundPaise },
        status: orderItem.returnedQty + rr.quantity >= orderItem.quantity ? 'RETURNED' : 'ACTIVE'
      }
    });

    const updatedOrder = await tx.order.update({
      where: { id: rr.orderId },
      data: { refundedAmountPaise: { increment: refundPaise } }
    });

    const newPaymentStatus =
      updatedOrder.refundedAmountPaise >= updatedOrder.paidAmountPaise && updatedOrder.paidAmountPaise > 0
        ? 'REFUNDED'
        : 'PARTIALLY_REFUNDED';

    await tx.order.update({
      where: { id: rr.orderId },
      data: { paymentStatus: newPaymentStatus }
    });

    // Update ONLY this item's subOrder fulfillment status if all items in that subOrder are returned
    const siblingItems = await tx.orderItem.findMany({ where: { subOrderId: rr.subOrderId } });
    const allReturned = siblingItems.every((si) => si.status === 'RETURNED');
    if (allReturned) {
      await tx.subOrder.update({
        where: { id: rr.subOrderId },
        data: { fulfillmentStatus: 'RETURNED' }
      });
    }

    if (restock && !rr.restocked) {
      await tx.sellerOffer.update({
        where: { id: orderItem.offerId },
        data: { stockQty: { increment: rr.quantity } }
      });
      await tx.inventoryAdjustment.create({
        data: {
          offerId: orderItem.offerId,
          deltaQty: rr.quantity,
          reason: 'RETURN_RESTOCKED',
          actorUserId,
          referenceId: rr.id
        }
      });
    }

    // Reconcile seller ledger: debit refund amount + credit back proportional commission fee
    const seller = await tx.sellerProfile.findUnique({ where: { id: rr.sellerId } });
    const feeBps = seller?.commissionBps ?? 800;
    const feeReversalPaise = Math.round((refundPaise * feeBps) / 10000);

    await tx.sellerLedgerEntry.createMany({
      data: [
        {
          sellerId: rr.sellerId,
          subOrderId: rr.subOrderId,
          orderItemId: rr.orderItemId,
          returnRequestId: rr.id,
          entryType: 'REFUND_DEBIT',
          amountPaise: -refundPaise,
          description: `Refund processed for returned ${orderItem.skuCode}`
        },
        {
          sellerId: rr.sellerId,
          subOrderId: rr.subOrderId,
          orderItemId: rr.orderItemId,
          returnRequestId: rr.id,
          entryType: 'ADJUSTMENT',
          amountPaise: feeReversalPaise,
          description: `Commission reversal on refunded ${orderItem.skuCode}`
        }
      ]
    });

    await tx.returnRequest.update({
      where: { id: rr.id },
      data: {
        status: 'REFUNDED',
        restocked: restock ? true : rr.restocked,
        ...(actorRole === 'ADMIN' ? { adminDecisionNote: note } : { sellerNote: note })
      }
    });

    await tx.notification.create({
      data: {
        userId: rr.buyerId,
        type: 'REFUND_PROCESSED',
        title: `Refund of ₹${(refundPaise / 100).toFixed(0)} Processed`,
        message: `Refund for "${orderItem.productTitle}" has been initiated to your original payment method.`,
        linkUrl: `/orders/${rr.orderId}`
      }
    });

    await tx.auditLog.create({
      data: {
        actorUserId,
        actorRole,
        action: 'RETURN_REFUND_PROCESSED',
        targetType: 'ReturnRequest',
        targetId: rr.id,
        reason: note || 'Refund approved',
        afterState: { refundPaise, restocked: restock }
      }
    });

    return { alreadyRefunded: false, refund, refundPaise };
  });
}
