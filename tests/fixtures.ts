// Shared fixtures for every test that opens a sample page.
//
// The tests open the exact HTML that `just export` wrote to out/samples/,
// served from an origin that never reaches the network. github.setup links
// the theme from jsDelivr, so every request under that prefix is answered
// from local dist/ instead, and unreleased CSS and JS are what the tests see.
// Any other request is blocked and fails the test (Routine choices, Q10).

import { test as base, expect, type Route } from '@playwright/test';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export { expect };

const root = fileURLToPath(new URL('..', import.meta.url));

/**
 * Returns the jsDelivr folder that a setup file links the theme's CSS and JS
 * from: the folder of its dist/github.css link, ending in a slash. Throws when
 * any HTML_HEAD link points somewhere else, because the tests could not then
 * answer it from dist/.
 */
export function readThemePrefix(setup: string): string {
  const links = [...setup.matchAll(/^#\+HTML_HEAD:.*?\b(?:href|src)="([^"]+)"/gim)].map((match) => match[1]);
  const css = links.find((link) => link.endsWith('/dist/github.css'));
  if (!css) throw new Error('github.setup has no HTML_HEAD link to dist/github.css');
  const prefix = css.slice(0, -'github.css'.length);
  const elsewhere = links.filter((link) => !link.startsWith(prefix));
  if (elsewhere.length > 0) {
    throw new Error(`github.setup links files outside ${prefix}: ${elsewhere.join(', ')}`);
  }
  return prefix;
}

/** The jsDelivr folder of the theme's files, read from github.setup. */
export const themePrefix = readThemePrefix(readFileSync(path.join(root, 'github.setup'), 'utf8'));

/** The origin the exported sample pages are served from. The .test domain never resolves. */
export const sampleOrigin = 'http://samples.test/';

/** The name of every sample page: samples/<name>.org, exported to out/samples/<name>.html. */
export const sampleNames = readdirSync(path.join(root, 'samples'))
  .filter((file) => file.endsWith('.org'))
  .map((file) => file.slice(0, -'.org'.length))
  .sort();

/**
 * The local file that answers a request, or undefined when the request would
 * leave the machine. A sample page's own files, such as an image beside it in
 * samples/, are answered from samples/ when the export did not write them.
 */
function localFile(url: string): string | undefined {
  const pathname = (prefix: string) => decodeURIComponent(url.slice(prefix.length).split(/[?#]/)[0]);
  if (url.startsWith(themePrefix)) return path.join(root, 'dist', pathname(themePrefix));
  if (url.startsWith(sampleOrigin)) {
    const exported = path.join(root, 'out', 'samples', pathname(sampleOrigin));
    const source = path.join(root, 'samples', pathname(sampleOrigin));
    return existsSync(exported) || !existsSync(source) ? exported : source;
  }
  return undefined;
}

async function answer(route: Route, strayRequests: string[]) {
  const url = route.request().url();
  const file = localFile(url);
  if (file === undefined) {
    strayRequests.push(`${url} would leave the machine`);
    return route.abort('blockedbyclient');
  }
  if (!existsSync(file)) {
    strayRequests.push(`${url} has no local file at ${path.relative(root, file).split(path.sep).join('/')}`);
    return route.fulfill({ status: 404 });
  }
  return route.fulfill({ path: file });
}

type Fixtures = {
  /** Requests that no local file answered. The test fails unless this is empty when it ends. */
  strayRequests: string[];
  /** Opens out/samples/<name>.html and waits for it to load. */
  openSample: (name: string) => Promise<void>;
};

export const test = base.extend<Fixtures>({
  strayRequests: async ({}, use) => {
    const strayRequests: string[] = [];
    await use(strayRequests);
    expect(strayRequests, 'every request is answered from this checkout').toEqual([]);
  },

  context: async ({ context, strayRequests }, use) => {
    if (!process.env.PW_TEST_CONNECT_WS_ENDPOINT) {
      throw new Error('Run the tests with `just test`, which starts the pinned browser that renders the screenshots.');
    }
    await context.route('**/*', (route) => answer(route, strayRequests));
    await use(context);
  },

  openSample: async ({ page }, use) => {
    await use(async (name) => {
      const file = path.join('out', 'samples', `${name}.html`);
      if (!existsSync(path.join(root, file))) {
        throw new Error(`${file} does not exist. Run \`just export\` first.`);
      }
      await page.goto(`${sampleOrigin}${name}.html`);
    });
  },
});
