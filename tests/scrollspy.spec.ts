// The section highlight in the sidebar ToC (decisions 5 and 8). src/js/toc.js
// marks the sidebar's link to the section on screen with
// aria-current="location", and org-toc.css draws that link and its parents'
// links as highlighted. The sidebar scrolls itself to keep the highlighted
// link in view. Without JS, the ToC is plain links.
//
// samples/scrollspy.org holds the edge cases that decision 8 lists: headings
// deeper than toc:3, an image that changes the height of the page when it
// loads, a run of very short sections, and short last sections followed by
// footnotes. samples/toc.org has a ToC taller than the screen.

import type { Page } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import { expect, sampleOrigin, test } from './fixtures';

/** The sidebar ToC, found by its place as org-toc.css finds it. */
const sidebar = '.markdown-body > nav[role="doc-toc"]:first-of-type';

test.use({ viewport: { width: 1280, height: 800 } });

/** Waits two frames, so that the page has handled its latest scroll and layout. */
function settle(page: Page) {
  return page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

/**
 * The text of the highlighted ToC link, or null when no link is highlighted.
 * Throws when more than one element on the page is marked, or one outside
 * the sidebar is.
 */
function highlighted(page: Page) {
  return page.evaluate((sidebar) => {
    const marked = [...document.querySelectorAll('[aria-current]')];
    if (marked.length > 1) throw new Error(`${marked.length} elements are marked as current`);
    if (marked[0] && !marked[0].matches(`${sidebar} a`)) throw new Error('An element outside the sidebar is marked as current');
    return marked[0]?.textContent ?? null;
  }, sidebar);
}

/** The text of each sidebar link that is drawn semibold: the highlighted link and its parents. */
function semiboldLinks(page: Page) {
  return page.locator(`${sidebar} a`).evaluateAll((links) =>
    links.filter((link) => getComputedStyle(link).fontWeight === '600').map((link) => link.textContent),
  );
}

/**
 * Scrolls the page at once so that the heading with this text sits `offset`
 * pixels below the top of the screen, and waits for the page to handle it.
 * Without JS, no frame callback runs, so pass `settled: false`.
 */
async function scrollHeadingTo(page: Page, text: string, offset = 0, { settled = true } = {}) {
  await page.evaluate(
    ([text, offset]) => {
      const heading = [...document.querySelectorAll('#content :is(h2, h3, h4, h5, h6, h7)')].find((h) => h.textContent === text);
      if (!heading) throw new Error(`No heading reads ${text}`);
      window.scrollBy({ top: Math.round(heading.getBoundingClientRect().top - offset), behavior: 'instant' });
    },
    [text, offset] as const,
  );
  if (settled) await settle(page);
}

/** The distance from the top of the screen to the top of the heading with this text. */
function headingTop(page: Page, text: string) {
  return page.evaluate((text) => {
    const heading = [...document.querySelectorAll('#content :is(h2, h3, h4, h5, h6, h7)')].find((h) => h.textContent === text);
    if (!heading) throw new Error(`No heading reads ${text}`);
    return heading.getBoundingClientRect().top;
  }, text);
}

/**
 * Scrolls the page from `from` to `to` in steps of `step` pixels, and returns
 * the highlighted link after each step, with repeats in a row dropped.
 */
function highlightsWhileScrolling(page: Page, from: number, to: number, step = 10) {
  return page.evaluate(
    async ([sidebar, from, to, step]) => {
      const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
      const seen: (string | null)[] = [];
      for (let y = from; ; y = Math.min(y + step, to)) {
        window.scrollTo({ top: y, behavior: 'instant' });
        await frame();
        await frame();
        const text = document.querySelector(`${sidebar} a[aria-current]`)?.textContent ?? null;
        if (seen.length === 0 || seen.at(-1) !== text) seen.push(text);
        if (y >= to) return seen;
      }
    },
    [sidebar, from, to, step] as const,
  );
}

// Near the bottom of the page the highlight runs ahead of the top of the
// screen, so that the last sections get their turn. The tests that put a
// heading at the top of the screen use headings well before that stretch.

test('the highlight follows the section on screen, and the parents of its link are highlighted too', async ({ page, openSample }) => {
  await openSample('scrollspy');
  const steps = [
    { heading: 'Mill Lane halt', trail: ['The line', 'The route', 'Mill Lane halt'] },
    { heading: 'Carriages', trail: ['The line', 'Rolling stock', 'Carriages'] },
    { heading: 'Volunteering', trail: ['Volunteering'] },
    { heading: 'Rosters', trail: ['Volunteering', 'Signing on', 'Rosters'] },
    { heading: 'Roles', trail: ['Volunteering', 'Roles'] },
    // Back up the page.
    { heading: 'The route', trail: ['The line', 'The route'] },
  ];
  for (const { heading, trail } of steps) {
    await scrollHeadingTo(page, heading);
    expect(await highlighted(page), `with ${heading} at the top`).toBe(heading);
    expect(await semiboldLinks(page), `with ${heading} at the top`).toEqual(trail);
  }
});

test('a section stays highlighted while its heading is above the screen, until the next heading nears the top', async ({ page, openSample }) => {
  await openSample('scrollspy');
  await scrollHeadingTo(page, 'Training days', -100);
  expect(await headingTop(page, 'Rosters')).toBeGreaterThan(300);
  expect(await highlighted(page)).toBe('Training days');
});

test('a heading that reaches the upper part of the screen takes the highlight, before it reaches the top', async ({ page, openSample }) => {
  await openSample('scrollspy');
  await scrollHeadingTo(page, 'Rosters', 120);
  expect(await headingTop(page, 'Training days')).toBeLessThan(0);
  expect(await highlighted(page)).toBe('Rosters');
  await scrollHeadingTo(page, 'Rosters', 500);
  expect(await highlighted(page)).toBe('Training days');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`in ${colorScheme} mode the highlighted link has a background and an accent bar, and its parents are semibold`, async ({ page, openSample }) => {
    await page.emulateMedia({ colorScheme });
    await openSample('scrollspy');
    await scrollHeadingTo(page, 'Mill Lane halt');
    const styles = await page.locator(sidebar).evaluate((nav) => {
      const look = (text: string) => {
        const link = [...nav.querySelectorAll('a')].find((a) => a.textContent === text)!;
        const bar = getComputedStyle(link, '::before');
        return {
          weight: getComputedStyle(link).fontWeight,
          background: getComputedStyle(link).backgroundColor,
          bar: bar.content === 'none' ? null : { colour: bar.backgroundColor, width: bar.width },
        };
      };
      // The colour of an upstream variable, as the browser computes it here.
      const colour = (name: string) => {
        const probe = document.createElement('span');
        probe.style.backgroundColor = `var(${name})`;
        nav.append(probe);
        const value = getComputedStyle(probe).backgroundColor;
        probe.remove();
        return value;
      };
      return {
        active: look('Mill Lane halt'),
        parents: [look('The line'), look('The route')],
        others: [look('Fernhollow station'), look('Copse End'), look('Volunteering')],
        muted: colour('--bgColor-neutral-muted'),
        accent: colour('--borderColor-accent-emphasis'),
      };
    });
    const none = 'rgba(0, 0, 0, 0)';
    expect(styles.active).toEqual({ weight: '600', background: styles.muted, bar: { colour: styles.accent, width: '4px' } });
    for (const parent of styles.parents) expect(parent).toEqual({ weight: '600', background: none, bar: null });
    for (const other of styles.others) expect(other).toEqual({ weight: '400', background: none, bar: null });
  });
}

test('a heading deeper than the ToC highlights its nearest listed ancestor', async ({ page, openSample }) => {
  await openSample('scrollspy');
  const listed = await page.locator(`${sidebar} a`).allTextContents();
  for (const heading of ['The saddle tank', 'Boiler inspections']) {
    expect(listed).not.toContain(heading);
    await scrollHeadingTo(page, heading);
    expect(await highlighted(page), `with ${heading} at the top`).toBe('Locomotives');
    expect(await semiboldLinks(page)).toEqual(['The line', 'Rolling stock', 'Locomotives']);
  }
});

test('the last sections, which never reach the top, and then the footnotes take the highlight as the page reaches its bottom', async ({ page, openSample }) => {
  await openSample('scrollspy');
  const { max, height } = await page.evaluate(() => ({
    max: document.documentElement.scrollHeight - innerHeight,
    height: innerHeight,
  }));
  await page.evaluate((max) => window.scrollTo({ top: max, behavior: 'instant' }), max);
  await settle(page);

  // At the bottom of the page, the last listed headings are still below the
  // top of the screen, and the footnotes are on it.
  const tops = await page.locator(`${sidebar} a`).evaluateAll((links) =>
    links.map((link) => {
      const heading = document.getElementById(link.getAttribute('href')!.slice(1))!;
      return { text: heading.textContent, top: heading.getBoundingClientRect().top };
    }),
  );
  const unreachable = tops.filter(({ top }) => top > 0).map(({ text }) => text);
  const lastReachable = tops.filter(({ top }) => top <= 0).at(-1)!.text;
  expect(unreachable).toEqual(['Timetable', 'Fares', 'Before you go', 'Lost property', 'Contact']);
  await expect(page.locator('#footnotes')).toBeInViewport();

  // The footnotes are in no section that the ToC lists, so at the bottom no link is highlighted.
  expect(await highlighted(page)).toBeNull();

  // Scrolling down to the bottom, each last section takes its turn, in order,
  // and then the footnotes.
  const seen = await highlightsWhileScrolling(page, max - 2 * height, max);
  expect(seen.slice(-(unreachable.length + 2))).toEqual([lastReachable, ...unreachable, null]);
});

test('a run of very short sections, several on screen at once, each takes the highlight in turn', async ({ page, openSample }) => {
  await openSample('scrollspy');
  const short = ['Guard', 'Porter', 'Booking clerk', 'Signal box', 'Buffet'];
  await scrollHeadingTo(page, 'Guard');
  for (const heading of short) await expect(page.locator('#content h4', { hasText: heading })).toBeInViewport({ ratio: 1 });
  expect(await highlighted(page)).toBe('Guard');

  await scrollHeadingTo(page, 'Roles');
  const from = await page.evaluate(() => scrollY);
  const to = from + (await headingTop(page, 'Safety'));
  expect(await highlightsWhileScrolling(page, from, to)).toEqual(['Roles', ...short, 'Safety']);
});

/**
 * Opens samples/scrollspy.org with its image held back, so the page has not
 * loaded yet, and returns the function that lets the image load. The
 * deferred theme script has run by DOMContentLoaded.
 */
async function openScrollspyWithImageHeld(page: Page) {
  let letImageLoad!: () => void;
  const imageMayLoad = new Promise<void>((resolve) => (letImageLoad = resolve));
  await page.route(`${sampleOrigin}scrollspy-signal.svg`, async (route) => {
    await imageMayLoad;
    await route.fulfill({ path: fileURLToPath(new URL('../samples/scrollspy-signal.svg', import.meta.url)) });
  });
  await page.goto(`${sampleOrigin}scrollspy.html`, { waitUntil: 'domcontentloaded' });
  expect(await page.evaluate(() => document.readyState)).not.toBe('complete');
  return letImageLoad;
}

test('a section that moves when an image above it loads changes the highlight, with no scroll', async ({ page }) => {
  const letImageLoad = await openScrollspyWithImageHeld(page);
  const image = page.locator('img[src="scrollspy-signal.svg"]');
  const imageHeight = () => image.evaluate((img) => img.getBoundingClientRect().height);
  expect(await imageHeight()).toBe(0);

  // Rosters, right after the image, is in the upper part of the screen.
  await scrollHeadingTo(page, 'Rosters', 120);
  expect(await highlighted(page)).toBe('Rosters');
  const scrollY = await page.evaluate(() => window.scrollY);

  letImageLoad();
  await expect.poll(imageHeight).toBeGreaterThan(200);
  await settle(page);

  // The page did not scroll, but the image pushed Rosters down the screen.
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
  expect(await headingTop(page, 'Rosters')).toBeGreaterThan(300);
  expect(await highlighted(page)).toBe('Training days');
});

test('a clicked link holds the highlight still through a smooth scroll, until scrollend', async ({ page, openSample }) => {
  await openSample('scrollspy');
  await page.addStyleTag({ content: 'html { scroll-behavior: smooth; }' });
  expect(await highlighted(page)).not.toBe('Safety');

  // Record the highlight on every frame from the click until scrollend.
  const record = await page.evaluate(
    (sidebar) =>
      new Promise<{ highlights: (string | null)[]; positions: number[] }>((resolve) => {
        const highlights: (string | null)[] = [];
        const positions: number[] = [];
        let ended = false;
        addEventListener('scrollend', () => (ended = true), { once: true });
        const frame = () => {
          highlights.push(document.querySelector(`${sidebar} a[aria-current]`)?.textContent ?? null);
          positions.push(window.scrollY);
          if (ended) resolve({ highlights, positions });
          else requestAnimationFrame(frame);
        };
        [...document.querySelectorAll<HTMLElement>(`${sidebar} a`)].find((a) => a.textContent === 'Safety')!.click();
        requestAnimationFrame(frame);
      }),
    sidebar,
  );

  // The page scrolled smoothly past many sections, and the highlight held still.
  expect(new Set(record.positions).size).toBeGreaterThan(5);
  expect(new Set(record.highlights)).toEqual(new Set(['Safety']));
  expect(Math.abs(await headingTop(page, 'Safety'))).toBeLessThan(1);
  await expect(page).toHaveURL(/#org[0-9a-f]+$/);

  // After scrollend, the highlight follows the page again.
  await scrollHeadingTo(page, 'Carriages');
  expect(await highlighted(page)).toBe('Carriages');
});

test('a clicked link to a section that cannot reach the top keeps the highlight once the page stops', async ({ page, openSample }) => {
  await openSample('scrollspy');
  await page.locator(sidebar).getByRole('link', { name: 'Lost property' }).click();
  await expect(page).toHaveURL(/#lost-property$/);
  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(max);
  await settle(page);

  // The page is at its bottom, where the footnotes alone would leave no link highlighted.
  expect(await headingTop(page, 'Lost property')).toBeGreaterThan(100);
  expect(await highlighted(page)).toBe('Lost property');

  // Content that grows below the screen, with no scroll, leaves the highlight where the click put it.
  await page.locator('#content').evaluate((content) => content.insertAdjacentHTML('beforeend', '<div style="height: 300px"></div>'));
  await settle(page);
  expect(await highlighted(page)).toBe('Lost property');

  // The highlight follows the page again once it scrolls.
  await scrollHeadingTo(page, 'Rosters');
  expect(await highlighted(page)).toBe('Rosters');
});

test('a link clicked before the page has loaded lets go of the highlight when its scroll ends', async ({ page }) => {
  const letImageLoad = await openScrollspyWithImageHeld(page);
  // A click from script, so that no pointer event lets go of the highlight first.
  await page.evaluate(
    (sidebar) =>
      new Promise<void>((resolve) => {
        addEventListener('scrollend', () => resolve(), { once: true });
        [...document.querySelectorAll<HTMLElement>(`${sidebar} a`)].find((a) => a.textContent === 'Carriages')!.click();
      }),
    sidebar,
  );
  expect(await highlighted(page)).toBe('Carriages');

  // A scroll with no wheel, key or pointer, as when the reader drags the scrollbar.
  await scrollHeadingTo(page, 'Mill Lane halt');
  expect(await highlighted(page)).toBe('Mill Lane halt');
  letImageLoad();
});

test('Back and Forward to a #hash highlight its section', async ({ page, openSample }) => {
  await openSample('scrollspy');
  const toc = page.locator(sidebar);
  const max = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  const rostersOffset = async () => Math.abs(await headingTop(page, 'Rosters'));
  await toc.getByRole('link', { name: 'Lost property' }).click();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(max);
  await toc.getByRole('link', { name: 'Rosters' }).click();
  await expect.poll(rostersOffset).toBeLessThan(1);
  await settle(page);
  expect(await highlighted(page)).toBe('Rosters');

  // Back puts the page at its bottom again, where the footnotes alone would leave no link highlighted.
  await page.goBack();
  await expect(page).toHaveURL(/#lost-property$/);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(max);
  await settle(page);
  expect(await highlighted(page)).toBe('Lost property');

  await page.goForward();
  await expect(page).toHaveURL(/#org[0-9a-f]+$/);
  await expect.poll(rostersOffset).toBeLessThan(1);
  await settle(page);
  expect(await highlighted(page)).toBe('Rosters');

  // A scroll with no wheel, key or pointer moves the highlight again once
  // the scroll to the link has ended. That end can come a frame or two
  // later, so the scroll is tried again until it does.
  await expect.poll(async () => {
    await scrollHeadingTo(page, 'Carriages');
    return highlighted(page);
  }).toBe('Carriages');
});

test('a page reloaded at a #hash highlights the section at the scroll position the browser puts back', async ({ page }) => {
  await page.goto(`${sampleOrigin}scrollspy.html#lost-property`);
  await settle(page);
  expect(await highlighted(page)).toBe('Lost property');
  // Chrome's own scroll to the #hash can end a moment after the page loads,
  // and the highlight holds until it does, so the scroll is tried again
  // until the highlight follows it.
  await expect.poll(async () => {
    await scrollHeadingTo(page, 'Rosters');
    return highlighted(page);
  }).toBe('Rosters');

  // From the reload on, record each link as the script marks it. A later
  // scroll can put the end state right after a wrong mark, so the end state
  // alone would not show one.
  type Marks = { __marks: string[] };
  await page.addInitScript(() => {
    const marks: string[] = [];
    (window as unknown as Marks).__marks = marks;
    new MutationObserver((records) => {
      for (const { target } of records) {
        if (target instanceof Element && target.hasAttribute('aria-current')) marks.push(target.textContent ?? '');
      }
    }).observe(document, { subtree: true, attributeFilter: ['aria-current'] });
  });

  await page.reload();
  await expect.poll(async () => Math.abs(await headingTop(page, 'Rosters'))).toBeLessThan(1);
  await settle(page);
  expect(await highlighted(page)).toBe('Rosters');
  const marks = await page.evaluate(() => (window as unknown as Marks).__marks);
  expect(marks).toContain('Rosters');
  expect(marks).not.toContain('Lost property');
});

test('a click on a #link inside inline SVG raises no error', async ({ page, openSample }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSample('scrollspy');
  await page.locator('#content').evaluate((content) => {
    content.insertAdjacentHTML('beforeend', '<svg width="200" height="20"><a href="#lost-property"><text x="0" y="15">Lost property</text></a></svg>');
    content.querySelector('svg a text')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  });
  await settle(page);
  expect(errors).toEqual([]);
});

const hashes = [
  // The page opens at its bottom, where the footnotes alone would leave no link highlighted.
  { hash: 'lost-property', item: 'Lost property' },
  // A level-5 heading, which the ToC does not list.
  { hash: 'boiler-inspections', item: 'Locomotives' },
  // A footnote, which is in no listed section.
  { hash: 'fn.office', item: null },
];

for (const { hash, item } of hashes) {
  test(`a page opened at #${hash} highlights ${item ?? 'no link'}`, async ({ page }) => {
    await page.goto(`${sampleOrigin}scrollspy.html#${hash}`);
    await settle(page);
    await expect(page.locator(`[id="${hash}"]`)).toBeInViewport();
    expect(await highlighted(page)).toBe(item);
  });
}

test('the sidebar scrolls itself to keep the highlighted link in view, and never moves the page', async ({ page, openSample }) => {
  await openSample('toc');
  const nav = page.locator(sidebar);
  const sidebarScroll = () => nav.evaluate((element) => element.scrollTop);

  // Birds is the 27th of the ToC's 44 links, below the bottom of the sidebar
  // until the sidebar scrolls.
  await scrollHeadingTo(page, 'Birds');
  const pageScroll = await page.evaluate(() => window.scrollY);
  expect(await highlighted(page)).toBe('Birds');
  await expect(nav.getByRole('link', { name: 'Birds', exact: true })).toBeInViewport({ ratio: 1 });
  expect(await sidebarScroll()).toBeGreaterThan(0);
  // Only the sidebar scrolled, not the page.
  expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);

  // Back up the page, the sidebar scrolls back to its top.
  await scrollHeadingTo(page, 'About the site');
  expect(await highlighted(page)).toBe('About the site');
  await expect(nav.getByRole('link', { name: 'About the site', exact: true })).toBeInViewport({ ratio: 1 });
  expect(await sidebarScroll()).toBe(0);

  // At the bottom of the page, the last link shows.
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await settle(page);
  expect(await highlighted(page)).toBe('Leaving your plot');
  await expect(nav.getByRole('link', { name: 'Leaving your plot', exact: true })).toBeInViewport({ ratio: 1 });
});

test('a window widened past 1012px shows the highlighted link in the new sidebar', async ({ page, openSample }) => {
  // At 900px the ToC is inline, so the highlighted last link scrolls nothing into view.
  await page.setViewportSize({ width: 900, height: 800 });
  await openSample('toc');
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await settle(page);
  expect(await highlighted(page)).toBe('Leaving your plot');

  // The same link stays highlighted, and the sidebar scrolls to show it.
  await page.setViewportSize({ width: 1280, height: 800 });
  await settle(page);
  await expect(page.locator(sidebar)).toHaveCSS('position', 'sticky');
  expect(await highlighted(page)).toBe('Leaving your plot');
  await expect(page.locator(sidebar).getByRole('link', { name: 'Leaving your plot', exact: true })).toBeInViewport({ ratio: 1 });
});

test('the sidebar stays where the reader scrolled it while the highlight stays on one link', async ({ page, openSample }) => {
  await openSample('toc');
  const nav = page.locator(sidebar);
  await scrollHeadingTo(page, 'Compost');
  expect(await highlighted(page)).toBe('Compost');

  // The reader scrolls the sidebar to its end, away from the highlighted link.
  const end = await nav.evaluate((element) => {
    element.scrollTo({ top: element.scrollHeight, behavior: 'instant' });
    return element.scrollTop;
  });
  await scrollHeadingTo(page, 'Compost', 20);
  expect(await highlighted(page)).toBe('Compost');
  expect(await nav.evaluate((element) => element.scrollTop)).toBe(end);
});

test('only the sidebar ToC is highlighted on a page that also has #+TOC: keywords', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 400 });
  await openSample('toc-keyword');
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await settle(page);
  // highlighted() also checks that the keyword's ToC does not mark its own
  // link to the same heading.
  expect(await highlighted(page)).toBe('Winter concert');
  expect(await page.locator(`${sidebar} [aria-current]`).getAttribute('href')).toBe(
    await page.locator('nav#table-of-contents-1 a', { hasText: 'Winter concert' }).getAttribute('href'),
  );
});

test('a page without a sidebar ToC runs the script without errors and highlights nothing', async ({ page, openSample }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSample('toc-nil');
  await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }));
  await settle(page);
  expect(await page.locator('[aria-current]').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('on a narrow screen the inline ToC shows no highlight, and the page never moves', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openSample('scrollspy');
  for (const heading of ['Carriages', 'Rosters', 'Guard']) {
    await scrollHeadingTo(page, heading);
    const pageScroll = await page.evaluate(() => window.scrollY);
    await settle(page);
    expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
    expect(await semiboldLinks(page)).toEqual([]);
    await expect(page.locator(`${sidebar} [aria-current]`)).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  }
});

test.describe('without JS', () => {
  test.use({ javaScriptEnabled: false });

  test('no link is highlighted, and each ToC link goes to its section', async ({ page, openSample }) => {
    await openSample('scrollspy');
    await scrollHeadingTo(page, 'Carriages', 0, { settled: false });
    expect(await page.locator('[aria-current]').count()).toBe(0);
    expect(await semiboldLinks(page)).toEqual([]);

    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    const link = page.locator(sidebar).getByRole('link', { name: 'Rosters' });
    const target = (await link.getAttribute('href'))!;
    await link.click();
    await expect(page).toHaveURL(new RegExp(`${target}$`));
    await expect(page.locator(target)).toBeInViewport();
  });
});
