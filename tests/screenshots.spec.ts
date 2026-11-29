// Every sample page, compared with its screenshot baselines at a desktop and
// a phone width, in light and dark mode (Routine choices, Q11). A new file in
// samples/ gets its tests here without any change to this file. Rewrite the
// baselines with `just test-update-screenshots`.

import { expect, sampleNames, test } from './fixtures';

const viewports = [
  { width: 1280, height: 800 },
  { width: 390, height: 844 },
];
const colorSchemes = ['light', 'dark'] as const;

for (const viewport of viewports) {
  for (const colorScheme of colorSchemes) {
    test.describe(`${viewport.width}px, ${colorScheme} mode`, () => {
      test.use({ viewport, colorScheme });

      for (const name of sampleNames) {
        test(name, async ({ page, openSample }) => {
          await openSample(name);
          await expect(page).toHaveScreenshot(`${name}-${viewport.width}-${colorScheme}.png`, { fullPage: true });
        });
      }
    });
  }
}
