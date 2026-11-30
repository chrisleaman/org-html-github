// Baseline styling: everything ox-html exports that markdown never does looks
// at home beside the upstream CSS, checked on the baseline sample page. Its
// colours all come from upstream CSS variables (tests/colours.spec.ts), and
// the page shows each of them, so that a renamed variable changes the
// screenshots (Risks: silent upstream renames).

import type { Locator, Page } from '@playwright/test';
import { colourVariables, parseRules, readPartial } from './css';
import { expect, test } from './fixtures';

test.beforeEach(async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openSample('baseline');
});

/** The colour an upstream variable resolves to inside .markdown-body, written as getComputedStyle writes colours. */
function upstreamColour(page: Page, variable: string) {
  return page.locator('.markdown-body').evaluate((content, name) => {
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    content.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, variable);
}

function css(locator: Locator, property: string, pseudoElement?: string) {
  return locator.evaluate(
    (element, [name, pseudo]) => getComputedStyle(element, pseudo).getPropertyValue(name),
    [property, pseudoElement] as const,
  );
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error(`${locator} has no box`);
  return found;
}

test('every colour that org-baseline.css sets is on the page, so the screenshots show it', async ({ page }) => {
  const coloured = (await parseRules(page, readPartial('org-baseline.css')))
    .filter(({ declarations }) => declarations.some(({ value }) => colourVariables(value).length > 0));
  expect(coloured.length).toBeGreaterThan(0);
  // A colour in an at-rule, such as @page, applies to no element on screen.
  const inAtRules = coloured.flatMap(({ atRule }) => (atRule ? [atRule] : []));
  const missing = await page.evaluate((selectors) => selectors.filter((selector) => {
    // querySelectorAll cannot take a pseudo-element, so look for its element.
    const elements = [...document.querySelectorAll(selector.replace(/::[\w-]+/g, ''))];
    return !elements.some((element) => element.checkVisibility() && element.getClientRects().length > 0);
  }), coloured.flatMap(({ selectors }) => selectors));
  expect([...inAtRules, ...missing], 'colours that no visible element on the page shows').toEqual([]);
});

test.describe('title and subtitle', () => {
  test('the title starts at the top of the content, like the first heading of a README', async ({ page }) => {
    const content = await box(page.locator('#content'));
    const title = await box(page.locator('h1.title'));
    expect(title.y).toBe(content.y + 45);
  });

  test('the subtitle sits under the title in the muted colour, and the title\'s rule moves under it', async ({ page }) => {
    const title = page.locator('h1.title');
    const subtitle = page.locator('.subtitle');
    expect(await css(title, 'border-bottom-style')).toBe('none');
    expect(await css(subtitle, 'border-bottom-style')).toBe('solid');
    expect(await css(subtitle, 'border-bottom-width')).toBe('1px');
    expect(await css(subtitle, 'border-bottom-color')).toBe(await upstreamColour(page, '--borderColor-muted'));
    expect(await css(subtitle, 'color')).toBe(await upstreamColour(page, '--fgColor-muted'));
    expect(Number.parseFloat(await css(subtitle, 'font-size'))).toBeGreaterThan(16);
    expect((await box(subtitle)).y).toBeGreaterThanOrEqual((await box(title)).y + (await box(title)).height);
  });
});

test.describe('captions', () => {
  const captions = ['figcaption', 'table > caption', 'label.org-src-name'];
  const numbers = ['.figure-number', '.table-number', '.listing-number'];

  for (const selector of captions) {
    test(`${selector} is muted and smaller than the text`, async ({ page }) => {
      const caption = page.locator(selector);
      expect(await css(caption, 'color')).toBe(await upstreamColour(page, '--fgColor-muted'));
      expect(await css(caption, 'font-size')).toBe('14px');
    });
  }

  for (const selector of numbers) {
    test(`${selector} is semibold in the text colour`, async ({ page }) => {
      const number = page.locator(selector);
      expect(await css(number, 'color')).toBe(await upstreamColour(page, '--fgColor-default'));
      expect(await css(number, 'font-weight')).toBe('600');
    });
  }

  test('a table caption sits above its table, flush with its left edge', async ({ page }) => {
    const caption = await box(page.locator('table > caption'));
    const table = await box(page.locator('table'));
    const header = await box(page.locator('table > thead'));
    expect(caption.x).toBe(table.x);
    expect(await css(page.locator('table > caption'), 'text-align')).toBe('start');
    expect(caption.y + caption.height).toBeLessThanOrEqual(header.y);
  });

  test('a listing caption sits above its code block', async ({ page }) => {
    const caption = await box(page.locator('label.org-src-name'));
    const code = await box(page.locator('pre.src-text'));
    expect(caption.x).toBe(code.x);
    expect(caption.y + caption.height).toBeLessThanOrEqual(code.y);
  });

  test('a figure caption sits under its image', async ({ page }) => {
    const image = await box(page.locator('figure > img'));
    const caption = await box(page.locator('figcaption'));
    expect(caption.x).toBe(image.x);
    expect(caption.y).toBeGreaterThanOrEqual(image.y + image.height);
  });
});

test.describe('figures and images', () => {
  test('a figure lines up with the text, as an image does in a README', async ({ page }) => {
    const figure = await box(page.locator('figure'));
    const paragraph = await box(page.locator('#content > p').first());
    expect(figure.x).toBe(paragraph.x);
    expect(await css(page.locator('figure'), 'margin-bottom')).toBe('16px');
  });

  test('an image in a line of text stays in that line', async ({ page }) => {
    const image = page.locator('p > img.org-svg');
    expect(await css(image, 'display')).toBe('inline');
    const line = await box(image.locator('xpath=..'));
    const icon = await box(image);
    expect(icon.y).toBeGreaterThanOrEqual(line.y);
    expect(icon.height).toBeLessThan(line.height);
  });
});

test('table cells align as the Org table says, header cells too', async ({ page }) => {
  const alignments = await page.locator('table th, table td').evaluateAll((cells) => cells.map((cell) => ({
    org: cell.className.replace('org-', ''),
    css: getComputedStyle(cell).textAlign,
  })));
  expect(new Set(alignments.map(({ org }) => org))).toEqual(new Set(['left', 'right', 'center']));
  for (const { org, css: textAlign } of alignments) expect(textAlign).toBe(org);
});

test('a heavier rule separates a table\'s row groups, and none sits above the first group', async ({ page }) => {
  // Each horizontal rule inside an Org table starts a new <tbody>.
  const groups = page.locator('table tbody');
  await expect(groups).toHaveCount(2);
  expect(await css(groups.first(), 'border-top-style')).toBe('none');
  const second = groups.nth(1);
  expect(await css(second, 'border-top-style')).toBe('solid');
  expect(await css(second, 'border-top-width')).toBe('2px');
  expect(await css(second, 'border-top-color')).toBe(await upstreamColour(page, '--borderColor-default'));
});

test('a level-6 heading, exported as an h7, is a block that looks like the h6 above it', async ({ page }) => {
  // ox-html starts at <h2> and H:6 keeps six levels as headings, so the
  // sixth is an <h7>, an element that HTML does not have.
  const h7 = page.locator('h7', { hasText: 'Level six' });
  await expect(h7).toHaveCount(1);
  expect(await css(h7, 'display')).toBe('block');
  const h6 = page.locator('h6', { hasText: 'Level five' });
  for (const property of ['font-size', 'font-weight', 'line-height', 'color', 'margin-top', 'margin-bottom']) {
    expect(await css(h7, property), property).toBe(await css(h6, property));
  }
  expect(await css(h7, 'color')).toBe(await upstreamColour(page, '--fgColor-muted'));
});

test.describe('blocks', () => {
  test('an example block looks like a source block', async ({ page }) => {
    const example = page.locator('pre.example');
    expect(await css(example, 'background-color')).toBe(await css(page.locator('pre.src'), 'background-color'));
    expect(await css(example, 'font-family')).toBe(await css(page.locator('pre.src'), 'font-family'));
  });

  test('a quote block has the upstream bar on its left', async ({ page }) => {
    const quote = page.locator('blockquote');
    expect(await css(quote, 'border-left-color')).toBe(await upstreamColour(page, '--borderColor-default'));
  });

  test('a verse block is set in from the text, in italics, and keeps its lines', async ({ page }) => {
    const verse = page.locator('p.verse');
    const paragraph = await box(page.locator('#content > p').first());
    const text = await verse.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect().left;
    });
    expect(text).toBeGreaterThan(paragraph.x);
    expect(await css(verse, 'font-style')).toBe('italic');
    await expect(verse.locator('br')).toHaveCount(4);
  });

  test('a center block centres its text', async ({ page }) => {
    expect(await css(page.locator('div.org-center'), 'text-align')).toBe('center');
  });
});

