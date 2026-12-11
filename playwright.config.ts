import { defineConfig, devices } from '@playwright/test';

const CI = !!process.env.CI;

const pixel7 = {
  ...devices['Pixel 7'],
  // Local override when Playwright's own browser download is unavailable.
  ...(process.env.CHROME_PATH
    ? { launchOptions: { executablePath: process.env.CHROME_PATH } }
    : {}),
};

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: true,
  // One retry on CI only to record a trace of the failure (trace: on-first-retry).
  // A test that passes on retry is reported as flaky and still fails the run, so
  // retries never hide a regression; they only make the failure debuggable.
  retries: CI ? 1 : 0,
  failOnFlakyTests: CI,
  reporter: CI
    ? [
        ['github'],
        ['list'],
        ['html', { open: 'never', outputFolder: process.env.PW_REPORT_DIR ?? 'playwright-report' }],
      ]
    : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    // A tap on a covered button fails here with the covering element named,
    // instead of retrying until the whole test times out.
    actionTimeout: 10_000,
  },
  webServer: {
    command: 'npm run build && npm run preview',
    url: 'http://localhost:4173',
    reuseExistingServer: !CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      grepInvert: /@perf/,
      use: pixel7,
    },
    {
      // Frame budgets (titles tagged @perf, see e2e/frame-budget.ts). One at a time
      // so they never share the CPU with each other; CI runs this project as its
      // own step after the main suite, so they never share it with other specs.
      name: 'perf',
      grep: /@perf/,
      workers: 1,
      use: pixel7,
    },
  ],
});
