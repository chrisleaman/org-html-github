// The table of contents (decisions 5 and 10, Routine choices Q17). From
// 1012px wide, ox-html's own #table-of-contents becomes the sidebar ToC: a
// sticky 260px column left of the content, the pair of columns centred
// together. Below 1012px it is the inline ToC, open between the title and
// the content, where ox-html puts it. CSS does all of this, so the ToC works
// without JS.
//
// samples/toc.org is long enough that its ToC is taller than the screen.
// samples/toc-nil.org turns the ToC off, with a #+TOC: keyword in a section.
// samples/toc-keyword.org adds #+TOC: keywords to the setup file's ToC, and
// samples/toc-nil-keyword.org places its only ToC with one.

import type { Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test, themePrefix } from './fixtures';

/** The left edge and width of the ToC, the content and the footer, or null for one the page lacks. */
function columns(page: Page) {
  return page.evaluate(() => {
    const box = (selector: string) => {
      const element = document.querySelector(selector);
      if (!element) return null;
      const { x, width } = element.getBoundingClientRect();
      return { x, width };
    };
    return { toc: box('#table-of-contents'), content: box('#content'), footer: box('#postamble') };
  });
}

/** The vertical extent of the title, the ToC and the element after the ToC. */
function stack(page: Page) {
  return page.locator('#table-of-contents').evaluate((toc) => {
    const box = (element: Element) => {
      const { top, bottom } = element.getBoundingClientRect();
      return { top, bottom };
    };
    return {
      title: box(document.querySelector('#content > header')!),
      toc: box(toc),
      next: box(toc.nextElementSibling!),
    };
  });
}

// The sidebar is 260px wide and the content column up to 980px, so the pair
// is up to 1240px wide. Below that, the content column narrows to fit.
const twoColumns = [
  { viewport: 1012, toc: { x: 0, width: 260 }, content: { x: 260, width: 752 } },
  { viewport: 1100, toc: { x: 0, width: 260 }, content: { x: 260, width: 840 } },
  { viewport: 1240, toc: { x: 0, width: 260 }, content: { x: 260, width: 980 } },
  { viewport: 1280, toc: { x: 20, width: 260 }, content: { x: 280, width: 980 } },
  { viewport: 1600, toc: { x: 180, width: 260 }, content: { x: 440, width: 980 } },
];

for (const { viewport, toc, content } of twoColumns) {
  test(`at ${viewport}px the ToC is a ${toc.width}px sidebar at x=${toc.x}, beside a ${content.width}px column`, async ({ page, openSample }) => {
    await page.setViewportSize({ width: viewport, height: 800 });
    await openSample('toc');
    expect(await columns(page)).toEqual({ toc, content, footer: content });
    await expect(page.locator('#table-of-contents')).toHaveCSS('position', 'sticky');
  });
}

for (const viewport of [1011, 768, 390]) {
  test(`at ${viewport}px the ToC sits open between the title and the content`, async ({ page, openSample }) => {
    await page.setViewportSize({ width: viewport, height: 800 });
    await openSample('toc');
    const { toc, content, footer } = await columns(page);
    // One column, as org-page.css lays it out, with the ToC inside it.
    expect(content).toEqual({ x: Math.max(0, (viewport - 980) / 2), width: Math.min(viewport, 980) });
    expect(footer).toEqual(content);
    expect(toc!.x).toBeGreaterThan(content!.x);
    expect(toc!.x + toc!.width).toBeLessThan(content!.x + content!.width);
    await expect(page.locator('#table-of-contents')).toHaveCSS('position', 'static');

    const { title, toc: tocBox, next } = await stack(page);
    expect(title.bottom).toBeLessThanOrEqual(tocBox.top);
    expect(tocBox.bottom).toBeLessThanOrEqual(next.top);

    // Open, not folded: every item to toc:3 depth shows, level 3 included.
    const links = page.locator('#table-of-contents a');
    await expect(page.locator('#table-of-contents ul ul ul a').first()).toBeVisible();
    for (const link of await links.all()) await expect(link).toBeVisible();
  });
}

test('the sample page has headings at all six levels, and its ToC lists levels 1 to 3', async ({ page, openSample }) => {
  await openSample('toc');
  // ox-html exports Org level n as <h(n+1)>, under the title's <h1>.
  const levels = await page.evaluate(() =>
    [2, 3, 4, 5, 6, 7].map((h) => [...document.querySelectorAll(`#content h${h}[id]`)].map((heading) => heading.id)),
  );
  for (const ids of levels) expect(ids.length).toBeGreaterThan(0);
  const listed = await page.locator('#table-of-contents a').evaluateAll((links) =>
    links.map((link) => link.getAttribute('href')!.slice(1)),
  );
  expect(listed.sort()).toEqual(levels.slice(0, 3).flat().sort());
});

