// Purges jsDelivr's cache of the files that pages link at the major range,
// after the release job has tagged a release (decision 4 and Routine choices,
// Q12). jsDelivr caches what a range such as @1 resolves to, so without the
// purge, pages could load the release before for days.
//
//   node scripts/purge.mjs
//
// The URLs come from github.setup, the way the tests read the theme's prefix
// from it (Routine choices, Q10), so the purge cannot drift from what pages
// link. Each URL is purged once. Any failure, a throttled purge included,
// fails the script after every URL has been tried.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './lib/run.mjs';
import { readThemePrefix } from './lib/theme.mjs';

const cdn = 'https://cdn.jsdelivr.net/gh/';
const purgeHost = 'https://purge.jsdelivr.net/';

/**
 * Returns the purge URL of each file that the setup file names: the setup
 * file itself, the CSS and the JS, at the range that the setup file links.
 *
 * @param {string} setup The text of the setup file.
 * @returns {string[]}
 */
export function purgeUrls(setup) {
  const prefix = readThemePrefix(setup);
  if (!prefix.startsWith(cdn)) throw new Error(`github.setup links the theme from ${prefix}, not from ${cdn}`);
  // The prefix is the dist/ folder, so the setup file sits one folder up.
  const release = new URL('..', prefix).href;
  return [`${release}github.setup`, `${prefix}github.css`, `${prefix}github.js`]
    .map((url) => purgeHost + url.slice('https://cdn.jsdelivr.net/'.length));
}

/**
 * Returns what went wrong with the purge of one URL, from jsDelivr's answer,
 * or an empty list when every provider purged the file. jsDelivr answers HTTP
 * 200 even when it throttles a purge and purges nothing, so the body decides.
 *
 * @param {string} url The purge URL.
 * @param {number} status The HTTP status of the answer.
 * @param {string} body The body of the answer.
 * @returns {string[]}
 */
export function purgeProblems(url, status, body) {
  const file = new URL(url).pathname;
  if (status !== 200) return [`${file}: jsDelivr answered HTTP ${status}`];
  let result;
  try {
    result = JSON.parse(body);
  } catch {
    return [`${file}: jsDelivr's answer is not JSON`];
  }
  const entry = result?.paths?.[file];
  if (entry?.throttled) {
    return [`${file}: jsDelivr throttled the purge. Re-run the job in ${entry.throttlingReset ?? 'a few hundred'} seconds or later.`];
  }
  if (result?.status !== 'finished') return [`${file}: the purge is ${JSON.stringify(result?.status)}, not "finished"`];
  if (!entry) return [`${file}: jsDelivr's answer does not name the file`];
  const providers = Object.entries(entry.providers ?? {});
  if (providers.length === 0) return [`${file}: no provider purged it`];
  const failed = providers.filter(([, purged]) => purged !== true).map(([name]) => name);
  if (failed.length > 0) return [`${file}: not purged by ${failed.join(', ')}`];
  return [];
}

/**
 * Purges each URL once, and rejects with every problem when any purge failed.
 *
 * @param {string[]} urls
 * @param {{ fetch?: typeof globalThis.fetch, log?: (line: string) => void }} [options]
 */
export async function purge(urls, { fetch = globalThis.fetch, log = () => {} } = {}) {
  const problems = [];
  for (const url of urls) {
    let found;
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
      found = purgeProblems(url, response.status, await response.text());
    } catch (error) {
      found = [`${new URL(url).pathname}: ${error.message}`];
    }
    if (found.length === 0) log(`Purged ${url}`);
    problems.push(...found);
  }
  if (problems.length > 0) throw new Error(`The jsDelivr purge failed:\n${problems.join('\n')}`);
}

/**
 * Returns a GitHub Actions error annotation, which puts the message on the
 * run's summary page. It escapes the text as workflow commands need: %, CR
 * and LF in both parts, and : and , in the title too.
 *
 * @param {string} title
 * @param {string} message
 * @returns {string}
 */
export function errorAnnotation(title, message) {
  const data = (text) => text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
  const property = (text) => data(text).replaceAll(':', '%3A').replaceAll(',', '%2C');
  return `::error title=${property(title)}::${data(message)}`;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const setup = readFileSync(path.join(root, 'github.setup'), 'utf8');
    await purge(purgeUrls(setup), { log: console.log });
  } catch (error) {
    console.error(error.message);
    if (process.env.GITHUB_ACTIONS === 'true') console.log(errorAnnotation('jsDelivr purge failed', error.message));
    process.exit(1);
  }
}
