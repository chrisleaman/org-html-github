// Builds the live demo (Routine choices, Q29) in out/demo/: every sample page,
// exported with the URL form of the setup file, and an index page that links
// each of them. The release workflow deploys the folder to GitHub Pages.
//
//   node scripts/demo.mjs                  the sample pages in this checkout
//   node scripts/demo.mjs --release <tag>  the sample pages of release <tag>,
//                                          once jsDelivr serves that release
//
// The sample pages name the setup file by relative path, so that the tests
// check the setup file in the checkout (Routine choices, Q8). The live demo is
// the one place that names it by its jsDelivr URL, as a user's page does.
// Each page is copied to out/demo-src/ with its SETUPFILE line changed to the
// URL, and exported from there in the pinned Emacs image, which fetches the
// setup file from jsDelivr. The pages then load the released theme from
// jsDelivr too, whatever this checkout's dist/ holds.
//
// With --release, the sample pages and the setup file come from the tag,
// through git, not from the checkout. After the export, each page links the
// release's CSS and JS at its exact version, such as @1.1.0, instead of at
// the range, @1. jsDelivr lets a browser keep a file at a range for a week,
// so a reader who saw the demo of the release before would otherwise still
// see that release's look. A file at an exact version has a URL of its own.
//
// After the export, each sample page also gets a link back to the index page
// above its title, which only the demo adds.
//
// Before it exports them, the script checks that jsDelivr serves the tag's
// own setup file, CSS and JS at the range, which shows that the purge took,
// and the CSS and JS at the exact version, which the pages link. It checks
// once a minute for up to ten minutes, because jsDelivr can lag behind a
// release. The release workflow runs it, through `just demo <tag>`, with the
// newest release on main.

import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { exportOrg, root } from './lib/run.mjs';
import { readThemePrefix, relinkTheme, setupFileUrl } from './lib/theme.mjs';
import { errorAnnotation } from './purge.mjs';

const repo = 'https://github.com/chrisleaman/org-html-github';

/**
 * What the index page says about each sample page, in the order that it lists
 * them. A new sample page needs an entry here: tests/demo.spec.ts fails until
 * it has one. The text is Org markup.
 */
export const pages = [
  { name: 'readme', label: 'A project README', about: 'text, headings, code blocks, a table, and the table of contents in a sidebar on a wide screen.' },
  { name: 'baseline', label: 'Everything else that Org exports', about: 'figures, tables, listings, blocks, all six levels of headings and footnotes, under a subtitle, an author and a date.' },
  { name: 'alerts', label: 'Alerts', about: 'Org\'s note, tip, important, warning and caution blocks as GitHub\'s alerts.' },
  { name: 'labels', label: 'Labels', about: 'TODO keywords as GitHub\'s state badges, priorities and tags as its labels, and muted timestamps.' },
  { name: 'checkboxes', label: 'Checkboxes', about: 'Org\'s checkboxes as GitHub\'s task lists.' },
  { name: 'code', label: 'Code blocks', about: 'GitHub\'s syntax colours, and a language label and a copy button on each block.' },
  { name: 'code-inline', label: 'Code blocks with inline colours', about: 'a page exported without the htmlize setting that the README asks for. The theme removes the colours that Emacs wrote into it.' },
  { name: 'coderefs', label: 'Code references', about: 'a link to a labelled line of a block lights that line.' },
  { name: 'sort', label: 'Sorting tables', about: 'a click on a header cell sorts the table, by number, date or text.' },
  { name: 'search', label: 'Searching tables', about: 'a search box above each table with more than 10 rows.' },
  { name: 'filters', label: 'Filtering tables', about: 'a filter for each column of a table with a search box, with number comparisons such as =>100=.' },
  { name: 'scrollspy', label: 'The section highlight', about: 'the sidebar table of contents highlights the section on screen as the page scrolls.' },
  { name: 'toc', label: 'A long table of contents', about: 'a sidebar taller than the screen, which scrolls to keep the highlighted section in view.' },
  { name: 'toc-keyword', label: 'TOC keywords', about: '=#+TOC:= keywords that put more lists of headings in the text.' },
  { name: 'toc-nil-keyword', label: 'A table of contents from a TOC keyword', about: '=toc:nil=, and a =#+TOC:= keyword whose list becomes the sidebar.' },
  { name: 'toc-nil', label: 'No table of contents', about: '=toc:nil= keeps one centred column at every width.' },
];

