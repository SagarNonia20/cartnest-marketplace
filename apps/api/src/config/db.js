import { PrismaClient } from '@prisma/client';
import { env } from './env.js';

const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.__cartnestPrisma ||
  new PrismaClient({
    datasources: {
      db: {
        url: env.isTest ? env.testDatabaseUrl : env.databaseUrl
      }
    },
    log: env.nodeEnv === 'development' ? ['warn', 'error'] : ['error']
  });

if (env.nodeEnv !== 'production') {
  globalForPrisma.__cartnestPrisma = prisma;
}
