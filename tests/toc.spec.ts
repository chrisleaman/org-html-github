// The table of contents (decisions 5 and 10, Routine choices Q17). From
// 1012px wide, ox-html's own #table-of-contents becomes the sidebar ToC: a
// sticky 260px column left of the content, the pair of columns centred
// together. Below 1012px it is the inline ToC, open between the title and
// the content, where ox-html puts it. CSS does all of this, so the ToC works
// without JS.
//
// samples/toc.org is long enough that its ToC is taller than the screen, and
// samples/toc-nil.org turns the ToC off.

import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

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
    expect(await columns(page)).toEqual({ toc: null, content, footer: content });
  });
}
