// Alerts (Routine choices, Q3): Org's note, tip, important, warning and
// caution blocks look like GitHub's alert of the same name. Each block on the
// alerts sample page is compared, pixel for pixel, with GitHub's own markup
// for that alert, swapped into its place and styled by the upstream CSS alone.
//
// Alerts are CSS only, so the theme's JS is off for the tests here, except
// where another feature's JS reshapes what an alert holds.

import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Browser, Locator, Page } from '@playwright/test';
import { build } from '../scripts/build.mjs';
import { expect, test } from './fixtures';

test.use({ javaScriptEnabled: false });

/** GitHub's five alerts, each with its title and the 16px Octicon that GitHub draws beside it. */
const alerts = [
  {
    type: 'note',
    title: 'Note',
    octicon: 'info',
    path: 'M0 8a8 8 0 1 1 16 0A8 8 0 0 1 0 8Zm8-6.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13ZM6.5 7.75A.75.75 0 0 1 7.25 7h1a.75.75 0 0 1 .75.75v2.75h.25a.75.75 0 0 1 0 1.5h-2a.75.75 0 0 1 0-1.5h.25v-2h-.25a.75.75 0 0 1-.75-.75ZM8 6a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
  },
  {
    type: 'tip',
    title: 'Tip',
    octicon: 'light-bulb',
    path: 'M8 1.5c-2.363 0-4 1.69-4 3.75 0 .984.424 1.625.984 2.304l.214.253c.223.264.47.556.673.848.284.411.537.896.621 1.49a.75.75 0 0 1-1.484.211c-.04-.282-.163-.547-.37-.847a8.456 8.456 0 0 0-.542-.68c-.084-.1-.173-.205-.268-.32C3.201 7.75 2.5 6.766 2.5 5.25 2.5 2.31 4.863 0 8 0s5.5 2.31 5.5 5.25c0 1.516-.701 2.5-1.328 3.259-.095.115-.184.22-.268.319-.207.245-.383.453-.541.681-.208.3-.33.565-.37.847a.751.751 0 0 1-1.485-.212c.084-.593.337-1.078.621-1.489.203-.292.45-.584.673-.848.075-.088.147-.173.213-.253.561-.679.985-1.32.985-2.304 0-2.06-1.637-3.75-4-3.75ZM5.75 12h4.5a.75.75 0 0 1 0 1.5h-4.5a.75.75 0 0 1 0-1.5ZM6 15.25a.75.75 0 0 1 .75-.75h2.5a.75.75 0 0 1 0 1.5h-2.5a.75.75 0 0 1-.75-.75Z',
  },
  {
    type: 'important',
    title: 'Important',
    octicon: 'report',
    path: 'M0 1.75C0 .784.784 0 1.75 0h12.5C15.216 0 16 .784 16 1.75v9.5A1.75 1.75 0 0 1 14.25 13H8.06l-2.573 2.573A1.458 1.458 0 0 1 3 14.543V13H1.75A1.75 1.75 0 0 1 0 11.25Zm1.75-.25a.25.25 0 0 0-.25.25v9.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h6.5a.25.25 0 0 0 .25-.25v-9.5a.25.25 0 0 0-.25-.25Zm7 2.25v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 9a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  },
  {
    type: 'warning',
    title: 'Warning',
    octicon: 'alert',
    path: 'M6.457 1.047c.659-1.234 2.427-1.234 3.086 0l6.082 11.378A1.75 1.75 0 0 1 14.082 15H1.918a1.75 1.75 0 0 1-1.543-2.575Zm1.763.707a.25.25 0 0 0-.44 0L1.698 13.132a.25.25 0 0 0 .22.368h12.164a.25.25 0 0 0 .22-.368Zm.53 3.996v2.5a.75.75 0 0 1-1.5 0v-2.5a.75.75 0 0 1 1.5 0ZM9 11a1 1 0 1 1-2 0 1 1 0 0 1 2 0Z',
  },
  {
    type: 'caution',
    title: 'Caution',
    octicon: 'stop',
    path: 'M4.47.22A.749.749 0 0 1 5 0h6c.199 0 .389.079.53.22l4.25 4.25c.141.14.22.331.22.53v6a.749.749 0 0 1-.22.53l-4.25 4.25A.749.749 0 0 1 11 16H5a.749.749 0 0 1-.53-.22L.22 11.53A.749.749 0 0 1 0 11V5c0-.199.079-.389.22-.53Zm.84 1.28L1.5 5.31v5.38l3.81 3.81h5.38l3.81-3.81V5.31L10.69 1.5ZM8 4a.75.75 0 0 1 .75.75v3.5a.75.75 0 0 1-1.5 0v-3.5A.75.75 0 0 1 8 4Zm0 8a1 1 0 1 1 0-2 1 1 0 0 1 0 2Z',
  },
] as const;

type Alert = (typeof alerts)[number];

/** An element's box in page coordinates, for a screenshot of that part of the page. */
function pageBox(element: Locator) {
  return element.evaluate((element) => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x: x + window.scrollX, y: y + window.scrollY, width, height };
  });
}

