// Every Org-layer colour comes from an upstream CSS variable, so the page
// follows the reader's light or dark setting (Routine choices, Q6). These
// tests read every partial in src/css/, so a new partial is checked with no
// edit here.

import { colourCandidates, colourVariables, orgLayerPartials, readRules } from './css';
import { expect, test } from './fixtures';

/** CSS colour functions. Any of them in a partial makes a colour of its own. */
const colourFunctions = [
  'rgb', 'rgba', 'hsl', 'hsla', 'hwb', 'lab', 'lch', 'oklab', 'oklch',
  'color', 'color-mix', 'light-dark', 'contrast-color', 'device-cmyk',
];

/**
 * Keywords that are valid colours but add no colour of their own: the
 * CSS-wide keywords, the current text colour, and no colour at all.
 */
const neutralKeywords = ['inherit', 'initial', 'unset', 'revert', 'revert-layer', 'currentcolor', 'transparent'];

for (const partial of orgLayerPartials) {
  test(`${partial} has no literal colours`, async ({ page }) => {
    const literals: string[] = [];
    for (const { selectors, declarations } of readRules(partial)) {
      for (const { property, value } of declarations) {
        const { hexes, functions, keywords } = colourCandidates(value);
        // The browser knows every named and system colour, so ask it.
        const named = await page.evaluate(
          (words) => words.filter((word) => CSS.supports('color', word)),
          keywords.filter((word) => !neutralKeywords.includes(word)),
        );
        const found = [...hexes, ...functions.filter((name) => colourFunctions.includes(name)), ...named];
        for (const literal of found) literals.push(`${selectors.join(', ')} { ${property}: ${value} } uses ${literal}`);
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