test('a sidebar taller than the screen scrolls on its own, and the page still scrolls', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSample('toc');
  const toc = page.locator('#table-of-contents');
  const state = () =>
    toc.evaluate((nav) => {
      const { top, bottom } = nav.getBoundingClientRect();
      return { top, bottom, tocScroll: nav.scrollTop, pageScroll: window.scrollY };
    });
  const overSidebar = { x: 150, y: 400 };
  const overContent = { x: 700, y: 400 };

  // The ToC's list is taller than the screen, but the sidebar is not.
  const { scrollHeight, clientHeight } = await toc.evaluate((nav) => ({ scrollHeight: nav.scrollHeight, clientHeight: nav.clientHeight }));
  expect(scrollHeight).toBeGreaterThan(800);
  expect(clientHeight).toBeLessThanOrEqual(800);

  // The wheel over the content scrolls the page, and the sidebar sticks to
  // the top of the screen, whole.
  await page.mouse.move(overContent.x, overContent.y);
  await page.mouse.wheel(0, 600);
  await expect.poll(async () => (await state()).pageScroll).toBe(600);
  expect(await state()).toEqual({ top: 0, bottom: 800, tocScroll: 0, pageScroll: 600 });

  // The wheel over the sidebar scrolls the sidebar, not the page.
  await page.mouse.move(overSidebar.x, overSidebar.y);
  await page.mouse.wheel(0, 200);
  await expect.poll(async () => (await state()).tocScroll).toBe(200);
  expect((await state()).pageScroll).toBe(600);

  // The sidebar scrolls far enough to show its last item.
  await toc.evaluate((nav) => nav.scrollTo(0, nav.scrollHeight));
  await expect(toc.locator('a').last()).toBeInViewport({ ratio: 1 });

  // The page scrolls to its end, and the footer shows beside the sidebar.
  await page.mouse.move(overContent.x, overContent.y);
  await page.mouse.wheel(0, 100_000);
  const end = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
  await expect.poll(async () => (await state()).pageScroll).toBe(end);
  await expect(page.locator('#postamble')).toBeInViewport();
  const { toc: sidebar, footer } = await columns(page);
  expect(sidebar!.x + sidebar!.width).toBeLessThanOrEqual(footer!.x);
});

test('blocks beside the sidebar keep the whole column, and a rule clears nothing', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSample('toc');
  // The sidebar is a float. A table and a code block each start their own
  // formatting context, which would sit beside a float that took any room,
  // and the upstream CSS clears floats inside a rule.
  const boxes = await page.locator('#table-of-contents').evaluate((toc) => {
    toc.insertAdjacentHTML('afterend', '<hr><pre><code>tide</code></pre><table><tr><td>tide</td></tr></table>');
    return ['hr', 'pre', 'table'].map((tag) => {
      const { x, width, height } = toc.parentElement!.querySelector(`:scope > ${tag}`)!.getBoundingClientRect();
      return { x, width, height };
    });
  });
  const text = { x: 280 + 45, width: 980 - 2 * 45 };
  const [hr, pre, table] = boxes;
  expect(hr).toEqual({ ...text, height: 4 });
  expect(pre).toMatchObject(text);
  expect(table.x).toBe(text.x);
});