/**
 * The bar, title and icon of an Org alert, read from its box and its ::before
 * and ::after boxes, and the icon's box within the alert's box.
 */
function describeOrgAlert(block: Locator) {
  return block.evaluate((element) => {
    const box = getComputedStyle(element);
    const title = getComputedStyle(element, '::before');
    const icon = getComputedStyle(element, '::after');
    return {
      bar: `${box.borderLeftWidth} ${box.borderLeftStyle} ${box.borderLeftColor}`,
      title: title.content,
      titleColour: title.color,
      iconColour: icon.backgroundColor,
      icon: icon.maskImage,
      iconBox: {
        x: parseFloat(box.borderLeftWidth) + parseFloat(icon.left),
        y: parseFloat(box.borderTopWidth) + parseFloat(icon.top),
        width: parseFloat(icon.width),
        height: parseFloat(icon.height),
      },
    };
  });
}

/** The same for GitHub's alert, read from its title paragraph and its Octicon. */
function describeGitHubAlert(alert: Locator) {
  return alert.evaluate((element) => {
    const box = getComputedStyle(element);
    const title = element.querySelector('.markdown-alert-title') as HTMLElement;
    return {
      bar: `${box.borderLeftWidth} ${box.borderLeftStyle} ${box.borderLeftColor}`,
      title: JSON.stringify(title.textContent),
      titleColour: getComputedStyle(title).color,
      iconColour: getComputedStyle(title.querySelector('svg') as SVGElement).fill,
    };
  });
}

/**
 * Replaces an Org block with GitHub's markup for the alert, holding the same
 * content, as github.com renders `> [!NOTE]` in a README. GitHub wraps a code
 * block's <pre> in div.highlight where ox-html uses div.org-src-container, so
 * the content takes GitHub's wrapper. The GitHub alert takes the block's place
 * in the page, so both render at the same sub-pixel position. Returns the new
 * element.
 */
async function swapInGitHubAlert(page: Page, block: Locator, { type, title, octicon, path }: Alert) {
  const id = `github-${await block.evaluate((element) => element.id)}`;
  await block.evaluate((element, markup) => {
    const content = element.innerHTML.replaceAll('<div class="org-src-container">', '<div class="highlight">');
    element.outerHTML = markup.replace('CONTENT', content);
  }, [
    `<div id="${id}" class="markdown-alert markdown-alert-${type}">`,
    `<p class="markdown-alert-title"><svg class="octicon octicon-${octicon} mr-2" viewBox="0 0 16 16" version="1.1" width="16" height="16" aria-hidden="true"><path d="${path}"></path></svg>${title}</p>`,
    'CONTENT</div>',
  ].join(''));
  return page.locator(`#${id}`);
}

/** A box within a screenshot, in pixels from its top left corner. */
type Box = { x: number; y: number; width: number; height: number };

/**
 * Counts the pixels of two screenshots of the same size that differ by more
 * than 8 in 255 in any channel, or by more than 24 inside the icon's box. An
 * Octicon drawn through a CSS mask and the same path drawn as inline SVG
 * differ at a few edge pixels, by up to 18, by where the icon falls between
 * pixels. Anything that moves by a pixel, a background of another colour, and
 * text smoothed another way, differ by more. The test page runs without JS,
 * so a blank page of its own decodes the images.
 */
