// Copies the exported sample pages to out/local/, with the theme that
// `just build` made, so that they open from disk in any browser. The README's
// Firefox and Safari check opens them there.
//
//   node scripts/local-pages.mjs
//
// The exported pages link the theme's CSS and JS on jsDelivr, which serves
// only released files. Each copy links github.css and github.js beside it
// instead, copied from dist/. The files beside the sample pages, such as
// images, are copied too, so the folder holds everything that the pages load
// and can be opened, or moved to another machine, as it is.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { root } from './lib/run.mjs';

const themeFiles = ['github.css', 'github.js'];

/** The jsDelivr folder that a setup file links the theme from: the folder of its github.css link, ending in a slash. */
export function themePrefix(setup) {
  const css = setup.match(/^#\+HTML_HEAD:.*?\bhref="([^"]+\/)github\.css"/m);
  if (!css) throw new Error('github.setup has no HTML_HEAD link to github.css');
  return css[1];
}

/** A page's HTML with each link under the prefix made relative, so that it names a file beside the page. */
export function localPage(html, prefix) {
  const local = html.replaceAll(`="${prefix}`, '="');
  if (local === html) throw new Error(`The page links nothing under ${prefix}`);
  return local;
}

/** Writes the local copy of every exported sample page to `outdir`, and returns the pages' file names. */
export function writeLocalPages(outdir = path.join(root, 'out', 'local')) {
  const exported = path.join(root, 'out', 'samples');
  const pages = existsSync(exported) ? readdirSync(exported).filter((name) => name.endsWith('.html')).sort() : [];
  if (pages.length === 0) throw new Error('out/samples/ has no pages. Run `just export` first.');
  for (const file of themeFiles) {
    if (!existsSync(path.join(root, 'dist', file))) throw new Error(`dist/${file} does not exist. Run \`just build\` first.`);
  }
  const prefix = themePrefix(readFileSync(path.join(root, 'github.setup'), 'utf8'));

  // Start from an empty folder, so a deleted sample page leaves no stale copy.
  rmSync(outdir, { recursive: true, force: true });
  mkdirSync(outdir, { recursive: true });
  for (const file of themeFiles) copyFileSync(path.join(root, 'dist', file), path.join(outdir, file));
  for (const entry of readdirSync(path.join(root, 'samples'), { withFileTypes: true })) {
    if (entry.isFile() && !entry.name.endsWith('.org')) {
      copyFileSync(path.join(root, 'samples', entry.name), path.join(outdir, entry.name));
    }
  }
  for (const page of pages) {
    writeFileSync(path.join(outdir, page), localPage(readFileSync(path.join(exported, page), 'utf8'), prefix));
  }
  return pages;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const pages = writeLocalPages();
    console.log(`Wrote ${pages.length} pages to out/local/, with the theme from dist/.`);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
