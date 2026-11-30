// The live demo, scripts/demo.mjs (Routine choices, Q29). No test runs the
// export or calls jsDelivr: `just demo` does both. These tests check what the
// demo is made of, and need no browser.

import { expect, test } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import {
  addHomeLink, demoPage, demoProblems, homeLink, indexPage, pageTitle, pages, releaseChecks, releasePrefix, served,
  servedProblems, waitUntilServed,
} from '../scripts/demo.mjs';
import { relinkTheme, setupFileUrl } from '../scripts/lib/theme.mjs';
import { sampleNames, themePrefix } from './fixtures';

const root = fileURLToPath(new URL('..', import.meta.url));
const setup = readFileSync(path.join(root, 'github.setup'), 'utf8');
const setupUrl = setupFileUrl(setup);

test('the setup file\'s own URL is the folder above the theme\'s dist/ folder, read from github.setup', () => {
  expect(setupUrl).toBe('https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1/github.setup');
  expect(themePrefix).toBe(setupUrl.replace(/github\.setup$/, 'dist/'));
});

test.describe('the theme files of a release', () => {
  test('are at the release\'s exact version, in place of the range that the setup file links', () => {
    expect(releasePrefix(themePrefix, 'v1.4.2')).toBe('https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1.4.2/dist/');
  });

  test('stop the demo for a tag that is not a release, or a folder with no version', () => {
    for (const tag of ['v1.4', '1.4.2', 'main']) {
      expect(() => releasePrefix(themePrefix, tag), tag).toThrow('is not a release tag');
    }
    expect(() => releasePrefix('https://example.com/theme/dist/', 'v1.4.2')).toThrow('has no version before /dist/');
  });

  test('are checked on jsDelivr at both the range and the exact version, with the setup file at the range', () => {
    const read = (file: string) => Buffer.from(`${file} of v1.4.2`);
    expect(releaseChecks(setup, 'v1.4.2', read).map(({ path: file, url, contents }) => [file, url, contents.toString()])).toEqual([
      ['github.setup', setupUrl, 'github.setup of v1.4.2'],
      ['dist/github.css', `${themePrefix}github.css`, 'dist/github.css of v1.4.2'],
      ['dist/github.js', `${themePrefix}github.js`, 'dist/github.js of v1.4.2'],
      ['dist/github.css', `${releasePrefix(themePrefix, 'v1.4.2')}github.css`, 'dist/github.css of v1.4.2'],
      ['dist/github.js', `${releasePrefix(themePrefix, 'v1.4.2')}github.js`, 'dist/github.js of v1.4.2'],
    ]);
  });
});

test.describe('a sample page in the demo', () => {
  test('names the setup file by its URL, and is otherwise the sample page as it is', () => {
    for (const name of sampleNames) {
      const org = readFileSync(path.join(root, 'samples', `${name}.org`), 'utf8');
      const page = demoPage(org, setupUrl);
      expect(page, name).toContain(`#+SETUPFILE: ${setupUrl}`);
      expect(page, name).not.toContain('../github.setup');
      expect(page.replace(setupUrl, '../github.setup'), name).toBe(org);
    }
  });

  test('keeps the line ending of the setup line', () => {
    const page = demoPage('#+SETUPFILE: ../github.setup\r\n#+TITLE: Tides\r\n', setupUrl);
    expect(page).toBe(`#+SETUPFILE: ${setupUrl}\r\n#+TITLE: Tides\r\n`);
  });

  test('stops the demo when the page does not name the setup file by relative path once', () => {
    expect(() => demoPage('#+TITLE: Tides\n', setupUrl)).toThrow('not once');
    expect(() => demoPage(`#+SETUPFILE: ${setupUrl}\n`, setupUrl)).toThrow('not once');
    expect(() => demoPage('#+SETUPFILE: ../github.setup\n#+SETUPFILE: ../github.setup\n', setupUrl)).toThrow('not once');
  });
});

test.describe('the link back to the index page', () => {
  const exported = '<body>\n<div id="content" class="markdown-body">\n<header>\n<h1 class="title">Alerts</h1>\n</header><nav id="table-of-contents" role="doc-toc">';

  test('is the first thing in a sample page\'s content, above the title', () => {
    expect(addHomeLink(exported)).toBe(exported.replace(
      '<div id="content" class="markdown-body">\n',
      `<div id="content" class="markdown-body">\n${homeLink}\n`,
    ));
  });

  test('links the index page, and is not a <nav>, which would take the sidebar ToC\'s place', () => {
    expect(homeLink).toContain('<a href="index.html">');
    expect(homeLink).not.toMatch(/<nav\b/);
  });

  test('stops the demo when the page does not have its content once', () => {
    expect(() => addHomeLink('<body>\n<p>No content</p>')).toThrow('0 times, not once');
    expect(() => addHomeLink(`${exported}<div id="content">`)).toThrow('2 times, not once');
  });
});