const relativeSetup = /^#\+SETUPFILE:[ \t]*\.\.\/github\.setup[ \t]*$/gim;

/**
 * Returns a sample page with its SETUPFILE line naming the setup file by URL
 * instead of by relative path. Everything else stays as it is.
 *
 * @param {string} org The text of the sample page.
 * @param {string} setupUrl
 * @returns {string}
 */
export function demoPage(org, setupUrl) {
  const found = org.match(relativeSetup) ?? [];
  if (found.length !== 1) {
    throw new Error(`The page has the line "#+SETUPFILE: ../github.setup" ${found.length} times, not once`);
  }
  return org.replace(relativeSetup, `#+SETUPFILE: ${setupUrl}`);
}

/**
 * Returns the jsDelivr folder of release `tag`'s own CSS and JS: `prefix`,
 * the folder that the setup file links, with its version range, such as @1,
 * changed to the release's exact version, such as @1.1.0.
 *
 * @param {string} prefix A folder that readThemePrefix() returns.
 * @param {string} tag A release tag, vX.Y.Z.
 * @returns {string}
 */
export function releasePrefix(prefix, tag) {
  const version = tag.match(/^v(\d+\.\d+\.\d+)$/)?.[1];
  if (!version) throw new Error(`${tag} is not a release tag, vX.Y.Z`);
  const range = /@[^/@]+\/dist\/$/;
  if (!range.test(prefix)) throw new Error(`${prefix} has no version before /dist/`);
  return prefix.replace(range, `@${version}/dist/`);
}

/**
 * Returns the files that jsDelivr must serve, byte for byte as release `tag`
 * holds them, before the demo of that release is built: the setup file, CSS
 * and JS at the range that users' pages link, and the CSS and JS at the
 * release's exact version, which the demo's pages link.
 *
 * @param {string} setup The text of the release's setup file.
 * @param {string} tag
 * @param {(file: string) => Buffer} read Reads a file of the release.
 * @returns {{ path: string, url: string, contents: Buffer }[]}
 */
export function releaseChecks(setup, tag, read) {
  const prefix = readThemePrefix(setup);
  const theme = (folder) => ['github.css', 'github.js'].map((file) => ({
    path: `dist/${file}`, url: `${folder}${file}`, contents: read(`dist/${file}`),
  }));
  return [
    { path: 'github.setup', url: setupFileUrl(setup), contents: read('github.setup') },
    ...theme(prefix),
    ...theme(releasePrefix(prefix, tag)),
  ];
}

/**
 * Returns a page's TITLE keyword, or undefined when it has none.
 *
 * @param {string} org
 * @returns {string | undefined}
 */
