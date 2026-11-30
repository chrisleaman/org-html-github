// Every Org-layer colour comes from an upstream CSS variable, so the page
// follows the reader's light or dark setting (Routine choices, Q6). These
// tests read every partial in src/css/, so a new partial is checked with no
// edit here. The browser parses each partial (tests/css.ts), so every
// declaration it would apply is checked, wherever it sits.

import type { Page } from '@playwright/test';
import { colourCandidates, colourVariables, describeRule, orgLayerPartials, parseRules, readPartial } from './css';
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

/**
 * The one literal colour the Org layer may hold, in exactly this declaration:
 * the white text of a state badge (org-labels.css). GitHub's own
 * --fgColor-onEmphasis is white in light and dark mode, but upstream has no
 * white, and its lightest dark-mode colour falls under 4.5:1 contrast on the
 * dark green fill. White text on a solid fill looks the same in both modes,
 * so the page still follows the reader's setting.
 */
const allowedLiteral = { property: '--org-fgColor-onEmphasis', value: '#ffffff' };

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

/** Every literal colour in a stylesheet, with the rule and declaration that hold it. */
async function findLiterals(page: Page, css: string) {
  const found: { where: string; message: string }[] = [];
  for (const rule of await parseRules(page, css)) {
    for (const { property, value } of rule.declarations) {
      if (property === allowedLiteral.property && value === allowedLiteral.value) continue;
      for (const literal of await literalColours(page, value)) {
        const where = describeRule(rule);
        found.push({ where, message: `${where} { ${property}: ${value} } uses ${literal}` });
      }
    }
  }
  return found;
}

test('the check passes upstream variables and catches literal colours wherever they sit', async ({ page }) => {
  const clean = [
    '.a { color: var(--fgColor-muted); }',
    '.a { border-bottom: 1px solid var(--borderColor-default); }',
    '.a { background: color-mix(in srgb, var(--bgColor-accent-muted) 40%, transparent); }',
    '.a { background: color-mix(in oklab, var(--fgColor-accent), var(--bgColor-default) 20%); }',
    '.a { color: currentColor; background: transparent; border-color: inherit; }',
    '.a { mask-image: url("data:image/svg+xml,<svg fill=\'#000\' stroke=\'red\'/>"); }',
    '.a { color: var(--fgColor-muted); & .b { color: var(--fgColor-default); } @media (width > 0) { color: var(--fgColor-accent); } }',
    '@property --gap { syntax: "<length>"; inherits: false; initial-value: 4px; }',
    // The state badge's white, the one literal allowed.
    '.markdown-body { --org-fgColor-onEmphasis: #ffffff; } .a { color: var(--org-fgColor-onEmphasis); }',
  ];
  for (const css of clean) expect((await findLiterals(page, css)).map(({ message }) => message), css).toEqual([]);

  // Each stylesheet holds one literal colour, and the check names where it sits.
  const literal: [string, string][] = [
    ['.a { color: #0969da; }', '.a'],
    ['.a { border: 1px solid red; }', '.a'],
    ['.a { background: rgb(0 0 0 / 50%); }', '.a'],
    ['.a { color: GrayText; }', '.a'],
    ['.a { color: var(--fgColor-muted, #59636e); }', '.a'],
    ['.a { color: color-mix(in srgb, red 15%, var(--bgColor-default)); }', '.a'],
    ['.a { color: color-mix(in srgb, #0969da 15%, transparent); }', '.a'],
    ['.a { --tint: #0969da; color: var(--tint); }', '.a'],
    ['@media (max-width: 767px) { .a { outline-color: CanvasText; } }', '.a'],
    // An at-rule that defines a colour, and the at-rules that hold colours of their own.
    ['@property --sneak { syntax: "<color>"; inherits: false; initial-value: #ff0000; } .a { color: var(--sneak); }', '@property --sneak'],
    ['@font-palette-values --palette { font-family: Bungee; override-colors: 0 red; }', '@font-palette-values --palette'],
    ['@page { background: red; }', '@page'],
    // Nesting: a rule's own declarations before a nested rule, after one, in
    // an @media inside the rule, and in the nested rule itself.
    ['.b { color: red; & .c { color: var(--fgColor-muted); } }', '.b'],
    ['.d { & .e { color: var(--fgColor-muted); } outline-color: #00ff00; }', '.d'],
    ['.f { @media (min-width: 1px) { color: blue; } }', '.f'],
    ['.g { .h { border-color: green; } }', ':is(.g) .h'],
    // The allowance names one declaration exactly: another value, another
    // variable, or white set straight on a property is still caught.
    ['.a { --org-fgColor-onEmphasis: #000000; }', '.a'],
    ['.a { --org-fgColor-onEmphasis: white; }', '.a'],
    ['.a { --org-fgColor-other: #ffffff; }', '.a'],
    ['.a { color: #ffffff; }', '.a'],
  ];
  for (const [css, where] of literal) {
    expect((await findLiterals(page, css)).map((found) => found.where), css).toEqual([where]);
  }
});

for (const partial of orgLayerPartials) {
  test(`${partial} has no literal colours`, async ({ page }) => {
    const css = readPartial(partial);
    // The browser drops @import from a stylesheet that it parses on its own,
    // so an imported file would go unchecked. src/css/github.css lists the partials.
    expect(css, 'a partial imports nothing').not.toMatch(/@import/i);
    const found = await findLiterals(page, css);
    expect(found.map(({ message }) => message), 'every colour is an upstream CSS variable').toEqual([]);
  });
}

test('every upstream colour variable that the Org layer uses is defined in light and dark mode', async ({ page, openSample }) => {
  await openSample('readme');
  const rules = (await Promise.all(orgLayerPartials.map((partial) => parseRules(page, readPartial(partial))))).flat();
  const variables = [...new Set(
    rules.flatMap(({ declarations }) => declarations.flatMap(({ value }) => colourVariables(value))),
  )].sort();
  expect(variables.length).toBeGreaterThan(0);
  for (const colorScheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme });
    const undefinedVariables = await page.locator('.markdown-body').evaluate(
      (element, names) => names.filter((name) => getComputedStyle(element).getPropertyValue(name).trim() === ''),
      variables,
    );
    expect(undefinedVariables, `variables with no value in ${colorScheme} mode`).toEqual([]);
  }
});
