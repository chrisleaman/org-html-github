// The release job's jsDelivr purge, scripts/purge.mjs (decision 4 and Routine
// choices, Q12). No test calls jsDelivr: each one hands the purge a stand-in
// for fetch. These tests need no browser.

import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { errorAnnotation, purge, purgeProblems, purgeUrls } from '../scripts/purge.mjs';

const setup = readFileSync(fileURLToPath(new URL('../github.setup', import.meta.url)), 'utf8');
const urls = purgeUrls(setup);

/** jsDelivr's answer to a purge of one file, as its purge API writes it. */
function answer(url: string, entry: object = {}, fields: object = {}) {
  const file = new URL(url).pathname;
  return JSON.stringify({
    id: 'aBcDeFgHiJkLmNoP',
    status: 'finished',
    timestamp: '2026-11-29T12:00:00.000Z',
    paths: { [file]: { throttled: false, providers: { CF: true, FY: true, GC: true }, ...entry } },
    ...fields,
  });
}

/** A stand-in for fetch that answers each URL from `answers`, and records each URL that it is called with. */
function fakeFetch(answers: (url: string) => { status?: number; body: string }) {
  const calls: string[] = [];
  const fetch = async (url: string) => {
    calls.push(url);
    const { status = 200, body } = answers(url);
    return new Response(body, { status });
  };
  return { fetch, calls };
}

test('the purge covers the @1 URLs of github.setup, dist/github.css and dist/github.js, read from github.setup', () => {
  expect(urls).toEqual([
    'https://purge.jsdelivr.net/gh/chrisleaman/org-html-github@1/github.setup',
    'https://purge.jsdelivr.net/gh/chrisleaman/org-html-github@1/dist/github.css',
    'https://purge.jsdelivr.net/gh/chrisleaman/org-html-github@1/dist/github.js',
  ]);
});

test('a setup file that links the theme from somewhere other than jsDelivr\'s /gh/ path has nothing to purge', () => {
  const elsewhere = setup.replaceAll('https://cdn.jsdelivr.net/gh/', 'https://example.invalid/gh/');
  expect(() => purgeUrls(elsewhere)).toThrow('not from https://cdn.jsdelivr.net/gh/');
});

test('a purge that every provider finished passes', () => {
  expect(purgeProblems(urls[0], 200, answer(urls[0]))).toEqual([]);
});

test('a throttled purge fails, and says when to run the job again', () => {
  const problems = purgeProblems(urls[1], 200, answer(urls[1], { throttled: true, throttlingReset: 2623 }));
  expect(problems).toEqual([
    '/gh/chrisleaman/org-html-github@1/dist/github.css: jsDelivr throttled the purge. Re-run the job in 2623 seconds or later.',
  ]);
});

test('a purge that a provider did not finish fails', () => {
  const problems = purgeProblems(urls[1], 200, answer(urls[1], { providers: { CF: true, FY: false } }));
  expect(problems).toEqual(['/gh/chrisleaman/org-html-github@1/dist/github.css: not purged by FY']);
});

test('a purge with no provider fails', () => {
  expect(purgeProblems(urls[1], 200, answer(urls[1], { providers: {} }))).toEqual([
    '/gh/chrisleaman/org-html-github@1/dist/github.css: no provider purged it',
  ]);
});

test('a purge that is not finished fails', () => {
  expect(purgeProblems(urls[2], 200, answer(urls[2], {}, { status: 'pending' }))).toEqual([
    '/gh/chrisleaman/org-html-github@1/dist/github.js: the purge is "pending", not "finished"',
  ]);
});

test('an answer that does not name the file fails', () => {
  expect(purgeProblems(urls[2], 200, answer(urls[0]))).toEqual([
    '/gh/chrisleaman/org-html-github@1/dist/github.js: jsDelivr\'s answer does not name the file',
  ]);
});

test('an HTTP error or an answer that is not JSON fails', () => {
  expect(purgeProblems(urls[0], 503, 'Service Unavailable')).toEqual([
    '/gh/chrisleaman/org-html-github@1/github.setup: jsDelivr answered HTTP 503',
  ]);
  expect(purgeProblems(urls[0], 200, '<html>')).toEqual([
    '/gh/chrisleaman/org-html-github@1/github.setup: jsDelivr\'s answer is not JSON',
  ]);
});

test('purge asks for each URL once, and resolves when every purge passed', async () => {
  const { fetch, calls } = fakeFetch((url) => ({ body: answer(url) }));
  await purge(urls, { fetch });
  expect(calls).toEqual(urls);
});

test('purge asks for every URL even when one fails, and then rejects with each problem', async () => {
  const { fetch, calls } = fakeFetch((url) => (url === urls[1]
    ? { body: answer(url, { throttled: true, throttlingReset: 60 }) }
    : url === urls[2] ? { status: 500, body: '' } : { body: answer(url) }));
  await expect(purge(urls, { fetch })).rejects.toThrow([
    'The jsDelivr purge failed:',
    '/gh/chrisleaman/org-html-github@1/dist/github.css: jsDelivr throttled the purge. Re-run the job in 60 seconds or later.',
    '/gh/chrisleaman/org-html-github@1/dist/github.js: jsDelivr answered HTTP 500',
  ].join('\n'));
  expect(calls).toEqual(urls);
});

test('the error annotation escapes %, CR and LF in its message, and : and , in its title, as GitHub\'s workflow commands need', () => {
  expect(errorAnnotation('Purge: failed, again', '100% failed\r\nfor /gh/a/b@1/x: HTTP 503\n'))
    .toBe('::error title=Purge%3A failed%2C again::100%25 failed%0D%0Afor /gh/a/b@1/x: HTTP 503%0A');
});

test('a purge that cannot reach jsDelivr fails', async () => {
  const fetch = async () => {
    throw new TypeError('fetch failed');
  };
  await expect(purge(urls.slice(0, 1), { fetch })).rejects.toThrow(
    '/gh/chrisleaman/org-html-github@1/github.setup: fetch failed',
  );
});
