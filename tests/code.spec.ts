// Code blocks (decision 7 and Routine choices, Q3), checked on the code
// sample pages: syntax colours from htmlize's classes, inline colours
// removed, and each source block's language label and copy button.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Page } from '@playwright/test';
import { expect, test } from './fixtures';

const root = fileURLToPath(new URL('..', import.meta.url));

type SyntaxRule = { selectors: string[]; colours: Record<string, string> };

/**
 * The rules of src/css/org-syntax.css: each rule's selectors, and the
 * upstream variable that each of its colour properties names. The partial is
 * plain CSS with no nesting, so a small parser is enough.
 */
function syntaxRules(): SyntaxRule[] {
  const css = readFileSync(path.join(root, 'src/css/org-syntax.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, body]) => ({
    selectors: prelude.split(',').map((selector) => selector.trim()),
    colours: Object.fromEntries(body.split(';')
      .map((declaration) => declaration.split(':').map((part) => part.trim()))
      .filter(([property]) => property === 'color' || property === 'background-color')
      .map(([property, value]) => [property, value.match(/^var\((--[\w-]+)\)$/)![1]])),
  }));
}

/** The code in the first source block of samples/<name>.org that names `language`, as the Org file holds it. */
function orgSource(name: string, language: string): string {
  const org = readFileSync(path.join(root, 'samples', `${name}.org`), 'utf8').replace(/\r\n/g, '\n');
  return org.match(new RegExp(`^#\\+begin_src ${language}\\b.*\\n([\\s\\S]*?)\\n#\\+end_src`, 'm'))![1];
}

/**
 * The Clipboard API exists only in a secure context, and the fixtures serve
 * the sample pages over plain HTTP. This opens a sample page from an HTTPS
 * origin instead, which the browser treats as secure, and lets the page read
 * and write the clipboard. The page's other requests still go through the
 * fixtures.
 */
const secureOrigin = 'https://samples.test';

async function openSecureSample(page: Page, name: string) {
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: secureOrigin });
  await page.route(`${secureOrigin}/**`, (route) => route.fulfill({
    path: path.join(root, 'out', 'samples', new URL(route.request().url()).pathname),
  }));
  await page.goto(`${secureOrigin}/${name}.html`);
}

function clipboard(page: Page) {
  return page.evaluate(() => navigator.clipboard.readText());
}

/** The opacity of the toolbar of the block that holds `pre`. */
function toolbarOpacity(page: Page, index: number) {
  return page.locator('pre.src').nth(index)
    .evaluate((pre) => getComputedStyle(pre.closest('.code-frame')!.querySelector('.code-toolbar')!).opacity);
}