test.describe('inline markup', () => {
  test('underlined text is underlined', async ({ page }) => {
    expect(await css(page.locator('.underline'), 'text-decoration-line')).toBe('underline');
  });

  test('a link target adds nothing to the text, and a link to it looks like any other link', async ({ page }) => {
    const target = page.locator('#content p a[id]:not([href])');
    await expect(target).toHaveText('');
    const link = page.getByRole('link', { name: 'that target' });
    expect(await link.getAttribute('href')).toBe(`#${await target.getAttribute('id')}`);
    expect(await css(link, 'color')).toBe(await upstreamColour(page, '--fgColor-accent'));
  });
});

test.describe('code line numbers', () => {
  test('line numbers are muted', async ({ page }) => {
    const numbers = page.locator('.linenr');
    await expect(numbers).toHaveCount(4);
    expect(await css(numbers.first(), 'color')).toBe(await upstreamColour(page, '--fgColor-muted'));
  });

  test('a selection of the code leaves the line numbers out', async ({ page }) => {
    const selected = await page.locator('pre.src-text').evaluate((pre) => {
      const range = document.createRange();
      range.selectNodeContents(pre);
      const selection = window.getSelection()!;
      selection.removeAllRanges();
      selection.addRange(range);
      return selection.toString();
    });
    expect(selected.split('\n')[0]).toBe('A  2.4  sand');
  });
});

