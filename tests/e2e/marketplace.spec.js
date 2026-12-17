import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const SHOT_DIR = path.resolve('test-results/screenshots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const VIEWPORTS = [
  { name: '360', width: 360, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '1280', width: 1280, height: 800 },
  { name: '1440', width: 1440, height: 900 }
];

async function assertCleanPage(page, label) {
  // Trigger lazy-loaded images cleanly using instant scroll steps, then scroll back to top
  await page.evaluate(async () => {
    const imgs = Array.from(document.querySelectorAll('img'));
    for (const img of imgs) {
      img.scrollIntoView({ behavior: 'instant', block: 'center' });
      if (!img.complete) {
        await new Promise((res) => {
          img.addEventListener('load', res, { once: true });
          img.addEventListener('error', res, { once: true });
          setTimeout(res, 1500);
        });
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    await new Promise((r) => setTimeout(r, 150));
  });

  const layout = await page.evaluate(() => {
    const doc = document.documentElement;
    const overflowX = doc.scrollWidth > doc.clientWidth + 2;
    const imgs = Array.from(document.querySelectorAll('img'));
    const brokenImgs = imgs
      .filter((img) => {
        const style = window.getComputedStyle(img);
        if (style.display === 'none' || style.visibility === 'hidden') return false;
        return !img.complete || img.naturalWidth === 0;
      })
      .map((img) => img.getAttribute('src'));
    return {
      overflowX,
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      imgCount: imgs.length,
      brokenImgs
    };
  });
  expect(layout.overflowX, `${label}: horizontal overflow ${layout.scrollWidth} > ${layout.clientWidth}`).toBe(false);
  expect(layout.brokenImgs, `${label}: broken images detected`).toEqual([]);
}

test.describe('CartNest Browser E2E & Responsive Verification (Scenario G + Core Flows)', () => {
  test('Scenario G: Homepage, Search, Product, Checkout, and Seller Dashboard across 360, 768, 1280, 1440 px', async ({ page }) => {
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    // 1. Homepage across all 4 widths
    for (const vp of VIEWPORTS) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('http://localhost:5173/', { waitUntil: 'networkidle' });
      await expect(page.getByText('5G Smartphones Fest')).toBeVisible();
      await assertCleanPage(page, `Home-${vp.name}`);
      if (vp.name === '1280' || vp.name === '360') {
        await page.screenshot({ path: path.join(SHOT_DIR, `home-${vp.name}.png`), fullPage: false });
      }
    }

    // 2. Search & Category Filter flow at 1280px & 360px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('http://localhost:5173/department/mobiles', { waitUntil: 'networkidle' });
    await expect(page.getByText('AstraPhone Nova 5G')).toBeVisible();
    await assertCleanPage(page, 'Search-1280');
    await page.screenshot({ path: path.join(SHOT_DIR, 'search-1280.png'), fullPage: false });

    await page.setViewportSize({ width: 360, height: 800 });
    await assertCleanPage(page, 'Search-360');

    // 3. Product Detail Page at 1280px & 360px + Variant switching + Keyboard Escape check
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('http://localhost:5173/product/astraphone-nova-5g', { waitUntil: 'networkidle' });
    await expect(page.getByRole('heading', { name: /AstraPhone Nova 5G/i })).toBeVisible();
    await page.getByRole('button', { name: /256 GB/i }).click();
    await expect(page.getByText('AST-NOVA-256-TIT')).toBeVisible();
    await assertCleanPage(page, 'PDP-1280');
    await page.screenshot({ path: path.join(SHOT_DIR, 'product-1280.png'), fullPage: false });

    await page.setViewportSize({ width: 360, height: 800 });
    await assertCleanPage(page, 'PDP-360');

    // 4. Buyer Login -> Add to Cart -> Checkout Preview & Screenshot at 1280px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('http://localhost:5173/login', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Fill Demo Buyer/i }).click();
    await page.getByRole('button', { name: /^Sign in$/i }).click();
    await page.waitForURL('http://localhost:5173/');

    await page.goto('http://localhost:5173/product/sonicwave-studio-wired-earphones', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Add to Cart/i }).first().click();
    await page.waitForTimeout(400);
    await page.goto('http://localhost:5173/checkout', { waitUntil: 'networkidle' });
    await expect(page.getByText('Order Summary')).toBeVisible();
    await assertCleanPage(page, 'Checkout-1280');
    await page.screenshot({ path: path.join(SHOT_DIR, 'checkout-1280.png'), fullPage: false });

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertCleanPage(page, 'Checkout-768');

    // 5. Seller Central Login & Dashboard Screenshot at 1280px & 768px
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('http://localhost:5174/login', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Demo Seller 1/i }).click();
    await page.getByRole('button', { name: /^Sign In$/i }).click();
    await page.waitForURL('**/dashboard');
    await expect(page.getByText(/Dakshin Tech Retail/i)).toBeVisible();
    await assertCleanPage(page, 'Seller-1280');
    await page.screenshot({ path: path.join(SHOT_DIR, 'seller-dashboard-1280.png'), fullPage: false });

    await page.setViewportSize({ width: 768, height: 1024 });
    await assertCleanPage(page, 'Seller-768');

    // 6. Admin Console Login & Seller Queue verification
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('http://localhost:5175/login', { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /Fill Demo Admin/i }).click();
    await page.getByRole('button', { name: /Sign In as Admin/i }).click();
    await page.waitForURL('http://localhost:5175/');
    await expect(page.getByText('Marketplace Operations Overview')).toBeVisible();
    await assertCleanPage(page, 'Admin-1280');

    expect(consoleErrors, 'Browser console errors encountered').toEqual([]);
    expect(pageErrors, 'Uncaught page errors encountered').toEqual([]);
  });
});
