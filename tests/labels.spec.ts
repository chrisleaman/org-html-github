// Labels (docs/label-styles-design.md): the TODO keyword, the priority and
// the tags in a headline, and muted timestamps. The labels sample page holds
// each kind, in its headings and in its table of contents.
//
// - The TODO keyword is GitHub's state badge: white text and an Octicon on a
//   solid fill, green when open, purple when done and grey when cancelled
//   (Q1, Q7). It is GitHub's small badge in h1 to h3 and a compact one below,
//   and no heading line grows because of it (Q8).
// - The priority and tags are tinted pills (Q9). Tags are grey, and an
//   author's own line of CSS colours one (Q5). Without JS a priority is Org's
//   [A] in yellow, and with JS it is its bare value, graded by colour (Q2, Q4).
// - In a table of contents an entry shows only its state icon, and the
//   keyword's text stays for a screen reader (Q6).
//
// The theme's JS is off unless a test turns it on, so that what CSS alone
// draws is checked.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from '@playwright/test';
import { build } from '../scripts/build.mjs';
import { expect, sampleOrigin, test } from './fixtures';

test.use({ javaScriptEnabled: false });

const root = fileURLToPath(new URL('..', import.meta.url));

/** WCAG's minimum contrast for text under 18px: every label's text is 12px. */
const minimumContrast = 4.5;

/** The colour of a state badge's text: white, as GitHub's --fgColor-onEmphasis is in both modes. */
const white = 'rgb(255, 255, 255)';

/** A distinctive part of each Octicon's path, to tell the icons apart. */
const octicons = {
  'issue-opened': 'M8 9.5a1.5 1.5 0 1 0 0-3',
  'issue-closed': 'M11.28 6.78a.75.75 0 0 0-1.06-1.06',
  skip: 'Zm9.78-2.22-5.5 5.5',
};

/**
 * Each state of a TODO keyword: its keywords and the headings they sit in on
 * the sample page, its fill in each mode, and its icon and the icon's colour
 * in a table of contents.
 */
const states = [
  {
    name: 'an open keyword',
    // TODO, and NEXT, a custom keyword before the | in the page's #+TODO line.
    keywords: ['TODO', 'NEXT'],
    headings: ['TODO in H2', 'TODO in H3', 'TODO in H4', 'NEXT in H2'],
    fill: { light: '--borderColor-success-emphasis', dark: '--borderColor-success-emphasis' },
    octicon: 'issue-opened',
    iconColour: '--fgColor-success',
  },
  {
    name: 'a done keyword',
    keywords: ['DONE'],
    headings: ['DONE in H2'],
    fill: { light: '--borderColor-done-emphasis', dark: '--borderColor-done-emphasis' },
    octicon: 'issue-closed',
    iconColour: '--fgColor-done',
  },
  {
    name: 'a cancelled keyword',
    // A done keyword in the page's #+TODO line, which CSS names.
    keywords: ['CANCELLED'],
    headings: ['CANCELLED in H2'],
    // Upstream has no neutral emphasis colour. --fgColor-muted is GitHub's in
    // light mode, and too light for white text in dark mode.
    fill: { light: '--fgColor-muted', dark: 'color-mix(in srgb, var(--fgColor-muted), var(--borderColor-default))' },
    octicon: 'skip',
    iconColour: '--fgColor-muted',
  },
] as const;

/** GitHub's small state badge, in h1 to h3, and the compact badge in h4 to h6 and Org's h7. */
const badgeSizes = {
  small: { height: 24, lineHeight: '16px', padding: '4px 8px', icon: '16px' },
  compact: { height: 20, lineHeight: '18px', padding: '1px 7px 1px 5px', icon: '12px' },
};

function badgeSize(heading: string) {
  return ['H1', 'H2', 'H3'].includes(heading) ? badgeSizes.small : badgeSizes.compact;
}

/** The headings of the sample page that hold a label. */
const headings = '#content :is(h2, h3, h4, h5, h6, h7)';

/** A colour as red, green and blue from 0 to 255, and alpha from 0 to 1. */
type Rgba = [number, number, number, number];

/**
 * Resolves colours, each an upstream variable such as --fgColor-muted or a
 * CSS colour made of them, to what the browser computes for them inside the
 * content. Fails when a variable has no value, because a colour that falls
 * back to the text colour would otherwise pass unnoticed.
 */