test.describe('without JS', () => {
  test.use({ javaScriptEnabled: false });

  test('the sidebar has the same layout', async ({ page, openSample }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openSample('toc');
    expect(await columns(page)).toEqual({
      toc: { x: 20, width: 260 },
      content: { x: 280, width: 980 },
      footer: { x: 280, width: 980 },
    });
    await expect(page.locator('#table-of-contents')).toHaveCSS('position', 'sticky');
  });

  test('a ToC link goes to its section', async ({ page, openSample }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await openSample('toc');
    const link = page.locator('#table-of-contents').getByRole('link', { name: 'Compost' });
    const target = (await link.getAttribute('href'))!;
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${target}$`));
    await expect(page.locator(target)).toBeInViewport();
    await expect(page.locator('#table-of-contents')).toBeInViewport();
  });
});

test('a printed page keeps the inline ToC', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.emulateMedia({ media: 'print' });
  await openSample('toc');
  await expect(page.locator('#table-of-contents')).toHaveCSS('position', 'static');
  const { toc, content } = await columns(page);
  expect(toc!.x).toBeGreaterThan(content!.x);
});

for (const viewport of [1011, 1012, 1240, 1280]) {
  test(`at ${viewport}px a page with toc:nil keeps the single centred column`, async ({ page, openSample }) => {
    await page.setViewportSize({ width: viewport, height: 800 });
    await openSample('toc-nil');
    const content = { x: (viewport - 980) / 2, width: 980 };
    const { toc, ...column } = await columns(page);
    expect(column).toEqual({ content, footer: content });
    // The only ToC is the one that a #+TOC: keyword puts in a section.
    await expect(page.locator('.outline-text-2 > #table-of-contents')).toHaveCount(1);
    expect(toc!.x).toBeGreaterThan(content.x);
  });
}

test('a ToC that a #+TOC: keyword puts in a section stays a plain list', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSample('toc-nil');
  const toc = page.locator('#table-of-contents');
  await expect(toc).toHaveCSS('position', 'static');
  await expect(toc.locator('ul').first()).toHaveCSS('list-style-type', 'disc');
  await expect(toc.locator('ul').first()).toHaveCSS('padding-left', '32px');
  await expect(toc.locator('a').first()).toHaveCSS('display', 'inline');
});

test('on a page with #+TOC: keywords too, only the setup file\'s ToC becomes the sidebar', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSample('toc-keyword');
  // Org gives each ToC its own id, and the keywords' ToCs take
  // table-of-contents first. The setup file's ToC still comes first, right
  // after the title. One keyword's ToC is also a direct child of the content.
  const [main, ...keywords] = await page.locator('nav[role="doc-toc"]').all();
  expect(await main.getAttribute('id')).not.toBe('table-of-contents');
  expect(await main.evaluate((nav) => nav.previousElementSibling?.matches('#content > header'))).toBe(true);
  expect(await keywords[0].evaluate((nav) => nav.parentElement?.id)).toBe('content');
  expect(await keywords[1].evaluate((nav) => nav.parentElement?.matches('.outline-text-2'))).toBe(true);

  await expect(main).toHaveCSS('position', 'sticky');
  expect(await main.boundingBox()).toMatchObject({ x: 20, width: 260 });
  expect(await page.locator('#content').boundingBox()).toMatchObject({ x: 280, width: 980 });
  for (const keyword of keywords) {
    await expect(keyword).toHaveCSS('position', 'static');
    expect((await keyword.boundingBox())!.x).toBeGreaterThan(280);
    await expect(keyword.locator('ul').first()).toHaveCSS('list-style-type', 'disc');
    await expect(keyword.locator('a').first()).toHaveCSS('display', 'inline');
  }
});

// With toc:nil, a #+TOC: keyword before the first heading makes the page's
// first ToC, in the same markup as the setup file's, so it is the sidebar.
const keywordBeforeFirstHeading = [
  { viewport: 1280, sidebar: true, content: { x: 280, width: 980 } },
  { viewport: 1011, sidebar: false, content: { x: 15.5, width: 980 } },
  { viewport: 390, sidebar: false, content: { x: 0, width: 390 } },
];

for (const { viewport, sidebar, content } of keywordBeforeFirstHeading) {
  test(`at ${viewport}px a toc:nil page's #+TOC: keyword before the first heading is ${sidebar ? 'the sidebar' : 'inline'}`, async ({ page, openSample }) => {
    await page.setViewportSize({ width: viewport, height: 800 });
    await openSample('toc-nil-keyword');
    const toc = page.locator('nav[role="doc-toc"]');
    await expect(toc).toHaveCount(1);
    expect(await toc.evaluate((nav) => nav.parentElement?.id)).toBe('content');
    expect(await page.locator('#content').boundingBox()).toMatchObject(content);
    if (sidebar) {
      await expect(toc).toHaveCSS('position', 'sticky');
      expect(await toc.boundingBox()).toMatchObject({ x: 20, width: 260 });
    } else {
      await expect(toc).toHaveCSS('position', 'static');
      expect((await toc.boundingBox())!.x).toBeGreaterThan(content.x);
      await expect(toc.locator('ul').first()).toHaveCSS('list-style-type', 'disc');
    }
  });
}

for (const viewport of [1012, 1280]) {
  test(`at ${viewport}px a browser without :has() keeps the inline ToC`, async ({ page, openSample }) => {
    // Serve the built CSS with every :has() renamed to a pseudo-class that no
    // browser knows, which drops each rule that uses it, as a browser without
    // :has() does.
    const css = readFileSync(fileURLToPath(new URL('../dist/github.css', import.meta.url)), 'utf8');
    expect(css).toContain(':has(');
    await page.route(`${themePrefix}github.css`, (route) =>
      route.fulfill({ contentType: 'text/css', body: css.replaceAll(':has(', ':no-such-pseudo-class(') }),
    );
    await page.setViewportSize({ width: viewport, height: 800 });
    await openSample('toc');
    const { toc, content, footer } = await columns(page);
    expect(content).toEqual({ x: (viewport - 980) / 2, width: 980 });
    expect(footer).toEqual(content);
    expect(toc!.x).toBeGreaterThan(content!.x);
    await expect(page.locator('#table-of-contents')).toHaveCSS('position', 'static');
  });
}