test.describe('syntax colours', () => {
  const rules = syntaxRules();

  test('every class that the Org layer colours appears in the code sample', async ({ page, openSample }) => {
    await openSample('code');
    const missing = await page.evaluate(
      (selectors) => selectors.filter((selector) => !document.querySelector(selector)),
      rules.flatMap(({ selectors }) => selectors),
    );
    expect(missing, 'selectors that match nothing in samples/code.org').toEqual([]);
  });

  test('each class takes its upstream colour, and the colour changes with light and dark mode', async ({ page, openSample }) => {
    await openSample('code');
    const checks = rules.flatMap(({ selectors, colours }) => selectors.flatMap((selector) =>
      Object.entries(colours).map(([property, variable]) => ({ selector, property, variable }))));
    expect(checks.length).toBeGreaterThan(0);

    const measure = () => page.evaluate((list) => list.map(({ selector, property, variable }) => {
      const element = document.querySelector(selector)!;
      // A probe in the content resolves the variable to the colour it names now.
      const probe = document.createElement('span');
      probe.style.setProperty(property, `var(${variable})`);
      document.querySelector('.markdown-body')!.append(probe);
      const expected = getComputedStyle(probe).getPropertyValue(property);
      probe.remove();
      const defined = getComputedStyle(document.querySelector('.markdown-body')!).getPropertyValue(variable).trim() !== '';
      return { selector, property, variable, defined, expected, actual: getComputedStyle(element).getPropertyValue(property) };
    }), checks);

    await page.emulateMedia({ colorScheme: 'light' });
    const light = await measure();
    await page.emulateMedia({ colorScheme: 'dark' });
    const dark = await measure();

    for (const [mode, results] of [['light', light], ['dark', dark]] as const) {
      expect(results.filter(({ defined }) => !defined).map(({ variable }) => variable), `undefined in ${mode} mode`).toEqual([]);
      expect(
        results.filter(({ expected, actual }) => expected !== actual).map(({ selector, property }) => `${selector} ${property}`),
        `${mode} mode`,
      ).toEqual([]);
    }
    const unchanged = light.filter((result, index) => result.actual === dark[index].actual);
    expect(unchanged.map(({ selector, property }) => `${selector} ${property}`), 'the same in both modes').toEqual([]);
  });

  test('inline source blocks take the same colours', async ({ page, openSample }) => {
    await openSample('code');
    const inline = page.locator('code.src .org-string');
    const block = page.locator('pre.src .org-string').first();
    const colour = (locator: typeof block) => locator.evaluate((element) => getComputedStyle(element).color);
    expect(await colour(inline)).toBe(await colour(block));
  });

  test('every line number looks the same, inside a coloured span or not', async ({ page, openSample }) => {
    await openSample('code');
    const numbers = await page.locator('.src .linenr').evaluateAll((list) => list.map((number) => {
      const style = getComputedStyle(number);
      return {
        look: JSON.stringify([style.color, style.fontWeight, style.fontStyle, style.backgroundColor]),
        inside: number.parentElement!.className,
      };
    }));
    // ox-html puts a number inside a span that runs across the end of the
    // line before: here a bold Org title, a comment and coloured diff lines.
    expect(numbers.map(({ inside }) => inside)).toEqual(expect.arrayContaining([
      'org-org-document-title', 'org-comment', 'org-diff-removed', 'org-diff-added',
    ]));
    expect([...new Set(numbers.map(({ look }) => look))]).toHaveLength(1);
  });
});

test.describe('inline colours', () => {
  test('a page exported with inline colours shows plain code once the JS runs', async ({ page, openSample }) => {
    await openSample('code-inline');
    await expect(page.locator('.src [style]')).toHaveCount(0);
    const colours = await page.locator('pre.src').evaluateAll((blocks) => blocks.map((block) => ({
      block: getComputedStyle(block).color,
      spans: [...new Set([...block.querySelectorAll('span')].map((span) => getComputedStyle(span).color))],
    })));
    expect(colours.length).toBeGreaterThan(0);
    for (const { block, spans } of colours) expect(spans).toEqual([block]);
  });
});

test.describe('without JS', () => {
  test.use({ javaScriptEnabled: false });

  test('code blocks keep their colours and have no toolbar', async ({ page, openSample }) => {
    await openSample('code');
    await expect(page.locator('.code-toolbar')).toHaveCount(0);
    const python = page.locator('pre.src-python');
    await expect(python).toContainText('def is_high(self, datum: float) -> bool:');
    const keyword = await python.locator('.org-keyword').first().evaluate((element) => getComputedStyle(element).color);
    expect(keyword).not.toBe(await python.evaluate((element) => getComputedStyle(element).color));
  });

  test('the inline-colour sample does hold inline colours', async ({ page, openSample }) => {
    await openSample('code-inline');
    expect(await page.locator('pre.src span[style*="color"]').count()).toBeGreaterThan(5);
  });
});