async function differingPixels(browser: Browser, a: Buffer, b: Buffer, iconBox: Box) {
  const page = await browser.newPage();
  try {
    return await page.evaluate(async ({ images, iconBox }) => {
      const [first, second] = await Promise.all(images.map(async (base64) => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${base64}`)).blob());
        const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
        context.drawImage(image, 0, 0);
        return context.getImageData(0, 0, image.width, image.height);
      }));
      // The icon's box, a pixel wider on each side, because it can start part way into a pixel.
      const [left, top] = [Math.floor(iconBox.x) - 1, Math.floor(iconBox.y) - 1];
      const [right, bottom] = [Math.ceil(iconBox.x + iconBox.width), Math.ceil(iconBox.y + iconBox.height)];
      let differing = 0;
      for (let y = 0; y < first.height; y++) {
        for (let x = 0; x < first.width; x++) {
          const pixel = (y * first.width + x) * 4;
          const channels = [0, 1, 2, 3].map((channel) => Math.abs(first.data[pixel + channel] - second.data[pixel + channel]));
          const tolerance = x >= left && x <= right && y >= top && y <= bottom ? 24 : 8;
          if (Math.max(...channels) > tolerance) differing += 1;
        }
      }
      return differing;
    }, { images: [a.toString('base64'), b.toString('base64')], iconBox });
  } finally {
    await page.close();
  }
}

for (const colorScheme of ['light', 'dark'] as const) {
  test.describe(`${colorScheme} mode`, () => {
    test.use({ colorScheme });

    for (const alert of alerts) {
      test(`each ${alert.type} block looks like GitHub's ${alert.title} alert`, async ({ browser, page, openSample }) => {
        await openSample('alerts');
        // Org keeps a block name's case in the class, so #+BEGIN_CAUTION exports as class="CAUTION".
        const ids = await page.locator(`#content div:is(.${alert.type}, .${alert.type.toUpperCase()})`)
          .evaluateAll((blocks) => blocks.map((block) => block.id));
        expect(ids.length, `the sample page has a ${alert.type} block`).toBeGreaterThan(0);

        for (const id of ids) {
          const block = page.locator(`#${id}`);
          const org = await describeOrgAlert(block);
          const box = await pageBox(block);
          const orgPixels = await page.screenshot({ fullPage: true, clip: box });

          const githubAlert = await swapInGitHubAlert(page, block, alert);
          expect(await pageBox(githubAlert), 'the size of the alert').toEqual(box);
          const github = await describeGitHubAlert(githubAlert);
          expect(org.bar, 'the coloured bar').toBe(github.bar);
          expect(org.title, 'the title').toBe(github.title);
          expect(org.titleColour, 'the title colour').toBe(github.titleColour);
          expect(org.iconColour, 'the icon colour').toBe(github.iconColour);
          expect(org.icon, `the ${alert.octicon} Octicon`).toContain(alert.path);

          // The whole alert, pixel for pixel: the icon's shape and place, the
          // title's font and spacing, and the content's margins.
          const githubPixels = await page.screenshot({ fullPage: true, clip: box });
          expect(await differingPixels(browser, orgPixels, githubPixels, org.iconBox), 'pixels that differ from the GitHub alert').toBe(0);
        }
      });
    }

    test('each alert has the page\'s own background, opaque', async ({ page, openSample }) => {
      await openSample('alerts');
      const { pageBackground, alerts } = await page.locator('#content').evaluate((content) => ({
        pageBackground: getComputedStyle(content).backgroundColor,
        alerts: [...content.querySelectorAll('div:is(.note, .tip, .important, .warning, .caution, .CAUTION)')]
          .map((alert) => getComputedStyle(alert).backgroundColor),
      }));
      // Opaque, so that Chromium keeps the alert's text sharp on the layer it gives a positioned alert.
      expect(pageBackground, 'the page background is opaque').toMatch(/^rgb\(/);
      expect(alerts.length).toBeGreaterThan(0);
      expect(alerts).toEqual(Array(alerts.length).fill(pageBackground));
    });
  });
}

test('each alert type has its own colour and icon', async ({ page, openSample }) => {
  await openSample('alerts');
  const looks = await page.locator('#content').evaluate((content, types) => types.map((type) => {
    const block = content.querySelector(`div.${type}`) as HTMLElement;
    return `${getComputedStyle(block).borderLeftColor} ${getComputedStyle(block, '::after').maskImage}`;
  }), alerts.map(({ type }) => type));
  expect(new Set(looks).size).toBe(alerts.length);
});

// ox-html wraps a code block's <pre> in a div, and the theme's code-block
// script wraps it once more, in a frame with a toolbar. So the pre's own
// margin is not the alert's last child's, with the theme's JS off or on.
for (const javaScriptEnabled of [false, true]) {
  test.describe(`with the theme's JS ${javaScriptEnabled ? 'on' : 'off'}`, () => {
    test.use({ javaScriptEnabled });

    test('the last element of each alert sits on its bottom padding, a code block too', async ({ page, openSample }) => {
      await openSample('alerts');
      const gaps = await page.locator('#content div:is(.note, .tip, .important, .warning, .caution, .CAUTION)').evaluateAll((blocks) => blocks.map((block) => {
        // The innermost block that ends the alert: a wrapper with no bottom
        // padding or border shows nothing of its own below its last child.
        let last = block.lastElementChild as HTMLElement;
        const path = [last.className || last.localName];
        for (;;) {
          const style = getComputedStyle(last);
          const child = last.lastElementChild as HTMLElement | null;
          if (!child || parseFloat(style.paddingBottom) > 0 || parseFloat(style.borderBottomWidth) > 0) break;
          if (getComputedStyle(child).display.startsWith('inline')) break;
          last = child;
          path.push(last.className || last.localName);
        }
        const style = getComputedStyle(block);
        const contentBottom = block.getBoundingClientRect().bottom - parseFloat(style.borderBottomWidth) - parseFloat(style.paddingBottom);
        return { last: path.join(' > '), gap: contentBottom - last.getBoundingClientRect().bottom };
      }));
      expect(gaps.some(({ last }) => last.startsWith('org-src-container')), 'the sample page ends an alert with a code block').toBe(true);
      for (const { last, gap } of gaps) expect(gap, `the space under ${last}`).toBeCloseTo(0);
    });
  });
}

test('a heading or a rule in an alert has the space above it that GitHub gives it', async ({ page, openSample }) => {
  await openSample('alerts');
  // Org exports no heading inside a block, but an export block can hold one, and ----- makes a rule.
  const content = '<p>One</p><h3>Two</h3><p>Three</p><hr><p>Four</p>';
  const layouts = await page.locator('#content').evaluate((root, content) => {
    root.insertAdjacentHTML('beforeend', [
      `<div class="note" id="spacing-org">${content}</div>`,
      `<div class="markdown-alert markdown-alert-note" id="spacing-github"><p class="markdown-alert-title">Note</p>${content}</div>`,
    ].join(''));
    return ['spacing-org', 'spacing-github'].map((id) => {
      const alert = document.getElementById(id) as HTMLElement;
      const top = alert.getBoundingClientRect().top;
      return [...alert.querySelectorAll(':scope > :not(.markdown-alert-title)')]
        .map((element) => `${element.localName} at ${element.getBoundingClientRect().top - top}`);
    });
  }, content);
  expect(layouts[0]).toEqual(layouts[1]);
  // The heading's 24px top margin and the paragraph's 16px bottom margin collapse to 24px, as on GitHub.
  const [paragraph, heading] = await page.locator('#spacing-org').evaluate((alert) => [...alert.children].slice(0, 2).map((element) => element.getBoundingClientRect()));
  expect(heading.top - paragraph.bottom).toBe(24);
});

test('a div that is not one of the five alerts stays plain', async ({ page, openSample }) => {
  await openSample('alerts');
  const plain = await page.locator('#content').evaluate((content) => {
    // Another special block, and a class that only starts with an alert's name.
    content.insertAdjacentHTML('beforeend', '<div class="summary" id="plain-1"><p>One</p></div><div class="notes" id="plain-2"><p>Two</p></div>');
    return ['plain-1', 'plain-2'].map((id) => {
      const element = document.getElementById(id) as HTMLElement;
      return { border: getComputedStyle(element).borderLeftStyle, title: getComputedStyle(element, '::before').content };
    });
  });
  expect(plain).toEqual([
    { border: 'none', title: 'none' },
    { border: 'none', title: 'none' },
  ]);
});

test('the icons keep the Octicons notice, in LICENSE and in the built CSS that jsDelivr serves alone', async () => {
  const licence = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8');
  expect(licence).toContain('Octicons (https://github.com/primer/octicons)');
  expect(licence).toContain('Copyright (c) 2026 GitHub Inc.');
  const outdir = mkdtempSync(path.join(os.tmpdir(), 'org-html-github-build-'));
  try {
    await build({ outdir });
    expect(readFileSync(path.join(outdir, 'github.css'), 'utf8')).toContain('/*! Alert icons from Octicons (c) GitHub Inc., MIT. See LICENSE. */');
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
});
