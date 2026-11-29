// Reads the Org layer's CSS partials, src/css/org-*.css, for the tests that
// check how the layer uses colour (Routine choices, Q6, and Risks: silent
// upstream renames). The browser parses each partial, and the tests walk its
// rules, so nothing that the browser applies is missed: at-rules such as
// @property and @page, nested rules, declarations before and after them, and
// @media inside a rule.

import type { Page } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export type Declaration = { property: string; value: string };

/**
 * Declarations and where they apply: a style rule's selectors, with nesting
 * resolved, or an at-rule's prelude, such as `@property --name`, which
 * applies to no element of its own.
 */
export type Rule = { selectors: string[]; atRule?: string; declarations: Declaration[] };

const cssDir = fileURLToPath(new URL('../src/css', import.meta.url));

/** Every Org-layer partial, such as org-page.css. A new partial is picked up with no edit here. */
export const orgLayerPartials = readdirSync(cssDir)
  .filter((file) => /^org-.+\.css$/.test(file))
  .sort();

export function readPartial(partial: string): string {
  return readFileSync(path.join(cssDir, partial), 'utf8');
}

/**
 * Splits text at each separator that sits outside strings, brackets and
 * braces, so that `:is(a, b)` and `url("data:a;b")` stay whole.
 */
function splitTopLevel(text: string, separator: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quote = '';
  let current = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quote) {
      if (char === '\\') {
        current += char + (text[index + 1] ?? '');
        index += 1;
        continue;
      }
      if (char === quote) quote = '';
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if ('([{'.includes(char)) {
      depth += 1;
    } else if (')]}'.includes(char)) {
      depth -= 1;
    } else if (char === separator && depth === 0) {
      parts.push(current.trim());
      current = '';
      continue;
    }
    current += char;
  }
  parts.push(current.trim());
  return parts.filter(Boolean);
}

function declarations(block: string): Declaration[] {
  return splitTopLevel(block, ';').map((declaration) => {
    // A property name holds no colon, so the first one ends it.
    const colon = declaration.indexOf(':');
    return { property: declaration.slice(0, colon).trim(), value: declaration.slice(colon + 1).trim() };
  });
}

/**
 * Parses a stylesheet in the page's browser and returns every block of
 * declarations in it. The stylesheet is never applied to the page.
 */
export async function parseRules(page: Page, css: string): Promise<Rule[]> {
  const blocks = await page.evaluate((text) => {
    const found: { selector: string | null; atRule: string | null; block: string }[] = [];
    const split = (list: string) => {
      const parts: string[] = [];
      let depth = 0;
      let current = '';
      for (const char of list) {
        if (char === '(' || char === '[') depth += 1;
        if (char === ')' || char === ']') depth -= 1;
        if (char === ',' && depth === 0) {
          parts.push(current.trim());
          current = '';
        } else {
          current += char;
        }
      }
      return [...parts, current.trim()];
    };
    // The browser writes every nested selector with its & in place, such as
    // `& .note`, so each & stands for the parent rule's selector.
    const resolve = (selector: string, parent: string | null) => (parent === null
      ? selector
      : split(selector).map((part) => part.replaceAll('&', `:is(${parent})`)).join(', '));
    const prelude = (rule: CSSRule) => {
      const open = rule.cssText.indexOf('{');
      return (open < 0 ? rule.cssText : rule.cssText.slice(0, open)).trim();
    };
    const body = (rule: CSSRule) => {
      const open = rule.cssText.indexOf('{');
      return open < 0 ? '' : rule.cssText.slice(open + 1, rule.cssText.lastIndexOf('}'));
    };
    // At-rules whose contents still apply to the selector they sit in. Each
    // is named rather than tested with instanceof, so that an interface this
    // browser lacks cannot throw.
    const keepsSelector = new Set([
      'CSSMediaRule', 'CSSSupportsRule', 'CSSContainerRule', 'CSSLayerBlockRule', 'CSSScopeRule', 'CSSStartingStyleRule',
    ]);
    type AnyRule = CSSRule & { selectorText?: string; style?: CSSStyleDeclaration; cssRules?: CSSRuleList };
    const walk = (rules: CSSRuleList, parent: string | null, atRule: string | null) => {
      for (const rule of rules as Iterable<AnyRule>) {
        const kind = rule.constructor.name;
        let selector = parent;
        let context = atRule;
        if (kind === 'CSSStyleRule') {
          selector = resolve(rule.selectorText!, parent);
        } else if (kind !== 'CSSNestedDeclarations' && !keepsSelector.has(kind)) {
          // @page, @font-face, @property and the like apply to no element.
          context = [atRule, prelude(rule)].filter(Boolean).join(' ');
        }
        const where = { selector: context === null ? selector : null, atRule: context };
        // A style rule, the declarations after or inside a nested rule, and
        // at-rules such as @page and @font-face hold a style. Other at-rules,
        // such as @property and @font-palette-values, keep their descriptors
        // in their own text.
        if (rule.style) found.push({ ...where, block: rule.style.cssText });
        else if (!rule.cssRules) found.push({ ...where, block: body(rule) });
        if (rule.cssRules) walk(rule.cssRules, selector, context);
      }
    };
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text);
    walk(sheet.cssRules, null, null);
    return found;
  }, css);

  return blocks.map(({ selector, atRule, block }) => ({
    selectors: selector === null ? [] : splitTopLevel(selector, ','),
    ...(atRule === null ? {} : { atRule }),
    declarations: declarations(block),
  }));
}

/** Where a rule applies, for messages: its selectors, or its at-rule. */
export function describeRule({ selectors, atRule }: Rule): string {
  return atRule ?? selectors.join(', ');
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
    .replace(/url\((?:"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|[^)]*)\)/g, ' ')
    .replace(/"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'/g, ' ')
    .replace(/var\(\s*--[\w-]+\s*,?/g, '(');
  return {
    hexes: [...rest.matchAll(/#[0-9a-f]+\b/gi)].map((match) => match[0]),
    functions: [...rest.matchAll(/([a-z-]+)\(/gi)].map((match) => match[1].toLowerCase()),
    keywords: [...rest.matchAll(/(?<![\w#-])[a-z-][\w-]*(?![\w(-])/gi)].map((match) => match[0].toLowerCase()),
  };
}