export function pageTitle(org) {
  return org.match(/^#\+TITLE:[ \t]*(.*?)[ \t]*$/im)?.[1] || undefined;
}

/**
 * Returns the Org text of the index page, which links each sample page that
 * `names` lists: first those that `pages` describes, in its order, then any
 * others, by title.
 *
 * @param {{ setupUrl: string, names: string[], titles?: Record<string, string | undefined>, tag?: string }} options
 * @returns {string}
 */
export function indexPage({ setupUrl, names, titles = {}, tag }) {
  const described = pages.filter((page) => names.includes(page.name));
  const others = names.filter((name) => !pages.some((page) => page.name === name)).sort();
  const release = tag ? `, from release [[${repo}/releases/tag/${tag}][${tag}]]` : '';
  // The CSS and JS that buildDemo() points the pages at, when it builds a release.
  const exact = tag
    ? ['', `Your own pages load the newest release. These pages load the CSS and JS of ${tag} itself, at =@${tag.slice(1)}=, so that a browser that kept an earlier release's files from a past visit shows this release.`]
    : [];
  return [
    `#+SETUPFILE: ${setupUrl}`,
    '#+TITLE: org-html-github',
    '#+DESCRIPTION: The live demo of org-html-github, a theme that makes Org mode\'s HTML export look like GitHub.',
    '#+OPTIONS: toc:nil',
    '',
    `This is the live demo of [[${repo}][org-html-github]], a theme that makes Emacs Org mode's HTML export look like a README rendered on GitHub.`,
    '',
    `Each page below is one of the theme's sample pages${release}. Their content is invented. Org exported each page with this line at its top, so the page loads the theme from jsDelivr, as your own pages do:`,
    '',
    '#+begin_src org',
    `,#+SETUPFILE: ${setupUrl}`,
    '#+end_src',
    ...exact,
    '',
    ...described.map(({ name, label, about }) => `- [[file:${name}.html][${label}]]: ${about}`),
    ...others.map((name) => `- [[file:${name}.html][${titles[name] ?? name}]]`),
    '',
    `The Org source of each page is in the repository's [[${repo}/tree/${tag ?? 'main'}/samples][samples folder]]. The [[${repo}#readme][README]] says how to use the theme.`,
    '',
  ].join('\n');
}

/**
 * The link back to the index page that the demo puts above each sample
 * page's title. It is a paragraph, not a <nav>, because the sidebar ToC is
 * the first <nav> in the content (src/css/org-toc.css). The arrow is hidden
 * from screen readers, which read the words alone.
 */
export const homeLink = '<p class="demo-home"><a href="index.html"><span aria-hidden="true">←</span> All demo pages</a></p>';

const contentStart = /<div id="content"[^>]*>/g;

/**
 * Returns an exported sample page with homeLink as the first thing in its
 * content, above the title, where the upstream CSS colours it as a link.
 * Org has no keyword for a line above the title: its own up and home links
 * (#+HTML_LINK_HOME) are small and faded, and a page's html-preamble option
 * would replace the preamble that a sample page shows.
 *
 * @param {string} html
 * @returns {string}
 */
export function addHomeLink(html) {
  const found = html.match(contentStart) ?? [];
  if (found.length !== 1) {
    throw new Error(`The page has <div id="content"> ${found.length} times, not once`);
  }
  return html.replace(contentStart, (start) => `${start}\n${homeLink}`);
}

/** The files that a page links or loads by relative path, without any #hash or ?query. */
function relativeLinks(html) {
  return [...html.matchAll(/\b(?:href|src)="([^"]*)"/g)]
    .map(([, link]) => link.split(/[?#]/)[0])
    .filter((link) => link !== '' && !link.startsWith('/') && !/^[a-z][a-z0-9+.-]*:/i.test(link));
}

/**
 * Returns what is wrong with the exported demo in `outdir`, or an empty list.
 * Each page, the index included, must link the theme from `prefix`, which
 * shows that Org fetched and applied the remote setup file. The index must
 * link each sample page, each sample page must link back to the index, and
 * every file that a page loads by relative path must be in `outdir`.
 *
 * @param {string} outdir
 * @param {string[]} names The sample pages' names.
 * @param {string} prefix Where the pages link the theme from: the setup
 *   file's folder, or for a release, releasePrefix() of it.
 * @returns {string[]}
 */
export function demoProblems(outdir, names, prefix) {
  const problems = [];
  const html = new Map();
  for (const page of [...names, 'index']) {
    const file = path.join(outdir, `${page}.html`);
    if (existsSync(file)) html.set(page, readFileSync(file, 'utf8'));
    else problems.push(`${page}.html is missing`);
  }
  if (html.has('index')) {
    const linked = relativeLinks(html.get('index'));
    for (const name of names) {
      if (!linked.includes(`${name}.html`)) problems.push(`index.html does not link ${name}.html`);
    }
  }
  for (const [page, text] of html) {
    if (!text.includes(`href="${prefix}github.css"`) || !text.includes(`src="${prefix}github.js"`)) {
      problems.push(`${page}.html does not link the theme from ${prefix}`);
    }
    if (page !== 'index' && !relativeLinks(text).includes('index.html')) {
      problems.push(`${page}.html does not link back to index.html`);
    }
    for (const file of new Set(relativeLinks(text))) {
      if (!existsSync(path.join(outdir, file))) problems.push(`${page}.html loads ${file}, which is not in the demo`);
    }
  }
  return problems;
}

/**
 * Returns each file that jsDelivr does not serve byte for byte as `contents`,
 * or an empty list when it serves every one.
 *
 * @param {{ path: string, url: string, contents: Buffer }[]} files
 * @param {{ fetch?: typeof globalThis.fetch, timeout?: number }} [options] `timeout` ends each fetch, in ms.
 * @returns {Promise<string[]>}
 */
export async function servedProblems(files, { fetch = globalThis.fetch, timeout = 15_000 } = {}) {
  const problems = [];
  for (const { path: file, url, contents } of files) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(timeout) });
      if (response.status !== 200) {
        problems.push(`${url}: jsDelivr answered HTTP ${response.status}`);
        continue;
      }
      const served = Buffer.from(await response.arrayBuffer());
      if (!served.equals(contents)) {
        const version = response.headers.get('x-jsd-version') ?? 'unknown';
        problems.push(`${url} is not ${file} of this release: jsDelivr serves version ${version}`);
      }
    } catch (error) {
      problems.push(`${url}: ${error.message}`);
    }
  }
  return problems;
}

