// Every Org-layer colour comes from an upstream CSS variable, so the page
// follows the reader's light or dark setting (Routine choices, Q6). These
// tests read every partial in src/css/, so a new partial is checked with no
// edit here.

import type { Page } from '@playwright/test';
import { colourCandidates, colourVariables, orgLayerPartials, readRules } from './css';
import { expect, test } from './fixtures';

/**
 * CSS functions that make a colour from numbers. color-mix() is not here: it
 * only mixes the colours it is given, so a mix of upstream variables follows
 * light and dark mode too, and any literal colour among its arguments is
 * caught on its own.
 */
const colourFunctions = [
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch',
  'color', 'light-dark', 'contrast-color', 'device-cmyk',
];

/**
 * Keywords that are valid colours but add no colour of their own: the
 * CSS-wide keywords, the current text colour, and no colour at all.
 */
const neutralKeywords = ['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'currentcolor', 'transparent'];

/** The literal colours in a CSS value, inside a colour function or a variable's fallback too. */
async function literalColours(page: Page, value: string): Promise<string[]> {
  const { hexes, functions, keywords } = colourCandidates(value);
  // The browser knows every named and system colour, so ask it.
  const named = await page.evaluate(
    (words) => words.filter((word) => CSS.supports('color', word)),
    keywords.filter((word) => !neutralKeywords.includes(word)),
  );
  return [...hexes, ...functions.filter((name) => colourFunctions.includes(name)), ...named];
}

test('the check passes upstream variables and catches literal colours', async ({ page }) => {
  const clean = [
    'var(--fgColor-muted)',
    '1px solid var(--borderColor-default)',
    'color-mix(in srgb, var(--bgColor-accent-muted) 40%, transparent)',
    'color-mix(in oklab, var(--fgColor-accent), var(--bgColor-default) 20%)',
    'currentColor',
    'transparent',
    'url("data:image/svg+xml,<svg fill=\'#000\' stroke=\'red\'/>")',
  ];
  for (const value of clean) expect(await literalColours(page, value), value).toEqual([]);

  const literal: [string, string[]][] = [
    ['#0969da', ['#0969da']],
    ['1px solid red', ['red']],
    ['rgb(0 0 0 / 50%)', ['rgb']],
    ['GrayText', ['graytext']],
    ['var(--fgColor-muted, #59636e)', ['#59636e']],
    ['color-mix(in srgb, red 15%, var(--bgColor-default))', ['red']],
    ['color-mix(in srgb, #0969da 15%, transparent)', ['#0969da']],
    ['color-mix(in srgb, rgb(9 105 218) 15%, transparent)', ['rgb']],
  ];
  for (const [value, found] of literal) expect(await literalColours(page, value), value).toEqual(found);
});

for (const partial of orgLayerPartials) {
  test(`${partial} has no literal colours`, async ({ page }) => {
    const literals: string[] = [];
    for (const { selectors, declarations } of readRules(partial)) {
      for (const { property, value } of declarations) {
        for (const literal of await literalColours(page, value)) {
          literals.push(`${selectors.join(', ')} { ${property}: ${value} } uses ${literal}`);
        }
      }
    }
    expect(literals, 'every colour is an upstream CSS variable').toEqual([]);
  });
}

test('every upstream colour variable that the Org layer uses is defined in light and dark mode', async ({ page, openSample }) => {
  const variables = [...new Set(
    orgLayerPartials.flatMap((partial) => readRules(partial)
      .flatMap(({ declarations }) => declarations.flatMap(({ value }) => colourVariables(value)))),
  )].sort();
  expect(variables.length).toBeGreaterThan(0);
  await openSample('readme');
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const undefinedVariables = await page.locator('.markdown-body').evaluate(
      (element, names) => names.filter((name) => getComputedStyle(element).getPropertyValue(name).trim() === ''),
      variables,
    );
    expect(undefinedVariables, `variables with no value in ${colorScheme} mode`).toEqual([]);
  }
});