test.describe('the index page', () => {
  const titles = Object.fromEntries(sampleNames.map((name) => [
    name, pageTitle(readFileSync(path.join(root, 'samples', `${name}.org`), 'utf8')),
  ]));

  test('lists every sample page, and no page that is not one', () => {
    expect(pages.map((page) => page.name).sort()).toEqual([...sampleNames].sort());
  });

  test('links each sample page once, and loads the theme by the setup file\'s URL', () => {
    const index = indexPage({ setupUrl, names: sampleNames, titles });
    expect(index.split(/\r?\n/)[0]).toBe(`#+SETUPFILE: ${setupUrl}`);
    for (const name of sampleNames) {
      expect(index.split(`[[file:${name}.html]`).length - 1, name).toBe(1);
    }
  });

  test('names the release, and links the release and its sample pages\' Org source', () => {
    const index = indexPage({ setupUrl, names: sampleNames, titles, tag: 'v1.4.2' });
    expect(index).toContain('[[https://github.com/chrisleaman/org-html-github/releases/tag/v1.4.2][v1.4.2]]');
    expect(index).toContain('https://github.com/chrisleaman/org-html-github/tree/v1.4.2/samples');
  });

  test('says that a release\'s pages load its CSS and JS at its exact version, and shows the setup line at the range', () => {
    const index = indexPage({ setupUrl, names: sampleNames, titles, tag: 'v1.4.2' });
    expect(index).toContain('These pages load the CSS and JS of v1.4.2 itself, at =@1.4.2=');
    expect(index).toContain(`,#+SETUPFILE: ${setupUrl}\n`);
  });

  test('without a release, links the Org source on main', () => {
    const index = indexPage({ setupUrl, names: sampleNames, titles });
    expect(index).toContain('https://github.com/chrisleaman/org-html-github/tree/main/samples');
    expect(index).not.toContain('/releases/');
    expect(index).not.toContain('These pages load');
  });

  test('lists a page that it has nothing to say about by its title, or by its name, after the others', () => {
    const index = indexPage({ setupUrl, names: ['tides', 'alerts', 'currents'], titles: { tides: 'Tide tables' } });
    const items = index.split(/\r?\n/).filter((line) => line.startsWith('- '));
    expect(items).toHaveLength(3);
    expect(items[0]).toContain('[[file:alerts.html]');
    expect(items.slice(1)).toEqual(['- [[file:currents.html][currents]]', '- [[file:tides.html][Tide tables]]']);
  });

  test('leaves out a listed page that the release does not have', () => {
    const index = indexPage({ setupUrl, names: ['alerts'], titles: {} });
    expect(index).toContain('[[file:alerts.html]');
    expect(index).not.toContain('[[file:readme.html]');
  });

  test('a page\'s title is its TITLE keyword, in any case', () => {
    expect(pageTitle('#+SETUPFILE: ../github.setup\r\n#+title: Tide tables\r\n\nText')).toBe('Tide tables');
    expect(pageTitle('No title here')).toBeUndefined();
  });
});