/**
 * How long the check of a release waits for jsDelivr, in ms: a check every
 * `interval`, no check that would start after `deadline`, and `timeout` for
 * each fetch. So a jsDelivr that hangs still ends the wait about `deadline`
 * after it starts, with the problems that it found, well inside the demo
 * job's timeout.
 */
export const served = { interval: 60_000, deadline: 10 * 60_000, timeout: 15_000 };

/** A wait in words, such as "45 seconds" or "3 minutes". */
function waited(ms) {
  if (ms < 60_000) return `${Math.round(ms / 1000)} seconds`;
  const minutes = Math.floor(ms / 60_000);
  return `${minutes} minute${minutes === 1 ? '' : 's'}`;
}

/**
 * Checks that jsDelivr serves each file byte for byte as `contents`, and
 * while it does not, checks again once every `interval`, until `deadline`
 * has passed since the first check, because jsDelivr can serve the release
 * before for some minutes after a purge. Resolves with the problems of the
 * last check, or an empty list.
 *
 * @param {{ path: string, url: string, contents: Buffer }[]} files
 * @param {{ interval?: number, deadline?: number, timeout?: number, fetch?: typeof globalThis.fetch,
 *   now?: () => number, sleep?: (ms: number) => Promise<unknown>, log?: (line: string) => void }} [options]
 * @returns {Promise<string[]>}
 */
export async function waitUntilServed(files, {
  interval = served.interval, deadline = served.deadline, timeout = served.timeout,
  fetch, now = Date.now, sleep = delay, log = () => {},
} = {}) {
  const start = now();
  for (;;) {
    const problems = await servedProblems(files, { fetch, timeout });
    const elapsed = now() - start;
    if (problems.length === 0 || elapsed + interval > deadline) return problems;
    log(`jsDelivr does not serve this release yet, after ${waited(elapsed)}: ${problems.join('; ')}. Checking again in ${waited(interval)}, for up to ${waited(deadline)} in all.`);
    await sleep(interval);
  }
}