async function colours(page: Page, values: readonly string[]) {
  const css = values.map((value) => (value.startsWith('--') ? `var(${value})` : value));
  const names = [...new Set(css.flatMap((value) => [...value.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1])))];
  const content = page.locator('.markdown-body');
  const empty = await content.evaluate(
    (element, names) => names.filter((name) => getComputedStyle(element).getPropertyValue(name).trim() === ''),
    names,
  );
  expect(empty, 'variables with no value').toEqual([]);
  return content.evaluate((element, css) => css.map((value) => {
    const probe = document.createElement('span');
    probe.style.color = value;
    element.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }), css);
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

/** What the page draws for each label: its box, its colours, and its ::before icon. */
function readLabels(locator: Locator) {
  return locator.evaluateAll((elements) => elements.map((element) => {
    const style = getComputedStyle(element);
    const icon = getComputedStyle(element, '::before');
    const box = element.getBoundingClientRect();
    // The keyword's text alone, without the icon, which is no node.
    const range = document.createRange();
    range.selectNodeContents(element);
    const text = range.getBoundingClientRect();
    const where = element.closest('nav') ? 'ToC' : element.closest('h1, h2, h3, h4, h5, h6, h7')!.tagName;
    return {
      label: `${element.textContent} in ${where}`,
      heading: where,
      className: element.className,
      display: style.display,
      position: style.position,
      visibility: style.visibility,
      overflow: style.overflowX,
      fontSize: style.fontSize,
      fontWeight: style.fontWeight,
      lineHeight: style.lineHeight,
      padding: style.padding,
      whiteSpace: style.whiteSpace,
      border: `${style.borderTopWidth} ${style.borderTopStyle}`,
      borders: new Set([style.borderTopColor, style.borderRightColor, style.borderBottomColor, style.borderLeftColor]).size,
      width: box.width,
      height: box.height,
      pill: parseFloat(style.borderTopLeftRadius) >= box.height / 2 && parseFloat(style.borderBottomRightRadius) >= box.height / 2,
      underline: style.textDecorationLine,
      color: style.color,
      background: style.backgroundColor,
      borderColour: style.borderTopColor,
      textOutside: text.left >= box.right - 0.01 || text.right <= box.left + 0.01,
      icon: {
        width: icon.width,
        height: icon.height,
        background: icon.backgroundColor,
        mask: icon.getPropertyValue('mask-image'),
      },
    };
  }));
}

/**
 * Opens the labels page with more HTML at the end of its content. The page
 * is changed as it is served, so the theme's JS, when it is on, sees the
 * extra HTML as it sees the rest.
 */
async function openLabelsWith(page: Page, openSample: (name: string) => Promise<void>, html: string) {
  const exported = readFileSync(path.join(root, 'out', 'samples', 'labels.html'), 'utf8');
  const end = '</div>\n<div id="postamble"';
  expect(exported, 'the content ends just before the postamble').toContain(end);
  await page.route(`${sampleOrigin}labels.html`, (route) =>
    route.fulfill({ contentType: 'text/html; charset=utf-8', body: exported.replace(end, `${html}${end}`) }),
  );
  await openSample('labels');
}

/**
 * Adds a stylesheet to the page, last in the head or first. Playwright's own
 * addStyleTag waits for a load event that never comes with JS off.
 */
async function addStyle(page: Page, css: string, { first = false } = {}) {
  await page.evaluate(([text, prepend]) => {
    const style = document.createElement('style');
    style.textContent = text;
    if (prepend) document.head.prepend(style);
    else document.head.append(style);
  }, [css, first] as const);
}

/**
 * Checks that each label is a tinted pill of one upstream colour: GitHub's
 * issue label, filled with a see-through tint of the colour, bordered with a
 * stronger one, with text in that colour that is easy to read on the fill.
 */