test.describe('the built demo', () => {
  const linkTheme = `<link rel="stylesheet" href="${themePrefix}github.css">\n<script defer src="${themePrefix}github.js"></script>`;
  let outdir: string;

  test.beforeEach(() => {
    outdir = mkdtempSync(path.join(os.tmpdir(), 'org-html-github-demo-'));
    mkdirSync(outdir, { recursive: true });
  });

  test.afterEach(() => {
    rmSync(outdir, { recursive: true, force: true });
  });

  function write(file: string, html: string) {
    writeFileSync(path.join(outdir, file), html);
  }

  test('passes when every page links the theme, and every file that a page loads is there', () => {
    write('index.html', `${linkTheme}<a href="alerts.html">Alerts</a> <a href="code.html#org1234567">Code</a>`);
    write('alerts.html', `${linkTheme}<a href="index.html">Home</a> <a href="#top">Top</a> <img src="tide.svg">`);
    write('code.html', `${linkTheme}${homeLink}<a href="https://example.com/">Elsewhere</a>`);
    write('tide.svg', '<svg/>');
    expect(demoProblems(outdir, ['alerts', 'code'], themePrefix)).toEqual([]);
  });

  test('fails when Org left out the setup file, so that a page does not link the theme', () => {
    write('index.html', `${linkTheme}<a href="alerts.html">Alerts</a>`);
    write('alerts.html', `<p>No theme</p>${homeLink}`);
    expect(demoProblems(outdir, ['alerts'], themePrefix)).toEqual([
      `alerts.html does not link the theme from ${themePrefix}`,
    ]);
  });

  test('fails when a page is missing, the index does not link it, or a page loads a file that is not there', () => {
    write('index.html', `${linkTheme}<a href="alerts.html">Alerts</a>`);
    write('alerts.html', `${linkTheme}${homeLink}<img src="tide.svg">`);
    expect(demoProblems(outdir, ['alerts', 'code'], themePrefix)).toEqual([
      'code.html is missing',
      'index.html does not link code.html',
      'alerts.html loads tide.svg, which is not in the demo',
    ]);
  });

  test('fails when a sample page does not link back to the index, which needs no link to itself', () => {
    write('index.html', `${linkTheme}<a href="alerts.html">Alerts</a>`);
    write('alerts.html', linkTheme);
    expect(demoProblems(outdir, ['alerts'], themePrefix)).toEqual([
      'alerts.html does not link back to index.html',
    ]);
  });

  test('of a release links the release\'s own CSS and JS, and keeps the setup line that the index shows', () => {
    const exact = releasePrefix(themePrefix, 'v1.4.2');
    const shown = `<pre class="src src-org">#+SETUPFILE: ${setupUrl}\n</pre>`;
    write('index.html', relinkTheme(`${linkTheme}${shown}<a href="alerts.html">Alerts</a>`, themePrefix, exact));
    write('alerts.html', relinkTheme(`${linkTheme}${homeLink}`, themePrefix, exact));
    expect(readFileSync(path.join(outdir, 'index.html'), 'utf8')).toContain(shown);
    expect(demoProblems(outdir, ['alerts'], exact)).toEqual([]);
    expect(demoProblems(outdir, ['alerts'], themePrefix)).toEqual([
      `alerts.html does not link the theme from ${themePrefix}`,
      `index.html does not link the theme from ${themePrefix}`,
    ]);
  });

  test('of a release stops when a page does not link the theme, so cannot be relinked', () => {
    expect(() => relinkTheme('<p>No theme</p>', themePrefix, releasePrefix(themePrefix, 'v1.4.2')))
      .toThrow(`The page links nothing under ${themePrefix}`);
  });
});

