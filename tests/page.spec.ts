// The page as a whole: the theme's files load from local dist/, the upstream
// CSS applies through markdown-body, and the content sits in one centred
// column that follows the upstream wrapper.

import { expect, sampleOrigin, test, themePrefix } from './fixtures';

test('the page loads the theme CSS and JS, and the JS runs without errors', async ({ page, openSample }) => {
  const loaded: string[] = [];
  const errors: string[] = [];
  page.on('requestfinished', (request) => loaded.push(request.url()));
  page.on('pageerror', (error) => errors.push(error.message));
  await openSample('readme');
  expect(loaded).toEqual(expect.arrayContaining([`${themePrefix}github.css`, `${themePrefix}github.js`]));
  expect(errors).toEqual([]);
});

test('the upstream CSS styles the content', async ({ page, openSample }) => {
  await openSample('readme');
  const fontFamily = await page.locator('#content').evaluate((element) => getComputedStyle(element).fontFamily);
  expect(fontFamily).toMatch(/^-apple-system, BlinkMacSystemFont, "Segoe UI"/);
});

test('a request that would leave the machine is caught', async ({ page, openSample, strayRequests }) => {
  await openSample('readme');
  await page.evaluate(async () => {
    await fetch('https://example.com/stray.png').catch(() => {});
  });
  expect(strayRequests).toEqual(['https://example.com/stray.png would leave the machine']);
  strayRequests.length = 0;
});

test('a theme file that dist/ lacks is caught', async ({ page, openSample, strayRequests }) => {
  await openSample('readme');
  const status = await page.evaluate(async (url) => (await fetch(url)).status, `${themePrefix}missing.js`);
  expect(status).toBe(404);
  expect(strayRequests).toEqual([`${themePrefix}missing.js has no local file at dist/missing.js`]);
  strayRequests.length = 0;
});

test('a file beside a sample page in samples/ is answered from there', async ({ page, openSample, strayRequests }) => {
  await openSample('readme');
  // readme.org stands in for an image or other file that a sample page links.
  const text = await page.evaluate(async (url) => (await fetch(url)).text(), `${sampleOrigin}readme.org`);
  expect(text).toContain('#+SETUPFILE: ../github.setup');
  expect(strayRequests).toEqual([]);
});

// The upstream wrapper: up to 980px wide, centred, with 45px padding, and
// 15px below 768px. From 1012px the readme's table of contents becomes a
// sidebar beside the column, so the wider layouts, and the centred column of
// a page without a ToC, are in tests/toc.spec.ts.
const columns = [
  { viewport: 1011, width: 980, left: 15.5, padding: 45 },
  { viewport: 980, width: 980, left: 0, padding: 45 },
  { viewport: 768, width: 768, left: 0, padding: 45 },
  { viewport: 767, width: 767, left: 0, padding: 15 },
  { viewport: 390, width: 390, left: 0, padding: 15 },
];

for (const { viewport, width, left, padding } of columns) {
  test(`at ${viewport}px the column is ${width}px wide at x=${left}, with ${padding}px padding`, async ({ page, openSample }) => {
    await page.setViewportSize({ width: viewport, height: 800 });
    await openSample('readme');
    const content = page.locator('#content');
    expect(await content.boundingBox()).toMatchObject({ x: left, width });
    const paddings = await content.evaluate((element) => {
      const style = getComputedStyle(element);
      return [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft];
    });
    expect(paddings).toEqual(Array(4).fill(`${padding}px`));
  });
}

test('the footer sits in the same column as the content', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSample('readme');
  const content = await page.locator('#content').evaluate((element) => {
    const { left, width } = element.getBoundingClientRect();
    return { left, width, padding: getComputedStyle(element).paddingLeft };
  });
  const footer = await page.locator('#postamble').evaluate((element) => {
    const { left, width } = element.getBoundingClientRect();
    return { left, width, padding: getComputedStyle(element).paddingLeft };
  });
  expect(footer).toEqual(content);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`in ${colorScheme} mode the whole page has the column's background`, async ({ page, openSample }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ colorScheme });
    await openSample('readme');
    const pixel = (x: number, y: number) => page.screenshot({ clip: { x, y, width: 1, height: 1 } });
    // A pixel in the column's top padding, which holds nothing but its
    // background. The column starts at x=280, beside the sidebar ToC.
    const column = await pixel(300, 20);
    expect(await pixel(20, 20), 'left of the column').toEqual(column);
    expect(await pixel(1270, 20), 'right of the column').toEqual(column);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await pixel(20, 795), 'below the content').toEqual(column);
  });
}

test('the column background follows the reader\'s colour scheme', async ({ page, openSample }) => {
  await openSample('readme');
  const background = () => page.locator('#content').evaluate((element) => getComputedStyle(element).backgroundColor);
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await background();
  await page.emulateMedia({ colorScheme: 'dark' });
  expect(await background()).not.toBe(light);
});
