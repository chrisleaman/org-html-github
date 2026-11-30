// Code references (issue #15), checked on the coderefs sample page. A link to
// a labelled line of a block, [[(name)]], lights itself and its line while
// the pointer is over it or it has keyboard focus, and the line stays lit
// once the link is followed. Org's inline handlers, which call functions that
// github.setup leaves out, are gone.

import { type Page } from '@playwright/test';
import { expect, sampleOrigin, test } from './fixtures';

/** Every coderef link in samples/coderefs.org, by its text, and the id of the line it names. */
const links = [
  { text: 'read', line: 'coderef-read' },
  { text: 'the loop', line: 'coderef-loop' },
  { text: 'next tide', line: 'coderef-next tide' },
  { text: '1', line: 'coderef-days' },
  { text: '2', line: 'coderef-call' },
  { text: 'first line', line: 'coderef-high' },
];

/** What carries .code-highlighted: a line by its id, a link by its text. */
function highlighted(page: Page) {
  return page.evaluate(() => [...document.querySelectorAll('.code-highlighted')]
    .map((element) => (element instanceof HTMLAnchorElement ? `link ${element.textContent}` : element.id)));
}

/** The background colour of the line with this id, and the colour that the upstream variable names now. */
function lineColour(page: Page, id: string) {
  return page.evaluate((lineId) => {
    const probe = document.createElement('span');
    probe.style.backgroundColor = 'var(--bgColor-attention-muted)';
    document.querySelector('.markdown-body')!.append(probe);
    const expected = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { expected, actual: getComputedStyle(document.getElementById(lineId)!).backgroundColor };
  }, id);
}

function coderef(page: Page, text: string) {
  return page.locator('a.coderef').getByText(text, { exact: true });
}

test('the sample page has every kind of link, each naming a line on the page', async ({ page, openSample }) => {
  await openSample('coderefs');
  const found = await page.locator('a.coderef').evaluateAll((elements) => elements.map((link) => ({
    text: link.textContent,
    line: document.getElementById(link.getAttribute('href')!.slice(1))?.id,
  })));
  expect(found).toEqual(links);
  // Line numbers in place of labels, from -r, and a line of an example block.
  await expect(page.locator('pre.src-sh .coderef-off')).toHaveCount(2);
  await expect(page.locator('pre.example .coderef-off')).toHaveCount(1);
});

test('no link keeps Org\'s inline handlers', async ({ page, openSample }) => {
  await openSample('coderefs');
  await expect(page.locator('a.coderef')).toHaveCount(links.length);
  await expect(page.locator('a.coderef[onmouseover], a.coderef[onmouseout]')).toHaveCount(0);
});

test('pointing at each link throws nothing, and lights the link and its line until the pointer leaves', async ({ page, openSample }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await openSample('coderefs');
  for (const { text, line } of links) {
    await coderef(page, text).hover();
    expect((await highlighted(page)).sort(), text).toEqual([`link ${text}`, line].sort());
    await page.mouse.move(0, 0);
    expect(await highlighted(page), text).toEqual([]);
  }
  expect(errors).toEqual([]);
});

test('Tab to a link lights it and its line, and the next Tab moves the light on', async ({ page, openSample }) => {
  await openSample('coderefs');
  for (const { text, line } of links) {
    await page.keyboard.press('Tab');
    await expect(coderef(page, text)).toBeFocused();
    expect((await highlighted(page)).sort(), text).toEqual([`link ${text}`, line].sort());
  }
});

test('a click lights nothing by focus, but its line stays lit as the target', async ({ page, openSample }) => {
  await openSample('coderefs');
  for (const { text, line } of links) {
    await coderef(page, text).click();
    await page.mouse.move(0, 0);
    expect(await highlighted(page), text).toEqual([]);
    expect(await page.evaluate(() => document.querySelector(':target')?.id), text).toBe(line);
    const { expected, actual } = await lineColour(page, line);
    expect(actual, text).toBe(expected);
  }
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`in ${colorScheme} mode the link and its line take the upstream attention colour`, async ({ page, openSample }) => {
    await page.emulateMedia({ colorScheme });
    await openSample('coderefs');
    const at = await lineColour(page, 'coderef-loop');
    expect(at.actual, 'a line at rest has no colour of its own').toBe('rgba(0, 0, 0, 0)');

    await coderef(page, 'the loop').hover();
    const lit = await lineColour(page, 'coderef-loop');
    expect(lit.actual).toBe(lit.expected);
    expect(await coderef(page, 'the loop').evaluate((link) => getComputedStyle(link).backgroundColor)).toBe(lit.expected);
    expect(lit.expected, 'the variable is defined').not.toBe('rgba(0, 0, 0, 0)');
  });

  test(`in ${colorScheme} mode a lit link and line match their baseline`, async ({ page, openSample }) => {
    await page.emulateMedia({ colorScheme });
    await openSample('coderefs');
    await coderef(page, 'the loop').hover();
    await expect(page.locator('.outline-2').first()).toHaveScreenshot(`lit-${colorScheme}.png`);
  });
}

test('the colour changes with light and dark mode', async ({ page, openSample }) => {
  await openSample('coderefs');
  await coderef(page, 'the loop').hover();
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await lineColour(page, 'coderef-loop');
  await page.emulateMedia({ colorScheme: 'dark' });
  const dark = await lineColour(page, 'coderef-loop');
  expect(light.actual).not.toBe(dark.actual);
});

test.describe('without JS', () => {
  test.use({ javaScriptEnabled: false });

  test('a page opened at a line\'s address lights that line', async ({ page }) => {
    for (const { text, line } of links) {
      await page.goto(`${sampleOrigin}coderefs.html#${encodeURIComponent(line)}`);
      expect(await page.evaluate(() => document.querySelector(':target')?.id), text).toBe(line);
      const { expected, actual } = await lineColour(page, line);
      expect(actual, text).toBe(expected);
    }
  });
});
