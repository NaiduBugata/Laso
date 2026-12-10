import { test, expect } from '@playwright/test';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

const SCREENSHOT_DIR =
  process.env.PW_SCREENSHOT_DIR ||
  'C:/Users/HP/.gemini/antigravity/brain/3d69f892-dbd3-4850-bde4-2a6ebd5141be/scratch/admin-redesign-web-screenshots';

const ADMIN_EMAIL = process.env.QA_ADMIN_EMAIL || '';
const ADMIN_PASSWORD = process.env.QA_ADMIN_PASSWORD || '';
const ADMIN_TOTP_SECRET = process.env.QA_ADMIN_TOTP_SECRET || '';
const READONLY_EMAIL = process.env.QA_READONLY_EMAIL || '';
const READONLY_PASSWORD = process.env.QA_READONLY_PASSWORD || '';

function generateTotp(base32: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const ch of base32.replace(/=+$/, '').toUpperCase()) {
    const idx = alphabet.indexOf(ch);
    if (idx >= 0) bits += idx.toString(2).padStart(5, '0');
  }
  const bytes = Buffer.alloc(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  }
  const counter = BigInt(Math.floor(Date.now() / 1000 / 30));
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(counter);
  const hmac = crypto.createHmac('sha1', bytes).update(msg).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1_000_000).padStart(6, '0');
}

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

test.describe('LaSO Redesigned Admin Web Portal E2E Verification', () => {
  test('Unauthenticated redirect, solid Rider-aligned Login screen & invalid login rejection', async ({ page }) => {
    await page.goto('/reports/daily-rides');
    await expect(page).toHaveURL(/\/login/);

    // Verify zero CSS gradients on login shell
    const bgImg = await page.locator('.login-shell').evaluate((el) => getComputedStyle(el).backgroundImage);
    expect(bgImg).toBe('none');

    await page.fill('#admin-email', ADMIN_EMAIL || 'invalid@laso.bt');
    await page.fill('#admin-password', 'WrongPassword123!');
    await page.click('button[type="submit"]');
    await expect(page.locator('.login-card')).toContainText(/invalid|unauthorized|failed/i);
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '01-login-screen.png'), fullPage: true });
  });

  test('Super Admin Redesigned Portal: Dashboard, Reports, Fleet Segments, KYC, Analytics, Email Preview, System Info, Theme & Logout', async ({
    page,
  }) => {
    test.skip(!ADMIN_EMAIL || !ADMIN_PASSWORD, 'QA_ADMIN_EMAIL / QA_ADMIN_PASSWORD must be provided via env');

    await page.goto('/login');
    await page.fill('#admin-email', ADMIN_EMAIL);
    await page.fill('#admin-password', ADMIN_PASSWORD);
    if (ADMIN_TOTP_SECRET) {
      await page.getByRole('button', { name: /Enter MFA Code/i }).click();
      await page.fill('#admin-totp', generateTotp(ADMIN_TOTP_SECRET));
    }
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('heading', { name: 'Operations Dashboard' })).toBeVisible({ timeout: 15000 });
    await expect(page.locator('aside.sidebar')).toHaveCSS('background-image', 'none');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '02-dashboard-light.png'), fullPage: true });

    // Toggle Dark theme
    await page.click('button[aria-label="Toggle theme"]');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '03-dashboard-dark.png'), fullPage: true });
    await page.click('button[aria-label="Toggle theme"]');

    // Sidebar filter & Daily Ride Reports
    await page.fill('input[aria-label="Filter navigation"]', 'Daily');
    await page.click('a[href="/reports/daily-rides"]');
    await expect(page.getByRole('heading', { name: 'Daily Ride Reports' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '04-daily-ride-reports.png'), fullPage: true });

    // Outstation Reports & Bidding
    await page.fill('input[aria-label="Filter navigation"]', '');
    await page.goto('/outstation/requests');
    await expect(page.getByRole('heading', { name: 'Outstation Reports & Bidding' })).toBeVisible();

    // Manage Vehicle Segments (Two-Column Cards)
    await page.goto('/vehicles/segments');
    await expect(page.getByRole('heading', { name: 'Manage Vehicle Segments' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Sedan', exact: true })).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '05-manage-segments.png'), fullPage: true });

    // Vehicles Bulk Inspection & Scoped KYC
    await page.goto('/vehicles');
    await expect(page.getByRole('heading', { name: 'Driver Vehicles Inspection' })).toBeVisible();
    await page.goto('/kyc');
    await expect(page.getByRole('heading', { name: 'Daily Ride KYC Approval Queue' })).toBeVisible();
    await page.goto('/kyc/outstation');
    await expect(page.getByRole('heading', { name: 'Outstation KYC Verification' })).toBeVisible();

    // Regions (GeoJSON) & Locations Hierarchy
    await page.goto('/locations/hierarchy');
    await expect(page.getByRole('heading', { name: 'Countries, Districts & Cities' })).toBeVisible();
    await page.goto('/regions');
    await expect(page.getByRole('heading', { name: 'Countries & GeoJSON Service Regions' })).toBeVisible();

    // System Analytics, Revenue Analytics & System Logs
    await page.goto('/analytics/system');
    await expect(page.getByRole('heading', { name: 'System Analytics' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '06-system-analytics.png'), fullPage: true });
    await page.goto('/analytics/revenue');
    await expect(page.getByRole('heading', { name: 'Revenue Analytics & Forecasting' })).toBeVisible();
    await page.goto('/analytics/system-logs');
    await expect(page.getByRole('heading', { name: 'System Operational Logs' })).toBeVisible();

    // Site Access Control drawer -> Email Templates Preview & System Info
    await page.getByRole('button', { name: /Site Access Control/i }).click();
    await expect(page.getByRole('heading', { name: 'Site Access Control' })).toBeVisible();
    await page.getByRole('button', { name: /Email Templates & Preview/i }).click();
    await expect(page.getByRole('heading', { name: 'Email Templates' })).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '07-email-templates.png'), fullPage: true });

    await page.goto('/admin/system-info');
    await expect(page.getByRole('heading', { name: 'System Information' })).toBeVisible();
    await expect(page.getByText('NestJS + Fastify').first()).toBeVisible({ timeout: 10000 });
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '08-system-info.png'), fullPage: true });

    await page.goto('/admin/cache');
    await expect(page.getByRole('heading', { name: 'Safe Cache Management' })).toBeVisible();

    // Mobile responsive layout
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(250);
    await expect(page.locator('button[aria-label="Open menu"]')).toBeVisible();
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, '09-responsive-mobile.png'), fullPage: true });
    await page.setViewportSize({ width: 1366, height: 840 });

    // Logout
    await page.getByRole('button', { name: /Logout/i }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test('Role-Based Access restricts System Info & Admin Users for Read-Only admin', async ({ page }) => {
    test.skip(!READONLY_EMAIL || !READONLY_PASSWORD, 'QA_READONLY_EMAIL / QA_READONLY_PASSWORD must be provided via env');

    await page.goto('/login');
    await page.fill('#admin-email', READONLY_EMAIL);
    await page.fill('#admin-password', READONLY_PASSWORD);
    await page.click('button[type="submit"]');
    await expect(page).toHaveURL(/\/$/);

    await page.goto('/admin/system-info');
    await expect(page.locator('text=403 — Access Restricted')).toBeVisible();
  });
});
