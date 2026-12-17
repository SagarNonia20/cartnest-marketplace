import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  isTest: process.env.NODE_ENV === 'test',
  port: Number(process.env.PORT || 4100),
  databaseUrl: process.env.DATABASE_URL || 'postgresql://cartnest:cartnest_dev_pass@127.0.0.1:5433/cartnest_db?schema=public',
  testDatabaseUrl: process.env.TEST_DATABASE_URL || 'postgresql://cartnest:cartnest_dev_pass@127.0.0.1:5433/cartnest_test_db?schema=public',
  sessionSecret: process.env.SESSION_SECRET || 'dev_only_replace_with_32_byte_random_secret_for_prod',
  csrfSecret: process.env.CSRF_SECRET || 'dev_only_replace_with_32_byte_csrf_secret_for_prod',
  cookieSecure: process.env.COOKIE_SECURE === 'true',
  buyerUrl: process.env.BUYER_URL || 'http://localhost:5173',
  sellerUrl: process.env.SELLER_URL || 'http://localhost:5174',
  adminUrl: process.env.ADMIN_URL || 'http://localhost:5175',
  storageDriver: process.env.STORAGE_DRIVER || 'local',
  uploadDir: path.resolve(__dirname, '../../', process.env.UPLOAD_DIR || './storage/uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB || 5),
  paymentMode: process.env.PAYMENT_MODE || 'simulator',
  razorpayKeyId: process.env.RAZORPAY_KEY_ID || 'rzp_test_cartnest_local',
  razorpayKeySecret: process.env.RAZORPAY_KEY_SECRET || 'rzp_test_secret_local_only',
  razorpayWebhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || 'rzp_webhook_secret_local_only',
  enableDevShortcuts: process.env.NODE_ENV !== 'production' && process.env.ENABLE_DEV_SHORTCUTS !== 'false',
  allowDemoDbReset: process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEMO_DB_RESET !== 'false',
  openAiApiKey: process.env.OPENAI_API_KEY || ''
};
