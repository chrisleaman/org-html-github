// Labels (Routine choices, Q3): TODO keywords, priorities and tags look like
// GitHub's rounded labels, and timestamps are muted. A label has the size and
// shape of GitHub's Label component, with its text and border in one upstream
// colour pair. The labels sample page holds each kind, in its headings and in
// its table of contents.
//
// Labels are CSS only, so the theme's JS is off for every test here.

import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';

test.use({ javaScriptEnabled: false });

/** Each kind of label, the elements that ox-html exports for it, and its upstream colours. */
const kinds = [
  {
    name: 'a TODO keyword',
    // TODO, and NEXT, a custom keyword before the | in the page's #+TODO line.
    selector: 'span.todo',
    keywords: ['TODO', 'NEXT'],
    text: '--fgColor-success',
    border: '--borderColor-success-emphasis',
  },
  {
    name: 'a done keyword',
    // DONE, and CANCELLED, a custom keyword after the | in the page's #+TODO line.
    selector: 'span.done',
    keywords: ['DONE', 'CANCELLED'],
    text: '--fgColor-done',
    border: '--borderColor-done-emphasis',
  },
  {
    name: 'a priority',
    selector: 'span.priority',
    keywords: ['[A]', '[B]', '[C]'],
    text: '--fgColor-attention',
    border: '--borderColor-attention-emphasis',
  },
  {
    name: 'a tag',
    selector: 'span.tag > span',
    keywords: ['safety', 'steel', 'paint', 'drainage'],
    text: '--fgColor-accent',
    border: '--borderColor-accent-emphasis',
  },
];

/**
 * Resolves upstream colour variables to the colours the browser computes for
 * them inside the content. Fails when a variable has no value, because a
 * colour that falls back to the text colour would otherwise pass unnoticed.
 */
async function upstreamColours(page: Page, names: string[]) {
  const colours = await page.locator('.markdown-body').evaluate((content, names) => names.map((name) => {
    if (getComputedStyle(content).getPropertyValue(name).trim() === '') return undefined;
    const probe = document.createElement('span');
    probe.style.color = `var(${name})`;
    content.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }), names);
  for (const [index, colour] of colours.entries()) {
    expect(colour, `${names[index]} has a value`).toBeDefined();
  }
  return colours as string[];
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const kind of kinds) {
      test(`${kind.name} is a rounded label in ${kind.text} and ${kind.border}`, async ({ page, openSample }) => {
        await openSample('labels');
        const [text, border] = await upstreamColours(page, [kind.text, kind.border]);
        const labels = await page.locator(`#content ${kind.selector}`).evaluateAll((elements) => elements.map((element) => {
          const style = getComputedStyle(element);
          const { height } = element.getBoundingClientRect();
          return {
            keyword: element.textContent,
            where: element.closest('#table-of-contents') ? 'table of contents' : 'heading',
            display: style.display,
            fontSize: style.fontSize,
            fontWeight: style.fontWeight,
            lineHeight: style.lineHeight,
            padding: style.padding,
            whiteSpace: style.whiteSpace,
            border: `${style.borderTopWidth} ${style.borderTopStyle} ${style.borderTopColor}`,
            borders: new Set([style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor]).size,
            pill: parseFloat(style.borderTopLeftRadius) >= height / 2 && parseFloat(style.borderBottomRightRadius) >= height / 2,
            color: style.color,
            underline: style.textDecorationLine,
          };
        }));

        // Every keyword shows twice: in its heading and in the table of contents.
        expect(labels.map(({ keyword, where }) => `${keyword} in the ${where}`).sort())
          .toEqual(kind.keywords.flatMap((keyword) => [`${keyword} in the heading`, `${keyword} in the table of contents`]).sort());
        for (const label of labels) {
          // GitHub's Label: 12px medium text on an 18px line, 7px either side, a 1px border and fully round ends.
          expect(label, `${label.keyword} in the ${label.where}`).toEqual({
            keyword: label.keyword,
            where: label.where,
            display: 'inline-block',
            fontSize: '12px',
            fontWeight: '500',
            lineHeight: '18px',
            padding: '0px 7px',
            whiteSpace: 'nowrap',
            border: `1px solid ${border}`,
            borders: 1,
            pill: true,
            color: text,
            underline: 'none',
          });
        }
      });
    }

    test('timestamps are muted', async ({ page, openSample }) => {
      await openSample('labels');
      const [muted, text] = await upstreamColours(page, ['--fgColor-muted', '--fgColor-default']);
      expect(muted).not.toBe(text);
      const colours = await page.locator('#content .timestamp').evaluateAll((elements) => elements.map((element) => getComputedStyle(element).color));
      // Two in the DEADLINE and SCHEDULED line, two in the text, a range, and the CLOSED time.
      expect(colours).toEqual(Array(6).fill(muted));
    });
  });
}

test('each kind of label has its own colour', async ({ page, openSample }) => {
  await openSample('labels');
  const colours = await upstreamColours(page, kinds.map(({ text }) => text));
  expect(new Set(colours).size).toBe(kinds.length);
});
