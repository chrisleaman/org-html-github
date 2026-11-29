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
    toHaveScreenshot: { animations: 'disabled' },
  },
  use: {
    browserName: 'chromium',
    connectOptions: wsEndpoint ? { wsEndpoint } : undefined,
    trace: 'retain-on-failure',
  },
});