test.describe('the check that jsDelivr serves the release', () => {
  const files = [
    { path: 'github.setup', url: setupUrl, contents: Buffer.from('#+OPTIONS: toc:3\n') },
    { path: 'dist/github.css', url: `${themePrefix}github.css`, contents: Buffer.from('body{}') },
  ];

  function fakeFetch(bodies: Record<string, { status?: number; body: string; version?: string }>) {
    return async (url: string) => {
      const answer = bodies[url];
      if (!answer) throw new Error('getaddrinfo ENOTFOUND cdn.jsdelivr.net');
      const headers = answer.version ? { 'x-jsd-version': answer.version } : undefined;
      return new Response(answer.body, { status: answer.status ?? 200, headers });
    };
  }

  test('passes when each file is the release\'s, byte for byte', async () => {
    const fetch = fakeFetch({ [files[0].url]: { body: '#+OPTIONS: toc:3\n' }, [files[1].url]: { body: 'body{}' } });
    expect(await servedProblems(files, { fetch })).toEqual([]);
  });

  test('fails on a file that differs, a failed answer and an unreachable jsDelivr, naming the version that jsDelivr serves', async () => {
    const fetch = fakeFetch({ [files[0].url]: { body: '#+OPTIONS: toc:2\n', version: '1.0.0' } });
    expect(await servedProblems(files, { fetch })).toEqual([
      `${files[0].url} is not github.setup of this release: jsDelivr serves version 1.0.0`,
      `${files[1].url}: getaddrinfo ENOTFOUND cdn.jsdelivr.net`,
    ]);
    const notFound = fakeFetch({ [files[0].url]: { status: 404, body: '' }, [files[1].url]: { body: 'body{}' } });
    expect(await servedProblems(files, { fetch: notFound })).toEqual([`${files[0].url}: jsDelivr answered HTTP 404`]);
  });

  /** A jsDelivr that serves the release before for the first `stale` checks of each file, then this release. */
  function laggingFetch(stale: number) {
    const checks = new Map<string, number>();
    return async (url: string) => {
      const count = (checks.get(url) ?? 0) + 1;
      checks.set(url, count);
      const file = files.find((each) => each.url === url)!;
      const body = count <= stale ? 'the release before' : file.contents.toString();
      return new Response(body, { headers: { 'x-jsd-version': count <= stale ? '1.0.0' : '1.0.1' } });
    };
  }

  /** A clock that only the waits and the fetches move, and a wait that records each wait. */
  function fakeTime() {
    const clock = { time: 0, waits: [] as number[] };
    return {
      clock,
      now: () => clock.time,
      sleep: async (ms: number) => { clock.waits.push(ms); clock.time += ms; },
    };
  }

  test('waits for a jsDelivr that lags, checking once a minute, and says so each time', async () => {
    const { clock, now, sleep } = fakeTime();
    const lines: string[] = [];
    const problems = await waitUntilServed(files, { fetch: laggingFetch(2), now, sleep, log: (line: string) => lines.push(line) });
    expect(problems).toEqual([]);
    expect(clock.waits).toEqual([60_000, 60_000]);
    expect(lines).toHaveLength(2);
    expect(lines[0]).toContain('jsDelivr serves version 1.0.0');
    expect(lines[0]).toContain('Checking again in 1 minute, for up to 10 minutes in all');
    expect(lines[1]).toContain('after 1 minute');
  });

  test('gives up after ten minutes, with the problems of its last check', async () => {
    const { clock, now, sleep } = fakeTime();
    const problems = await waitUntilServed(files, { fetch: laggingFetch(99), now, sleep });
    expect(clock.time).toBe(10 * 60_000);
    expect(problems).toEqual(files.map((file) => `${file.url} is not ${file.path} of this release: jsDelivr serves version 1.0.0`));
  });

  test('gives up by its deadline when jsDelivr hangs, each fetch ending at its own timeout', async () => {
    const { clock, now, sleep } = fakeTime();
    const timeouts: number[] = [];
    // Each fetch hangs until its timeout, which moves the clock that far.
    const hangingFetch = async () => {
      clock.time += served.timeout;
      timeouts.push(served.timeout);
      throw new Error('The operation was aborted due to timeout');
    };
    const problems = await waitUntilServed(files, { fetch: hangingFetch, now, sleep });
    expect(problems).toEqual(files.map((file) => `${file.url}: The operation was aborted due to timeout`));
    expect(clock.time).toBeLessThanOrEqual(served.deadline + files.length * served.timeout);
  });

  test('fails well inside the demo job\'s timeout, even when every fetch hangs', () => {
    const workflow = parse(readFileSync(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8'));
    const jobTimeout = workflow.jobs.demo['timeout-minutes'] * 60_000;
    expect(served.timeout).toBeLessThanOrEqual(15_000);
    // Every file of a release, checked one after another, after the deadline.
    const checks = releaseChecks(setup, 'v1.4.2', () => Buffer.alloc(0)).length;
    expect(served.deadline + checks * served.timeout).toBeLessThanOrEqual(jobTimeout / 2);
  });

  test('does not wait when jsDelivr serves the release at once', async () => {
    const { clock, now, sleep } = fakeTime();
    expect(await waitUntilServed(files, { fetch: laggingFetch(0), now, sleep })).toEqual([]);
    expect(clock.waits).toEqual([]);
  });
});

test.describe('just demo', () => {
  function dryRun(...args: string[]) {
    const result = spawnSync('just', ['--dry-run', 'demo', ...args], { cwd: root, encoding: 'utf8' });
    if (result.error) throw result.error;
    return result;
  }

  test('builds from the checkout with no tag, and from a release with a release tag', () => {
    expect(dryRun().stderr.trim()).toBe('node scripts/demo.mjs');
    expect(dryRun('v1.0.0').stderr.trim()).toBe('node scripts/demo.mjs --release v1.0.0');
  });

  test('refuses anything else before a shell sees it', () => {
    for (const tag of ['v1.0', 'main', 'v1.0.0\'; echo hacked; \'', 'v1.0.0 --other']) {
      const result = dryRun(tag);
      expect(result.status, tag).not.toBe(0);
      expect(result.stderr, tag).toContain('is not a release tag, such as v1.0.0');
      // A dry run prints each command that it would run at the start of a line.
      expect(`${result.stdout}${result.stderr}`, tag).not.toMatch(/^node /m);
    }
  });
});
