// Where github.setup links the theme from, read by the tests, which answer
// those requests from dist/, by scripts/local-pages.mjs, which points the
// local copies of the pages at the files beside them, and by the scripts that
// purge jsDelivr's cache and build the live demo, which points its pages at
// the release's own files.

/**
 * Returns the jsDelivr folder that a setup file links the theme's CSS and JS
 * from: the folder of its dist/github.css link, ending in a slash. Throws when
 * any HTML_HEAD link points somewhere else, because dist/ could not then
 * stand in for it.
 *
 * @param {string} setup The text of the setup file.
 * @returns {string}
 */
export function readThemePrefix(setup) {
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

/**
 * Returns the URL of the setup file itself, as a page names it in its
 * SETUPFILE line: github.setup in the folder above the theme's dist/ folder,
 * at the same release.
 *
 * @param {string} setup The text of the setup file.
 * @returns {string}
 */
export function setupFileUrl(setup) {
  return `${new URL('..', readThemePrefix(setup)).href}github.setup`;
}

/**
 * Returns an exported page's HTML with each href and src under the folder
 * `from` moved to the folder `to`. Throws when the page links nothing under
 * `from`, because the setup file was then not applied.
 *
 * @param {string} html
 * @param {string} from A folder, such as readThemePrefix() returns.
 * @param {string} to The folder to link instead, or '' for files beside the page.
 * @returns {string}
 */
export function relinkTheme(html, from, to) {
  if (!html.includes(`="${from}`)) throw new Error(`The page links nothing under ${from}`);
  return html.replaceAll(`="${from}`, `="${to}`);
}
