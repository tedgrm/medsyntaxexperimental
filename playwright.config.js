// @ts-check
import { defineConfig, devices } from '@playwright/test';

/* All browsers start at 1920x1080. Set after the device preset, which
   brings its own viewport. */
const viewport = { width: 1920, height: 1080 };

/* Workers: 5. --workers on the command line wins. */
const workers = 5;

/* npm run pw-timing (PW_TIMING=1): only the timing tests (playwright/timing.spec.ts), in their own projects, one at
   a time, so other tests don't slow them down. They are not part of npm run pw-test. */
const timing = process.env.PW_TIMING === '1';
/* npm run smoke (PW_SMOKE=1): only the smoke test of the published EDITOR (playwright/smoke.spec.ts), against
   SMOKE_URL. Not part of npm run pw-test either. */
const smoke = process.env.PW_SMOKE === '1';
// With a slash at the end, so that a path in SMOKE_URL stays when the test opens './'
const smokeUrl = (process.env.SMOKE_URL || 'https://www.medsyntax.org').replace(/\/?$/, '/');
const localUrl = 'http://127.0.0.1:8080';
const browsers = [
  { name: 'chromium', device: 'Desktop Chrome' },
  { name: 'firefox', device: 'Desktop Firefox' },
  { name: 'webkit', device: 'Desktop Safari' },
];

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// import dotenv from 'dotenv';
// import path from 'path';
// dotenv.config({ path: path.resolve(__dirname, '.env') });

/**
 * @see https://playwright.dev/docs/test-configuration
 */
export default defineConfig({
  testDir: './playwright',
  /* Run tests in files in parallel (the timing tests: one at a time) */
  fullyParallel: !timing,
  /* Fail the build on CI if you accidentally left test.only in the source code. */
  forbidOnly: !!process.env.CI,
  /* Retry on CI only. The smoke test once: it goes over the internet (a pass on the retry is reported as flaky). */
  retries: smoke ? 1 : process.env.CI ? 2 : 0,
  /* Opt out of parallel tests on CI. */
  workers: process.env.CI || timing ? 1 : workers,
  /* Reporter to use. See https://playwright.dev/docs/test-reporters */
  reporter: 'html',
  /* Shared settings for all the projects below. See https://playwright.dev/docs/api/class-testoptions. */
  use: {
    /* Base URL to use in actions like `await page.goto('')`. */
    baseURL: smoke ? smokeUrl : localUrl,

    /* Collect trace when retrying the failed test. See https://playwright.dev/docs/trace-viewer */
    trace: 'on-first-retry',

    /* No service worker (site/sw.js): every page comes from the server. offline.spec.ts allows it. */
    serviceWorkers: 'block',
  },

  /* All three browsers run. Use --project=<name> to run one (timing-<name> for the timing tests). */
  projects: [
    ...browsers.map(({ name, device }) => {
      const use = { ...devices[device], viewport };
      if (smoke) {
        return { name: 'smoke-' + name, testMatch: 'smoke.spec.ts', use };
      }
      return timing
        ? { name: 'timing-' + name, testMatch: 'timing.spec.ts', use }
        : { name, testIgnore: ['timing.spec.ts', 'smoke.spec.ts'], use };
    }),

    /* Test against mobile viewports. */
    // {
    //   name: 'Mobile Chrome',
    //   use: { ...devices['Pixel 5'] },
    // },
    // {
    //   name: 'Mobile Safari',
    //   use: { ...devices['iPhone 12'] },
    // },

    /* Test against branded browsers. */
    // {
    //   name: 'Microsoft Edge',
    //   use: { ...devices['Desktop Edge'], channel: 'msedge' },
    // },
    // {
    //   name: 'Google Chrome',
    //   use: { ...devices['Desktop Chrome'], channel: 'chrome' },
    // },
  ],

  /* Serve site/ (including /workspace/) before starting the tests. Not for a smoke test of another server. */
  webServer: smoke && !smokeUrl.startsWith(localUrl) ? undefined : {
    command: 'node server.js',
    url: 'http://127.0.0.1:8080/workspace/',
    reuseExistingServer: !process.env.CI,
  },
});

