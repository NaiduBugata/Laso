import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  timeout: 60000,
  retries: 0,
  use: {
    baseURL: 'http://127.0.0.1:5173',
    headless: true,
    viewport: { width: 1366, height: 840 },
    screenshot: 'only-on-failure',
    launchOptions: {
      executablePath:
        process.env.PW_CHROME_PATH ||
        'C:\\Users\\HP\\AppData\\Local\\ms-playwright\\chromium_headless_shell-1223\\chrome-headless-shell-win64\\chrome-headless-shell.exe',
    },
  },
});
