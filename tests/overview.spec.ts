// The screenshot at the top of the README: the readme sample page as a reader
// first sees it, in a 1280 by 800 window, in light and in dark mode. The
// README shows these baselines, so a change to the theme's look that updates
// the baselines with `just test-update-screenshots` updates the README too.

import { expect, test } from './fixtures';

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ viewport: { width: 1280, height: 800 }, colorScheme });

    test('the top of the readme sample page, for the README', async ({ page, openSample }) => {
      await openSample('readme');
      await expect(page).toHaveScreenshot(`overview-${colorScheme}.png`);
    });
  });
}
