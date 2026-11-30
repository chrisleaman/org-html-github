import { defineConfig } from '@playwright/test';

// Run the tests with `just test`. It starts Chromium in Playwright's pinned
// Linux image and sets PW_TEST_CONNECT_WS_ENDPOINT, so that screenshots
// render the same on every machine (scripts/test.mjs).
const wsEndpoint = process.env.PW_TEST_CONNECT_WS_ENDPOINT;

export default defineConfig({
  testDir: 'tests',
  // One baseline per screenshot, with no platform in its name: the browser
  // always runs on Linux, whatever the machine that runs the tests.
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  forbidOnly: !!process.env.CI,
  reporter: [['list'], ['html', { open: 'never' }]],
  expect: {
    // Strict: a pixel whose colour changes at all fails, and no pixel may
    // differ. Playwright's default threshold, 0.2, passed a 15% tint of any
    // colour, and --update-snapshots rewrites only the baselines that fail,
    // so such a change left its baselines stale (#16). The pinned image
    // renders the same bytes on every machine, so the gate needs no
    // tolerance. Pixels that Playwright judges anti-aliased, such as the
    // edges of letters, are still skipped. One screenshot in
    // tests/code.spec.ts sets a tolerance of its own, and says why.
    toHaveScreenshot: { animations: 'disabled', threshold: 0 },
  },
  use: {
    browserName: 'chromium',
    connectOptions: wsEndpoint ? { wsEndpoint } : undefined,
    trace: 'retain-on-failure',
  },
});