test.describe('language label', () => {
  test('each block is labelled with the language it names, and a block that names none has no label', async ({ page, openSample }) => {
    await openSample('code');
    const labels = await page.locator('pre.src').evaluateAll((blocks) => blocks.map(
      (block) => block.closest('.code-frame')?.querySelector('.code-language')?.textContent ?? null,
    ));
    expect(labels).toEqual(['python', 'emacs-lisp', 'org', 'sh', 'c', 'diff', null]);
  });

  test('the caption stays above the block, outside its frame', async ({ page, openSample }) => {
    await openSample('code');
    const caption = page.locator('.org-src-name');
    await expect(caption).toHaveText('Listing 1: Reading a station file');
    await expect(caption.locator('xpath=following-sibling::*[1]')).toHaveClass('code-frame');
  });

  test('the toolbar shows while the pointer is over the block', async ({ page, openSample }) => {
    await openSample('code');
    expect(await toolbarOpacity(page, 0)).toBe('0');
    await page.locator('pre.src').first().hover();
    expect(await toolbarOpacity(page, 0)).toBe('1');
    await page.mouse.move(0, 0);
    expect(await toolbarOpacity(page, 0)).toBe('0');
  });

  test('a page outside a secure context has labels but no copy buttons', async ({ page, openSample }) => {
    await openSample('code');
    expect(await page.evaluate(() => window.isSecureContext)).toBe(false);
    await expect(page.locator('.code-language')).toHaveCount(6);
    await expect(page.locator('.code-copy')).toHaveCount(0);
    await expect(page.getByRole('status')).toHaveCount(0);
  });
});

test.describe('copy button', () => {
  test('every block has one', async ({ page }) => {
    await openSecureSample(page, 'code');
    await expect(page.locator('.code-frame')).toHaveCount(7);
    await expect(page.locator('.code-frame .code-copy')).toHaveCount(7);
  });

  test('it is named for the block\'s language, or for code when the block names none', async ({ page }) => {
    await openSecureSample(page, 'code');
    const names = await page.locator('.code-copy').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label')));
    expect(names).toEqual([
      'Copy python code', 'Copy emacs-lisp code', 'Copy org code', 'Copy sh code', 'Copy c code', 'Copy diff code', 'Copy code',
    ]);
  });

  test('it copies the block\'s code, without its line numbers, and says so for two seconds', async ({ page }) => {
    await page.clock.install();
    await openSecureSample(page, 'code');
    const python = page.locator('.code-frame', { has: page.locator('pre.src-python') });
    const button = python.getByRole('button');
    const status = python.getByRole('status');
    await expect(status).toHaveText('');

    await python.hover();
    await button.click();
    await expect.poll(() => clipboard(page)).toBe(orgSource('code', 'python'));
    await expect(status).toHaveText('Copied');
    await expect(button).toHaveClass('code-copy copied');
    await expect(button).toHaveAccessibleName('Copy python code');

    await page.clock.runFor(2000);
    await expect(status).toHaveText('');
    await expect(button).toHaveClass('code-copy');
  });

  test('a copy that fails says so for two seconds', async ({ page }) => {
    await page.clock.install();
    await openSecureSample(page, 'code');
    await page.evaluate(() => {
      navigator.clipboard.writeText = () => Promise.reject(new DOMException('Write permission denied.', 'NotAllowedError'));
    });
    const python = page.locator('.code-frame', { has: page.locator('pre.src-python') });
    const button = python.getByRole('button');
    const status = python.getByRole('status');

    await python.hover();
    await button.click();
    await expect(status).toHaveText('Copy failed');
    await expect(button).toHaveClass('code-copy failed');

    await page.clock.runFor(2000);
    await expect(status).toHaveText('');
    await expect(button).toHaveClass('code-copy');
  });

  test('the status is kept off the screen', async ({ page }) => {
    await openSecureSample(page, 'code');
    const box = await page.getByRole('status').first().boundingBox();
    expect(box).toMatchObject({ width: 1, height: 1 });
  });

  test('it copies an Org block as the block shows it', async ({ page }) => {
    await openSecureSample(page, 'code');
    const org = page.locator('.code-frame', { has: page.locator('pre.src-org') });
    await org.hover();
    await org.getByRole('button').click();
    // The Org file escapes the lines that start with * or #+ with a comma,
    // which the export drops. Org hides a link's brackets and target in an
    // Org buffer, and htmlize leaves hidden text out, so the block shows a
    // link as its description alone.
    const shown = orgSource('code', 'org')
      .replace(/^,(?=\*|#\+)/gm, '')
      .replace(/\[\[[^\]]+\]\[([^\]]+)\]\]/g, '$1');
    await expect.poll(() => clipboard(page)).toBe(shown);
  });

  test('it is reached with the keyboard, shows on focus and copies on Enter', async ({ page }) => {
    await openSecureSample(page, 'code');
    // A click on the caption above the first block moves the point that Tab
    // starts from there, as it does for a reader, whatever comes before it.
    await page.locator('.org-src-name').first().click();
    await page.mouse.move(0, 0);
    await page.keyboard.press('Tab');
    const button = page.locator('.code-copy').first();
    await expect(button).toBeFocused();
    expect(await toolbarOpacity(page, 0)).toBe('1');

    await page.keyboard.press('Enter');
    await expect.poll(() => clipboard(page)).toBe(orgSource('code', 'python'));

    await page.keyboard.press('Tab');
    await expect(page.locator('.code-copy').nth(1)).toBeFocused();
    expect(await toolbarOpacity(page, 0)).toBe('0');
    expect(await toolbarOpacity(page, 1)).toBe('1');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test(`the toolbar on hover and after a copy, in ${colorScheme} mode`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await openSecureSample(page, 'code');
      const frame = page.locator('.code-frame', { has: page.locator('pre.src-emacs-lisp') });
      await frame.hover();
      await expect(frame).toHaveScreenshot(`toolbar-${colorScheme}.png`);
      await frame.getByRole('button').click();
      await expect(frame.getByRole('status')).toHaveText('Copied');
      // After a copy, Chromium draws the button's rounded corners one of two
      // ways from run to run, up to 2 levels apart in a channel, which a
      // threshold of 0.0043 still flags. 0.01 lets that through and still
      // fails a 15% tint of the success colours, which any threshold under
      // 0.05 flags (#16).
      await expect(frame).toHaveScreenshot(`copied-${colorScheme}.png`, { threshold: 0.01 });
    });
  }
});

