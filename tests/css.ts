// Reads the Org layer's CSS partials, src/css/org-*.css, as rules and
// declarations, for the tests that check how the layer uses colour (Routine
// choices, Q6, and Risks: silent upstream renames). A small parser is enough:
// the partials are plain CSS that this repo writes, with no nesting.

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type Declaration = { property: string; value: string };
export type Rule = { selectors: string[]; declarations: Declaration[] };

const cssDir = fileURLToPath(new URL('../src/css', import.meta.url));

/** A url(), quoted or not. A data URL can hold any character, braces and colours included. */
const urlPattern = /url\((?:"[^"]*"|'[^']*'|[^)]*)\)/g;

/** Every Org-layer partial, such as org-page.css. A new partial is picked up with no edit here. */
export const orgLayerPartials = readdirSync(cssDir)
  .filter((file) => /^org-.+\.css$/.test(file))
  .sort();

/** Splits a selector list at its top-level commas, so that `:is(a, b)` stays whole. */
function splitSelectors(list: string): string[] {
  const selectors: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of list) {
    if (char === '(' || char === '[') depth += 1;
    if (char === ')' || char === ']') depth -= 1;
    if (char === ',' && depth === 0) {
      selectors.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  selectors.push(current.trim());
  return selectors.filter(Boolean);
}

/** The style rules of a partial, with rules inside @media blocks included. */
export function readRules(partial: string): Rule[] {
  const css = readFileSync(path.join(cssDir, partial), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // The colours in a data URL are never colours of the page's own.
    .replace(urlPattern, 'url()');
  const rules: Rule[] = [];
  // A block with no braces inside it is a style rule. An @media block holds
  // others, so its own prelude never matches.
  for (const [, prelude, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (prelude.trim().startsWith('@')) continue;
    const declarations = body
      .split(';')
      .map((declaration) => declaration.trim())
      .filter(Boolean)
      .map((declaration) => {
        const colon = declaration.indexOf(':');
        return { property: declaration.slice(0, colon).trim(), value: declaration.slice(colon + 1).trim() };
      });
    rules.push({ selectors: splitSelectors(prelude), declarations });
  }
  return rules;
}

/** The upstream colour variables that a value names, such as `--fgColor-muted`. */
export function colourVariables(value: string): string[] {
  return [...value.matchAll(/var\(\s*(--[\w-]+)/g)]
    .map((match) => match[1])
    .filter((name) => /color/i.test(name));
}

/**
 * What in a value could be a literal colour: each hex colour, each function
 * name and each keyword, once the variables, strings and URLs are taken out.
 * A variable's fallback stays in, because a literal there is a literal too.
 */
export function colourCandidates(value: string) {
  const rest = value
    .replace(urlPattern, ' ')
    .replace(/"[^"]*"|'[^']*'/g, ' ')
    .replace(/var\(\s*--[\w-]+\s*,?/g, '(');
  return {
    hexes: [...rest.matchAll(/#[0-9a-f]+\b/gi)].map((match) => match[0]),
    functions: [...rest.matchAll(/([a-z-]+)\(/gi)].map((match) => match[1].toLowerCase()),
    keywords: [...rest.matchAll(/(?<![\w#-])[a-z-][\w-]*(?![\w(-])/gi)].map((match) => match[0].toLowerCase()),
  };
}
