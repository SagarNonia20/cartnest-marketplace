import { prisma } from '../config/db.js';
import { env } from '../config/env.js';

/**
 * Releases expired pending payment inventory holds transactionally.
 */
export async function expirePendingReservations() {
  const expiredOrders = await prisma.order.findMany({
    where: {
      paymentStatus: 'PENDING',
      reservationExpiresAt: { lt: new Date() }
    },
    include: { items: true, subOrders: true }
  });

  let releasedCount = 0;
  for (const order of expiredOrders) {
    await prisma.$transaction(async (tx) => {
      const fresh = await tx.order.findUnique({ where: { id: order.id } });
      if (!fresh || fresh.paymentStatus !== 'PENDING') return;

      for (const item of order.items) {
        await tx.$queryRaw`
          UPDATE "SellerOffer"
          SET "reservedQty" = GREATEST(0, "reservedQty" - ${item.quantity})
          WHERE id = ${item.offerId}
        `;
      }

      await tx.order.update({
        where: { id: order.id },
        data: { paymentStatus: 'FAILED', reservationExpiresAt: null }
      });

      for (const sub of order.subOrders) {
        await tx.shipmentEvent.create({
          data: {
            subOrderId: sub.id,
            status: 'HOLD_EXPIRED',
            location: 'CartNest Scheduler',
            description: 'Payment hold expired after 15 minutes; reserved stock released.'
          }
        });
      }
      releasedCount += 1;
    });
  }
  return releasedCount;
}

/**
 * Processes due recurring Subscribe & Save reminders and skipNext flags.
 */
export async function processSubscriptionReminders() {
  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const dueSubs = await prisma.subscription.findMany({
    where: {
      status: 'ACTIVE',
      nextDeliveryDate: { lte: tomorrow }
    },
    include: {
      user: true,
      offer: { include: { variant: { include: { product: true } } } }
    }
  });

  let processed = 0;
  for (const sub of dueSubs) {
    const nextDate = new Date(sub.nextDeliveryDate.getTime() + sub.frequencyDays * 86400000);
    if (sub.skipNext) {
      await prisma.subscription.update({
        where: { id: sub.id },
        data: { skipNext: false, nextDeliveryDate: nextDate }
      });
      await prisma.notification.create({
        data: {
          userId: sub.userId,
          type: 'SUBSCRIPTION_SKIPPED',
          title: 'Scheduled Delivery Skipped',
          message: `Your upcoming delivery for ${sub.offer.variant.product.title} was skipped as requested. Next delivery: ${nextDate.toDateString()}.`,
          linkUrl: '/subscriptions'
        }
      });
    } else {
      await prisma.subscription.update({
        where: { id: sub.id },
        data: { nextDeliveryDate: nextDate }
      });
      await prisma.notification.create({
        data: {
          userId: sub.userId,
          type: 'SUBSCRIPTION_REMINDER',
          title: 'Subscribe & Save Reminder',
          message: `Upcoming recurring delivery for ${sub.offer.variant.product.title} (Qty ${sub.quantity}).`,
          linkUrl: '/subscriptions'
        }
      });
      if (env.enableDevShortcuts) {
        await prisma.devInboxMessage.create({
          data: {
            recipient: sub.user.email,
            channel: 'EMAIL',
            subject: `CartNest Subscribe & Save Reminder: ${sub.offer.variant.product.title}`,
            body: `Your recurring delivery (Qty ${sub.quantity}) is scheduled. Manage or skip anytime at /subscriptions.`
          }
        });
      }
    }
    processed += 1;
  }
  return processed;
}

/**
 * Processes queued BackgroundJob items with maxAttempts retry guard.
 */
export async function processQueuedJobs() {
  const jobs = await prisma.backgroundJob.findMany({
    where: {
      status: { in: ['PENDING', 'FAILED'] },
      runAfter: { lte: new Date() }
    },
    take: 20,
    orderBy: { createdAt: 'asc' }
  });

  let completed = 0;
  for (const job of jobs) {
    if (job.attempts >= job.maxAttempts) {
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: { status: 'DEAD_LETTER' }
      });
      continue;
    }

    try {
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: { status: 'RUNNING', attempts: { increment: 1 } }
      });

      if (job.jobType === 'SEND_DEV_EMAIL' && env.enableDevShortcuts) {
        await prisma.devInboxMessage.create({
          data: {
            recipient: job.payload.recipient || 'buyer@cartnest.in',
            channel: 'EMAIL',
            subject: job.payload.subject || 'CartNest Notification',
            body: job.payload.body || ''
          }
        });
      } else if (job.jobType === 'EXPIRE_HOLDS') {
        await expirePendingReservations();
      }

      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: { status: 'COMPLETED', processedAt: new Date() }
      });
      completed += 1;
    } catch (err) {
      const nextAttempts = job.attempts + 1;
      await prisma.backgroundJob.update({
        where: { id: job.id },
        data: {
          status: nextAttempts >= job.maxAttempts ? 'DEAD_LETTER' : 'FAILED',
          lastError: err.message,
          runAfter: new Date(Date.now() + nextAttempts * 30 * 1000)
        }
      });
    }
  }
  return completed;
}

export async function runAllJobsOnce() {
  const expired = await expirePendingReservations();
  const subscriptions = await processSubscriptionReminders();
  const queued = await processQueuedJobs();
  return { expired, subscriptions, queued };
}

export function startBackgroundWorker(intervalMs = 30000) {
  if (env.isTest) return null;
  const timer = setInterval(() => {
    runAllJobsOnce().catch((err) => {
      console.error('[Worker Error]', err.message);
    });
  }, intervalMs);
  timer.unref?.();
  return timer;
}