async function expectPills(page: Page, labels: Awaited<ReturnType<typeof readLabels>>, colourOf: (label: string) => string) {
  const names = [...new Set(labels.map(({ label }) => colourOf(label)))];
  const resolved = new Map(names.map((name, index) => [name, index]));
  const [textColour, pageColour, ...named] = (await colours(page, ['--fgColor-default', '--bgColor-default', ...names])).map(toRgba);
  for (const pill of labels) {
    const name = colourOf(pill.label);
    const colour = named[resolved.get(name)!];
    // GitHub's issue label: 12px medium text on an 18px line, 7px either side, a 1px border and fully round ends.
    expect(pill, pill.label).toMatchObject({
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

    const [text, fill, border] = [pill.color, pill.background, pill.borderColour].map(toRgba);
    // The fill and the border are see-through tints of the colour, the border the stronger one.
    for (const [part, tint] of [['fill', fill], ['border', border]] as const) {
      expect(distance(tint, colour), `${pill.label}: the ${part} has the hue of ${name}`).toBeLessThan(1);
    }
    expect(fill[3], `${pill.label}: the fill is a tint`).toBeGreaterThan(0.05);
    expect(fill[3], `${pill.label}: the fill is a tint`).toBeLessThan(0.5);
    expect(border[3], `${pill.label}: the border is stronger than the fill`).toBeGreaterThan(fill[3]);
    expect(border[3], `${pill.label}: the border is a tint`).toBeLessThan(1);

    // The text is in the colour, and easy to read on the fill.
    expect(text[3], `${pill.label}: the text is opaque`).toBe(1);
    expect(distance(text, colour), `${pill.label}: the text is nearer ${name} than the text colour`)
      .toBeLessThan(distance(text, textColour));
    expect(contrast(text, over(fill, pageColour)), `${pill.label}: the text's contrast on the fill`)
      .toBeGreaterThanOrEqual(minimumContrast);
  }
}

/** The tags on the sample page, each in its heading. */
const tags = ['safety in H2', 'steel in H2', 'survey in H3', 'steel in H4', 'paint in H2', 'drainage in H2'];

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const state of states) {
      test(`${state.name} is a state badge: white text and the ${state.octicon} icon on a solid fill`, async ({ page, openSample }) => {
        await openSample('labels');
        const [fill] = await colours(page, [state.fill[colorScheme]]);
        const badges = await readLabels(page.locator(`${headings} > :is(span.todo, span.done):is(${state.keywords.map((keyword) => `.${keyword}`).join(', ')})`));
        // Each badge size shows: TODO sits in an h2, an h3 and an h4.
        expect(badges.map(({ label }) => label).sort()).toEqual([...state.headings].sort());

        for (const badge of badges) {
          const size = badgeSize(badge.heading);
          expect(badge, badge.label).toMatchObject({
            display: 'inline-flex',
            fontSize: '12px',
            fontWeight: '500',
            lineHeight: size.lineHeight,
            padding: size.padding,
            height: size.height,
            whiteSpace: 'nowrap',
            pill: true,
            color: white,
            background: fill,
            // The icon is painted in the text's white through the Octicon's mask.
            icon: { width: size.icon, height: size.icon, background: white },
          });
          expect(badge.icon.mask, `${badge.label}: the ${state.octicon} icon`).toContain(octicons[state.octicon]);
          expect(contrast(toRgba(white), toRgba(fill)), `${badge.label}: white's contrast on the fill`)
            .toBeGreaterThanOrEqual(minimumContrast);
        }
      });
    }

    test('CANCELED, the other spelling, is a cancelled badge too', async ({ page, openSample }) => {
      await openLabelsWith(page, openSample, '<h2><span class="done CANCELED">CANCELED</span> Paint the bench</h2>');
      const [cancelled, canceled] = await readLabels(page.locator(`${headings} > :is(.CANCELLED, .CANCELED)`));
      expect(canceled.label).toBe('CANCELED in H2');
      expect([canceled.background, canceled.icon]).toEqual([cancelled.background, cancelled.icon]);
      expect(canceled.icon.mask).toContain(octicons.skip);
    });

    test('without JS, a priority is Org\'s [A] in a yellow pill, whatever its level', async ({ page, openSample }) => {
      await openSample('labels');
      const priorities = await readLabels(page.locator(`${headings} span.priority`));
      expect(priorities.map(({ label }) => label)).toEqual(['[A] in H2', '[B] in H3', '[C] in H4', '[B] in H2', '[C] in H2']);
      expect(priorities.map(({ className }) => className)).toEqual(Array(5).fill('priority'));
      await expectPills(page, priorities, () => '--fgColor-attention');
    });

    test('a tag is a grey pill', async ({ page, openSample }) => {
      await openSample('labels');
      const labels = await readLabels(page.locator(`${headings} span.tag > span`));
      expect(labels.map(({ label }) => label)).toEqual(tags);
      await expectPills(page, labels, () => '--fgColor-muted');
    });

    test('an author\'s own line of CSS colours a tag over the theme\'s grey, wherever the line sits', async ({ page, openSample }) => {
      await openSample('labels');
      // The README's line, put first in the head, so that only its specificity can win.
      await addStyle(page, '.tag .safety { --org-label: var(--fgColor-danger) }', { first: true });
      const labels = await readLabels(page.locator(`${headings} span.tag > span`));
      expect(labels.map(({ label }) => label)).toEqual(tags);
      await expectPills(page, labels, (label) => (label.startsWith('safety') ? '--fgColor-danger' : '--fgColor-muted'));
    });

    test.describe('with JS', () => {
      test.use({ javaScriptEnabled: true });

      /** The colour of each priority's grade: A or 1 red, B or 2 yellow, and C, 3 or any other value grey. */
      const grade = (label: string) => {
        const value = label.split(' ')[0];
        if (['A', '1'].includes(value)) return '--fgColor-danger';
        if (['B', '2'].includes(value)) return '--fgColor-attention';
        return '--fgColor-muted';
      };

      test('a priority is its bare letter, in a pill graded by its level', async ({ page, openSample }) => {
        await openSample('labels');
        const priorities = await readLabels(page.locator(`${headings} span.priority`));
        expect(priorities.map(({ label, className }) => `${label}, ${className}`)).toEqual([
          'A in H2, priority priority-A',
          'B in H3, priority priority-B',
          'C in H4, priority priority-C',
          'B in H2, priority priority-B',
          'C in H2, priority priority-C',
        ]);
        await expectPills(page, priorities, grade);
      });

      test('a numeric priority is graded as its letter is, and any other value is grey with no grade', async ({ page, openSample }) => {
        const values = ['1', '2', '3', 'D', '10'];
        await openLabelsWith(page, openSample, values.map((value) => `<h3><span class="priority">[${value}]</span> Survey the span</h3>`).join('\n'));
        const priorities = await readLabels(page.locator(`${headings} span.priority`));
        expect(priorities.slice(-values.length).map(({ label, className }) => `${label}, ${className}`))
          .toEqual(values.map((value) => `${value} in H3, priority priority-${value}`));
        await expectPills(page, priorities, grade);
      });
    });

    for (const width of [1280, 390]) {
      test(`at ${width}px, a ToC entry shows only its state icon, and keeps its keyword for a screen reader`, async ({ page, openSample }) => {
        await page.setViewportSize({ width, height: 800 });
        await openSample('labels');
        const toc = page.locator('#table-of-contents');
        const iconColours = await colours(page, states.map(({ iconColour }) => iconColour));
        const icons = await readLabels(toc.locator(':is(span.todo, span.done)'));
        expect(icons.map(({ label }) => label)).toEqual(['TODO', 'TODO', 'TODO', 'NEXT', 'DONE', 'CANCELLED'].map((keyword) => `${keyword} in ToC`));

        for (const icon of icons) {
          const index = states.findIndex(({ keywords }) => (keywords as readonly string[]).includes(icon.label.split(' ')[0]));
          // A 16px box that shows the icon in the state's plain colour and clips
          // the keyword's text, which sits wholly past its edge. The text is
          // never display: none, so a screen reader still reads it.
          expect(icon, icon.label).toMatchObject({
            width: 16,
            height: 16,
            visibility: 'visible',
            overflow: 'hidden',
            textOutside: true,
            background: 'rgba(0, 0, 0, 0)',
            icon: { width: '16px', height: '16px', background: iconColours[index] },
          });
          expect(icon.display).not.toBe('none');
          expect(icon.icon.mask, icon.label).toContain(octicons[states[index].octicon]);
        }

        // The priority and tags are hidden, so each link's name is its keyword and its title.
        await expect(toc.locator(':is(span.priority, span.tag)')).toHaveCount(10);
        for (const hidden of await toc.locator(':is(span.priority, span.tag)').all()) await expect(hidden).toBeHidden();
        const titles = [
          'TODO Replace the handrail on the north span',
          'TODO Measure the posts for the new rail',
          'TODO Check the bolt holes on post 7',
          'NEXT Repaint the deck markings',
          'DONE Clear the drains before the wet season',
          'CANCELLED Move the bench to the east landing',
        ];
        const links = toc.getByRole('link');
        await expect(links).toHaveCount(titles.length);
        for (const [index, title] of titles.entries()) {
          await expect(links.nth(index)).toHaveAccessibleName(new RegExp(`^${title.replace(' ', '\\s+')}\\s*$`));
        }

        // Each icon sits before its title. In the sidebar it hangs in the
        // link's padding, so a title that wraps lines up under itself.
        const lines = await links.evaluateAll((elements) => elements.map((link) => {
          const icon = link.querySelector(':scope > :is(span.todo, span.done)')!;
          const title = document.createRange();
          title.setStartAfter(icon);
          title.setEndAfter(link.lastChild!);
          return {
            icon: icon.getBoundingClientRect().right,
            lines: [...title.getClientRects()].filter(({ width }) => width > 0).map(({ left }) => Math.round(left)),
          };
        }));
        for (const { icon, lines: lefts } of lines) expect(icon).toBeLessThanOrEqual(Math.min(...lefts));
        if (width === 1280) {
          expect(lines.some(({ lines: lefts }) => new Set(lefts).size === 1 && lefts.length > 1), 'a title wraps').toBe(true);
          for (const { lines: lefts } of lines) expect(new Set(lefts).size, 'every line of a title starts at one place').toBe(1);
        }
      });
    }

    test('timestamps are muted', async ({ page, openSample }) => {
      await openSample('labels');
      const [muted, text] = await colours(page, ['--fgColor-muted', '--fgColor-default']);
      expect(muted).not.toBe(text);
      const found = await page.locator('#content .timestamp').evaluateAll((elements) => elements.map((element) => getComputedStyle(element).color));
      // Two in the DEADLINE and SCHEDULED line, two in the text, a SCHEDULED
      // line under the h4, a range, and the CLOSED time.
      expect(found).toEqual(Array(7).fill(muted));
    });

    test('each state has its own fill, and each graded priority its own colour', async ({ page, openSample }) => {
      await openSample('labels');
      const fills = await colours(page, states.map(({ fill }) => fill[colorScheme]));
      expect(new Set(fills).size).toBe(states.length);
      const grades = await colours(page, ['--fgColor-danger', '--fgColor-attention', '--fgColor-muted']);
      expect(new Set(grades).size).toBe(3);
    });
  });
}