/** The setup file and every file in samples/, from this checkout. */
function checkoutFiles() {
  const samples = new Map(
    readdirSync(path.join(root, 'samples'), { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => [entry.name, readFileSync(path.join(root, 'samples', entry.name))]),
  );
  return { setup: readFileSync(path.join(root, 'github.setup'), 'utf8'), samples, read: undefined };
}

function git(...args) {
  return execFileSync('git', args, { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 });
}

/** The setup file and every file in samples/, at release `tag`, and a reader for its other files. */
function releaseFiles(tag) {
  if (!/^v\d+\.\d+\.\d+$/.test(tag)) throw new Error(`${tag} is not a release tag, vX.Y.Z`);
  try {
    git('rev-parse', '--quiet', '--verify', `refs/tags/${tag}^{commit}`);
  } catch {
    throw new Error(`There is no tag ${tag} here. Run \`git fetch --tags\` first.`);
  }
  const read = (file) => git('cat-file', 'blob', `${tag}:${file}`);
  // Each entry is "<mode> <type> <object>\t<path>", ended by NUL.
  const samples = new Map(
    git('ls-tree', '-z', tag, 'samples/').toString('utf8').split('\0').filter(Boolean)
      .map((entry) => entry.split('\t'))
      .filter(([info]) => info.split(' ')[1] === 'blob')
      .map(([, file]) => [path.posix.basename(file), read(file)]),
  );
  return { setup: read('github.setup').toString('utf8'), samples, read };
}

/**
 * Builds the live demo in out/demo/, from this checkout or from release
 * `tag`, and resolves with the sample pages' names.
 *
 * @param {{ tag?: string, log?: (line: string) => void }} [options]
 * @returns {Promise<string[]>}
 */
export async function buildDemo({ tag, log = () => {} } = {}) {
  const { setup, samples, read } = tag ? releaseFiles(tag) : checkoutFiles();
  const prefix = readThemePrefix(setup);
  const setupUrl = setupFileUrl(setup);
  // Where the demo's pages link the theme from: the release's own files, or
  // without a release, the range that the setup file links.
  const linked = tag ? releasePrefix(prefix, tag) : prefix;

  if (tag) {
    const problems = await waitUntilServed(releaseChecks(setup, tag, read), { log });
    if (problems.length > 0) {
      throw new Error([
        `jsDelivr still does not serve every file of ${tag}, after ten minutes:`,
        ...problems,
        'The Live demo section of docs/development.md says what to do: re-run the release run\'s purge job, which builds and deploys the demo again after it.',
      ].join('\n'));
    }
  }

  const names = [...samples.keys()].filter((file) => file.endsWith('.org')).map((file) => file.slice(0, -'.org'.length)).sort();
  if (names.length === 0) throw new Error('There are no sample pages, samples/*.org');
  if (names.includes('index')) throw new Error('A sample page cannot be named index: the demo\'s index page has that name');

  // Start from empty folders, so a deleted sample page leaves no stale file.
  const srcdir = path.join(root, 'out', 'demo-src');
  const outdir = path.join(root, 'out', 'demo');
  for (const dir of [srcdir, outdir]) {
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
  }
  for (const [file, contents] of samples) {
    if (!file.endsWith('.org')) {
      // A file that a page loads, such as an image.
      writeFileSync(path.join(outdir, file), contents);
      continue;
    }
    try {
      writeFileSync(path.join(srcdir, file), demoPage(contents.toString('utf8'), setupUrl));
    } catch (error) {
      throw new Error(`samples/${file}: ${error.message}`);
    }
  }
  const titles = Object.fromEntries(names.map((name) => [name, pageTitle(samples.get(`${name}.org`).toString('utf8'))]));
  writeFileSync(path.join(srcdir, 'index.org'), indexPage({ setupUrl, names, titles, tag }));

  await exportOrg('out/demo', ['index', ...names].map((name) => `out/demo-src/${name}.org`), { setupUrl });

  for (const page of ['index', ...names]) {
    const file = path.join(outdir, `${page}.html`);
    if (!existsSync(file)) continue; // demoProblems() reports it.
    try {
      let html = readFileSync(file, 'utf8');
      if (linked !== prefix) html = relinkTheme(html, prefix, linked);
      if (page !== 'index') html = addHomeLink(html);
      writeFileSync(file, html);
    } catch (error) {
      throw new Error(`out/demo/${page}.html: ${error.message}`);
    }
  }

  const problems = demoProblems(outdir, names, linked);
  if (problems.length > 0) throw new Error(`The live demo in out/demo/ is not right:\n${problems.join('\n')}`);
  return names;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const args = process.argv.slice(2);
    if (!(args.length === 0 || (args.length === 2 && args[0] === '--release'))) {
      throw new Error('Usage: node scripts/demo.mjs [--release <tag>]');
    }
    const tag = args[1];
    const names = await buildDemo({ tag, log: console.log });
    console.log(`Wrote the live demo${tag ? ` of ${tag}` : ''} to out/demo/: index.html and ${names.length} sample pages.`);
    console.log('Open out/demo/index.html in a browser. The pages load the released theme from jsDelivr.');
  } catch (error) {
    console.error(error.message);
    if (process.env.GITHUB_ACTIONS === 'true') console.log(errorAnnotation('Live demo', error.message));
    process.exit(1);
  }
}
