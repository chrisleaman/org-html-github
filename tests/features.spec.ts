// The screenshots in the README's Features section: one for each feature, in
// light and dark mode, cropped from a sample page to the part that shows the
// feature. The README shows these baselines, as it shows the overview's
// (tests/overview.spec.ts), so a change to the theme's look that updates the
// baselines with `just test-update-screenshots` updates the README too.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * The page around a crop, in pixels, so that the crop does not end at the
 * edge of a border. It is less than a heading's bottom margin, 16px, so that
 * a crop of what comes right after a heading leaves out the heading's rule.
 */
const margin = 12;

/**
 * The part of the screen that holds every one of `parts`, with `margin`
 * pixels of the page around it. The page first scrolls at once so that the
 * top of the first part, which must be the highest, sits `margin` pixels
 * below the top of the screen. Throws when the crop does not fit on the
 * screen.
 */
async function cropTo(page: Page, ...parts: Locator[]) {
  await parts[0].evaluate((element, margin) => {
    window.scrollBy({ top: Math.floor(element.getBoundingClientRect().top) - margin, behavior: 'instant' });
  }, margin);
  const boxes = await Promise.all(parts.map(async (part) => (await part.boundingBox())!));
  const left = Math.floor(Math.min(...boxes.map((box) => box.x)) - margin);
  const top = Math.floor(Math.min(...boxes.map((box) => box.y)) - margin);
  const right = Math.ceil(Math.max(...boxes.map((box) => box.x + box.width)) + margin);
  const bottom = Math.ceil(Math.max(...boxes.map((box) => box.y + box.height)) + margin);
  const screen = page.viewportSize()!;
  if (left < 0 || top < 0 || right > screen.width || bottom > screen.height) {
    throw new Error(`The crop, ${left},${top} to ${right},${bottom}, does not fit on a ${screen.width} by ${screen.height} screen`);
  }
  return { x: left, y: top, width: right - left, height: bottom - top };
}

/** The toolbar that the theme puts before a table, with its search box. */
function toolbar(table: Locator) {
  return table.locator('xpath=preceding-sibling::*[1]');
}

/**
 * The search box, the count and the table, highest first. The toolbar itself
 * is as wide as the text, so a crop to it would be too.
 */
function withTools(table: Locator) {
  return [toolbar(table).getByRole('searchbox'), toolbar(table).getByRole('status'), table];
}

/**
 * Opens a sample page from an HTTPS origin, which the browser treats as
 * secure, so that code blocks get their copy button. tests/code.spec.ts says
 * more.
 */
async function openSecureSample(page: Page, name: string) {
  const secureOrigin = 'https://samples.test';
  await page.route(`${secureOrigin}/**`, (route) => route.fulfill({
    path: path.join(root, 'out', 'samples', new URL(route.request().url()).pathname),
  }));
  await page.goto(`${secureOrigin}/${name}.html`);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ viewport: { width: 1280, height: 800 }, colorScheme });

    test('alerts: the five alerts', async ({ page, openSample }) => {
      await openSample('alerts');
      const alerts = page.locator('.outline-2').first().locator('.outline-text-2');
      await expect(page).toHaveScreenshot(`alerts-${colorScheme}.png`, { clip: await cropTo(page, alerts) });
    });

    test('labels: every keyword, priority and tag on the labels page', async ({ page, openSample }) => {
      await openSample('labels');
      const sections = page.locator('#content > .outline-2');
      await expect(page).toHaveScreenshot(`labels-${colorScheme}.png`, {
        clip: await cropTo(page, sections.first(), sections.last()),
      });
    });

    test('code blocks: a block with its language label and copy button', async ({ page }) => {
      await openSecureSample(page, 'code');
      const frame = page.locator('.code-frame', { has: page.locator('pre.src-emacs-lisp') });
      const clip = await cropTo(page, frame);
      await frame.hover();
      await expect(page).toHaveScreenshot(`code-${colorScheme}.png`, { clip });
    });

    test('table of contents: the sidebar beside the text', async ({ page, openSample }) => {
      await openSample('toc');
      // The top of the screen, down to a gap between lines in both columns.
      await expect(page).toHaveScreenshot(`toc-${colorScheme}.png`, { clip: { x: 0, y: 0, width: 1280, height: 458 } });
    });

    test('section highlight: a level-3 section highlighted in the sidebar', async ({ page, openSample }) => {
      await openSample('scrollspy');
      // The heading's top margin, 24px, above it, so that the screen starts
      // right under the text before the heading and cuts no line in two.
      await page.evaluate(() => {
        const heading = [...document.querySelectorAll('#content :is(h2, h3, h4, h5, h6, h7)')].find((h) => h.textContent === 'Locomotives')!;
        window.scrollBy({ top: Math.floor(heading.getBoundingClientRect().top) - 24, behavior: 'instant' });
      });
      await expect(page.locator('[aria-current="location"]')).toHaveText('Locomotives');
      // The top of the screen, down to a gap between lines in both columns.
      await expect(page).toHaveScreenshot(`section-highlight-${colorScheme}.png`, { clip: { x: 0, y: 0, width: 1280, height: 432 } });
    });

    test('sorting tables: a table sorted by one column', async ({ page, openSample }) => {
      await openSample('sort');
      const stations = page.locator('table').first();
      await stations.locator('th', { hasText: 'Records' }).click();
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`sort-${colorScheme}.png`, { clip: await cropTo(page, stations) });
    });

    test('searching tables: a search that leaves some rows', async ({ page, openSample }) => {
      await openSample('search');
      const birds = page.locator('table').first();
      await toolbar(birds).getByRole('searchbox').fill('north');
      await expect(toolbar(birds).getByRole('status')).toHaveText('4 of 11 rows');
      await expect(page).toHaveScreenshot(`search-${colorScheme}.png`, { clip: await cropTo(page, ...withTools(birds)) });
    });

    test('column filters: a dropdown and a comparison', async ({ page, openSample }) => {
      await openSample('filters');
      const kit = page.locator('table').first();
      await toolbar(kit).getByRole('button', { name: /^Filters/ }).click();
      await kit.getByLabel('Filter Kind', { exact: true }).selectOption('Rope');
      await kit.getByLabel('Filter Stock', { exact: true }).fill('>10');
      await expect(toolbar(kit).getByRole('status')).toHaveText('2 of 12 rows');
      await page.mouse.move(0, 0);
      await expect(page).toHaveScreenshot(`filters-${colorScheme}.png`, { clip: await cropTo(page, ...withTools(kit)) });
    });

    test('checkboxes: task lists, nested and numbered', async ({ page, openSample }) => {
      await openSample('checkboxes');
      const sections = page.locator('#content > .outline-2');
      await expect(page).toHaveScreenshot(`checkboxes-${colorScheme}.png`, {
        clip: await cropTo(page, sections.nth(1), sections.nth(2)),
      });
    });
  });

  test.describe(`a phone, ${colorScheme} mode`, () => {
    test.use({ viewport: { width: 390, height: 700 }, colorScheme });

    test('light and dark mode: the readme sample page on a phone', async ({ page, openSample }) => {
      await openSample('readme');
      await expect(page).toHaveScreenshot(`phone-${colorScheme}.png`);
    });
  });
}
