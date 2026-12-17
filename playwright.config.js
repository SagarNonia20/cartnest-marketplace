import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 60000,
  retries: 0,
  use: {
    channel: 'chrome',
    headless: true,
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure'
  },
  reporter: [['list']]
});
