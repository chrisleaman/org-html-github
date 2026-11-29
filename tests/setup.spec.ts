// What github.setup does to an export (decision 2 and Routine choices, Q9),
// checked on the exported readme sample page.

import { expect, test, themePrefix } from './fixtures';

test.beforeEach(async ({ openSample }) => {
  await openSample('readme');
});

test('the page is HTML5', async ({ page }) => {
  const doctype = await page.evaluate(() => {
    const { name, publicId, systemId } = document.doctype ?? {};
    return { name, publicId, systemId };
  });
  expect(doctype).toEqual({ name: 'html', publicId: '', systemId: '' });
});

test('the content carries the markdown-body class', async ({ page }) => {
  await expect(page.locator('#content')).toHaveClass('markdown-body');
});

test('the head links the theme CSS and JS and none of Org\'s own styles or scripts', async ({ page }) => {
  const head = await page.evaluate(() => ({
    stylesheets: [...document.querySelectorAll('link[rel=stylesheet]')].map((link) => link.getAttribute('href')),
    scripts: [...document.scripts].map((script) => ({ src: script.getAttribute('src'), defer: script.defer })),
    styleElements: document.querySelectorAll('style').length,
  }));
  expect(head).toEqual({
    stylesheets: [`${themePrefix}github.css`],
    scripts: [{ src: `${themePrefix}github.js`, defer: true }],
    styleElements: 0,
  });
});

test('sections are not numbered', async ({ page }) => {
  await expect(page.locator('h2', { hasText: 'Installation' })).toHaveText('Installation');
  await expect(page.locator('[class^="section-number"]')).toHaveCount(0);
});

test('an underscore without braces stays as typed', async ({ page }) => {
  await expect(page.locator('#content')).toContainText('tide_height and low_water_mark');
  await expect(page.locator('#content sub')).toHaveCount(0);
});

test('a level-4 headline stays a heading', async ({ page }) => {
  await expect(page.locator('h5', { hasText: 'Comments in a station file' })).toBeVisible();
});

test('the table of contents lists three levels', async ({ page }) => {
  const toc = page.locator('#table-of-contents');
  await expect(toc.getByRole('link', { name: 'Usage' })).toBeVisible();
  await expect(toc.getByRole('link', { name: 'Reading a station file' })).toBeVisible();
  await expect(toc.getByRole('link', { name: 'Station file format' })).toBeVisible();
  await expect(toc.getByRole('link', { name: 'Comments in a station file' })).toHaveCount(0);
});