test.describe('on a touch screen', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  test('the toolbar always shows, above the first line of code', async ({ page }) => {
    await openSecureSample(page, 'code');
    expect(await page.evaluate(() => matchMedia('(hover: none)').matches)).toBe(true);
    const frames = await page.locator('.code-frame').evaluateAll((list) => list.map((frame) => {
      const toolbar = frame.querySelector('.code-toolbar')!;
      // The box of the first character of code, which is on the first line.
      const walker = document.createTreeWalker(frame.querySelector('pre')!, NodeFilter.SHOW_TEXT, {
        acceptNode: (node) => (node.parentElement!.closest('.linenr') || !node.textContent!.trim()
          ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      const text = walker.nextNode()!;
      const range = document.createRange();
      range.setStart(text, text.textContent!.search(/\S/));
      range.setEnd(text, text.textContent!.search(/\S/) + 1);
      return {
        language: frame.querySelector('.code-language')?.textContent ?? '',
        opacity: getComputedStyle(toolbar).opacity,
        toolbarBottom: toolbar.getBoundingClientRect().bottom,
        firstLineTop: range.getBoundingClientRect().top,
      };
    }));
    expect(frames).toHaveLength(7);
    for (const { language, opacity, toolbarBottom, firstLineTop } of frames) {
      expect(opacity, language).toBe('1');
      expect(toolbarBottom, language).toBeLessThanOrEqual(firstLineTop);
    }
  });
});