test('the icons keep the Octicons notice, in LICENSE and in the built CSS that jsDelivr serves alone', async () => {
  const licence = readFileSync(path.join(root, 'LICENSE'), 'utf8');
  expect(licence).toMatch(/Octicons \(https:\/\/github\.com\/primer\/octicons\), for the icons of the alerts and\s+the TODO keywords/);
  const outdir = mkdtempSync(path.join(os.tmpdir(), 'org-html-github-build-'));
  try {
    await build({ outdir });
    expect(readFileSync(path.join(outdir, 'github.css'), 'utf8')).toContain('/*! Label icons from Octicons (c) GitHub Inc., MIT. See LICENSE. */');
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
});

test('no heading line is taller because of its keyword, at any heading level', async ({ page, openSample }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  // The page has keywords in h2 to h4. Org's levels 4 to 6 export as h5 to h7.
  await openLabelsWith(page, openSample, [5, 6, 7].map((level) => `<h${level}><span class="todo TODO">TODO</span> Tighten the bolts on post ${level}</h${level}>`).join('\n'));
  const keyworded = page.locator(`${headings}:has(> :is(span.todo, span.done))`);
  const heights = () => keyworded.evaluateAll((elements) => elements.map((element) => `${element.tagName} ${element.getBoundingClientRect().height}`));
  const badges = await readLabels(keyworded.locator(':scope > :is(span.todo, span.done)'));
  expect(badges.map(({ heading, height }) => `${heading} ${height}`)).toEqual(
    ['H2', 'H3', 'H4', 'H2', 'H2', 'H2', 'H5', 'H6', 'H7'].map((heading) => `${heading} ${badgeSize(heading).height}`),
  );

  const withBadges = await heights();
  // The same headings with each keyword as plain text.
  await addStyle(page, '.markdown-body :is(span.todo, span.done) { all: unset !important } .markdown-body :is(span.todo, span.done)::before { content: none !important }');
  expect(withBadges).toEqual(await heights());
});
