// Labels (Routine choices, Q3): TODO keywords, priorities and tags look like
// GitHub's rounded issue labels, and timestamps are muted. A label is a pill
// with the size of GitHub's labels, filled with a tint of one upstream colour
// and bordered with a stronger tint of it, with text in that colour that is
// easy to read on the fill. The labels sample page holds each kind, in its
// headings and in its table of contents.
//
// Labels are CSS only, so the theme's JS is off for every test here.

import { expect, test } from './fixtures';
import type { Page } from '@playwright/test';

test.use({ javaScriptEnabled: false });

/** Each kind of label, the elements that ox-html exports for it, and its upstream colour. */
const kinds = [
  {
    name: 'a TODO keyword',
    // TODO, and NEXT, a custom keyword before the | in the page's #+TODO line.
    selector: 'span.todo',
    keywords: ['TODO', 'NEXT'],
    colour: '--fgColor-success',
  },
  {
    name: 'a done keyword',
    // DONE, and CANCELLED, a custom keyword after the | in the page's #+TODO line.
    selector: 'span.done',
    keywords: ['DONE', 'CANCELLED'],
    colour: '--fgColor-done',
  },
  {
    name: 'a priority',
    selector: 'span.priority',
    keywords: ['[A]', '[B]', '[C]'],
    colour: '--fgColor-attention',
  },
  {
    name: 'a tag',
    selector: 'span.tag > span',
    keywords: ['safety', 'steel', 'paint', 'drainage'],
    colour: '--fgColor-accent',
  },
];

/** WCAG's minimum contrast for text under 18px: GitHub's labels are 12px. */
const minimumContrast = 4.5;

/** A colour as red, green and blue from 0 to 255, and alpha from 0 to 1. */
type Rgba = [number, number, number, number];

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

/**
 * Reads a computed CSS colour as numbers. The browser computes a plain colour
 * as rgb() or rgba(), and a color-mix() in srgb as color(srgb r g b / a),
 * with each channel from 0 to 1.
 */
function toRgba(colour: string): Rgba {
  const numbers = (list: string) => list.split(/[\s,/]+/).filter(Boolean).map(Number);
  const legacy = /^rgba?\((.*)\)$/.exec(colour);
  if (legacy) {
    const [red, green, blue, alpha = 1] = numbers(legacy[1]);
    return [red, green, blue, alpha];
  }
  const srgb = /^color\(srgb (.*)\)$/.exec(colour);
  if (srgb) {
    const [red, green, blue, alpha = 1] = numbers(srgb[1]);
    return [red * 255, green * 255, blue * 255, alpha];
  }
  throw new Error(`Cannot read the colour ${colour}`);
}

/** A colour painted over an opaque one. */
function over([red, green, blue, alpha]: Rgba, below: Rgba): Rgba {
  return [red, green, blue].map((channel, index) => channel * alpha + below[index] * (1 - alpha)).concat(1) as Rgba;
}

/** WCAG's contrast ratio between two opaque colours. */
function contrast(a: Rgba, b: Rgba) {
  const luminance = (colour: Rgba) => {
    const [red, green, blue] = colour.slice(0, 3).map((channel) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** How far apart two colours are, in red, green and blue. */
function distance(a: Rgba, b: Rgba) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const kind of kinds) {
      test(`${kind.name} is a rounded label filled with a tint of ${kind.colour}`, async ({ page, openSample }) => {
        await openSample('labels');
        const [colour, textColour, pageColour] = (await upstreamColours(page, [kind.colour, '--fgColor-default', '--bgColor-default'])).map(toRgba);
        const labels = await page.locator(`#content ${kind.selector}`).evaluateAll((elements) => elements.map((element) => {
          const style = getComputedStyle(element);
          const { height } = element.getBoundingClientRect();
          return {
            shape: {
              keyword: element.textContent,
              where: element.closest('#table-of-contents') ? 'table of contents' : 'heading',
              display: style.display,
              fontSize: style.fontSize,
              fontWeight: style.fontWeight,
              lineHeight: style.lineHeight,
              padding: style.padding,
              whiteSpace: style.whiteSpace,
              border: `${style.borderTopWidth} ${style.borderTopStyle}`,
              borders: new Set([style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor]).size,
              pill: parseFloat(style.borderTopLeftRadius) >= height / 2 && parseFloat(style.borderBottomRightRadius) >= height / 2,
              underline: style.textDecorationLine,
            },
            colours: [style.color, style.backgroundColor, style.borderTopColor],
          };
        }));

        // Every keyword shows twice: in its heading and in the table of contents.
        expect(labels.map(({ shape }) => `${shape.keyword} in the ${shape.where}`).sort())
          .toEqual(kind.keywords.flatMap((keyword) => [`${keyword} in the heading`, `${keyword} in the table of contents`]).sort());

        for (const { shape, colours } of labels) {
          const label = `${shape.keyword} in the ${shape.where}`;
          // GitHub's issue label: 12px medium text on an 18px line, 7px either side, a 1px border and fully round ends.
          expect(shape, label).toEqual({
            keyword: shape.keyword,
            where: shape.where,
            display: 'inline-block',
            fontSize: '12px',
            fontWeight: '500',
            lineHeight: '18px',
            padding: '0px 7px',
            whiteSpace: 'nowrap',
            border: '1px solid',
            borders: 1,
            pill: true,
            underline: 'none',
          });

          const [text, fill, border] = colours.map(toRgba);
          // The fill and the border are see-through tints of the kind's colour, the border the stronger one.
          for (const [part, tint] of [['fill', fill], ['border', border]] as const) {
            expect(distance(tint, colour), `${label}: the ${part} has the hue of ${kind.colour}`).toBeLessThan(1);
          }
          expect(fill[3], `${label}: the fill is a tint`).toBeGreaterThan(0.05);
          expect(fill[3], `${label}: the fill is a tint`).toBeLessThan(0.5);
          expect(border[3], `${label}: the border is stronger than the fill`).toBeGreaterThan(fill[3]);
          expect(border[3], `${label}: the border is a tint`).toBeLessThan(1);

          // The text is in the kind's colour, and easy to read on the fill.
          expect(text[3], `${label}: the text is opaque`).toBe(1);
          expect(distance(text, colour), `${label}: the text is nearer ${kind.colour} than the text colour`)
            .toBeLessThan(distance(text, textColour));
          expect(contrast(text, over(fill, pageColour)), `${label}: the text's contrast on the fill`)
            .toBeGreaterThanOrEqual(minimumContrast);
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
  const colours = await upstreamColours(page, kinds.map(({ colour }) => colour));
  expect(new Set(colours).size).toBe(kinds.length);
});
