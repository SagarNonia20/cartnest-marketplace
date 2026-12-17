import app from './app.js';
import { env } from './config/env.js';
import { startBackgroundWorker } from './jobs/worker.js';

const server = app.listen(env.port, () => {
  console.log(`🚀 CartNest API v1 listening on http://localhost:${env.port}`);
  console.log(`📘 API Docs: http://localhost:${env.port}/api/v1/docs`);
});

startBackgroundWorker(30000);

process.on('SIGTERM', () => {
  server.close(() => process.exit(0));
});