test.describe('footnotes', () => {
  test('the footnotes sit under a rule, small and muted, as on GitHub', async ({ page }) => {
    const footnotes = page.locator('#footnotes');
    expect(await css(footnotes, 'border-top-style')).toBe('solid');
    expect(await css(footnotes, 'border-top-width')).toBe('1px');
    expect(await css(footnotes, 'border-top-color')).toBe(await upstreamColour(page, '--borderColor-default'));
    expect(await css(footnotes, 'font-size')).toBe('12px');
    expect(await css(footnotes, 'color')).toBe(await upstreamColour(page, '--fgColor-muted'));
  });

  test('the Footnotes heading is hidden on screen, as on GitHub, but screen readers still find it', async ({ page }) => {
    const heading = page.getByRole('heading', { name: 'Footnotes:' });
    await expect(heading).toHaveCount(1);
    const { width, height } = await box(heading);
    expect(width).toBeLessThanOrEqual(1);
    expect(height).toBeLessThanOrEqual(1);
  });

  test('a footnote reference shows its number in brackets, as on GitHub', async ({ page }) => {
    const reference = page.locator('a.footref').first();
    expect(await css(reference, 'content', '::before')).toBe('"["');
    expect(await css(reference, 'content', '::after')).toBe('"]"');
  });

  test('a footnote\'s paragraphs line up beside its number', async ({ page }) => {
    const footnote = page.locator('.footdef').nth(1);
    const number = await box(footnote.locator('.footnum'));
    const [first, second] = await footnote.locator('p.footpara').evaluateAll((paragraphs) =>
      paragraphs.map((paragraph) => paragraph.getBoundingClientRect().toJSON()));
    expect(first.left).toBeGreaterThan(number.x + number.width);
    expect(second.left).toBe(first.left);
    expect(second.top).toBeGreaterThan(first.bottom);
    expect(Math.abs(first.top - number.y)).toBeLessThan(number.height);
  });
});

test.describe('the preamble, the footer and the up and home links', () => {
  // They sit outside #content, where the upstream variables do not reach, so
  // they take no colour of their own. They follow the light or dark setting
  // through the browser's own text colour, and the footer and the links fade it.

  for (const selector of ['#preamble', '#postamble', '#org-div-home-and-up']) {
    test(`${selector} is in the content's font`, async ({ page }) => {
      expect(await css(page.locator(selector), 'font-family')).toBe(await css(page.locator('#content'), 'font-family'));
    });
  }

  test('the footer is small and quiet', async ({ page }) => {
    const footer = page.locator('#postamble');
    expect(await css(footer, 'font-size')).toBe('12px');
    expect(Number(await css(footer, 'opacity'))).toBeLessThan(1);
    expect(await css(footer.locator('p').first(), 'margin-top')).toBe('0px');
  });

  test('the footer hides Org\'s Validate link, which GitHub has nothing like', async ({ page }) => {
    const validate = page.locator('#postamble .validation');
    await expect(validate, 'Org still exports the link').toHaveCount(1);
    await expect(validate).toBeHidden();
    await expect(page.locator('#postamble .creator')).toBeVisible();
  });

  test('links in the footer and the up and home links take the text colour', async ({ page }) => {
    for (const container of ['#postamble', '#org-div-home-and-up']) {
      const text = await css(page.locator(container), 'color');
      const links = await page.locator(`${container} a`).evaluateAll((elements) =>
        elements.map((element) => getComputedStyle(element).color));
      expect(links.length).toBeGreaterThan(0);
      for (const colour of links) expect(colour, `a link in ${container}`).toBe(text);
    }
  });

  for (const width of [1280, 390]) {
    test(`at ${width}px the preamble and the up and home links sit in the content column, the links at its right edge`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      const column = (selector: string) => page.locator(selector).evaluate((element) => {
        const { left, width: boxWidth } = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        return { left, width: boxWidth, paddingLeft: style.paddingLeft, paddingRight: style.paddingRight };
      });
      expect(await column('#preamble')).toEqual(await column('#content'));
      expect(await column('#org-div-home-and-up')).toEqual(await column('#content'));
      const links = page.locator('#org-div-home-and-up');
      expect(await css(links, 'text-align')).toBe('right');
      expect(await css(links, 'font-size')).toBe('12px');
    });
  }
});
