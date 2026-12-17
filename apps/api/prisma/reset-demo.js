import { prisma } from '../src/config/db.js';
import { env } from '../src/config/env.js';
import { seedDatabase } from './seed.js';

export async function resetDemoDatabase() {
  if (!env.allowDemoDbReset) {
    throw new Error('Demo database reset is disabled in production or when ALLOW_DEMO_DB_RESET=false.');
  }

  const dbUrl = env.isTest ? env.testDatabaseUrl : env.databaseUrl;
  if (!dbUrl.includes('cartnest_')) {
    throw new Error('Safety abort: database name must contain "cartnest_" to allow demo reset.');
  }

  console.log('🧹 Truncating CartNest demo tables...');
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "AuditLog", "BackgroundJob", "SandboxServiceBooking", "PlatformSetting",
      "SupportTicket", "ProductQuestion", "Review",
      "SellerPayout", "SellerLedgerEntry", "ReturnRequest", "Refund", "PaymentTransaction",
      "ShipmentEvent", "OrderItem", "SubOrder", "Order",
      "StoreCreditTransaction", "GiftCard", "BusinessApprovalRequest", "Subscription",
      "WishlistItem", "Wishlist", "CartItem", "Cart",
      "SponsoredCampaign", "Coupon", "HomepageCampaign", "DealAlert",
      "PriceHistory", "InventoryAdjustment", "SellerOffer", "ProductVariant", "Product",
      "Brand", "Department", "SellerStaff", "SellerWarehouse", "SellerProfile",
      "Notification", "Address", "DevInboxMessage", "VerificationCode", "Session", "User"
    RESTART IDENTITY CASCADE;
  `);

  return seedDatabase();
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('reset-demo.js')) {
  resetDemoDatabase()
    .then(() => prisma.$disconnect())
    .catch((err) => {
      console.error('❌ Reset error:', err);
      process.exit(1);
    });
}
