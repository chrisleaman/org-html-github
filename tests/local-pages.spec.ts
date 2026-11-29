// The local copies of the sample pages, which the README's Firefox and Safari
// check opens from disk (scripts/local-pages.mjs). These tests need no
// browser.

import { expect, test } from '@playwright/test';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { localPage, writeLocalPages } from '../scripts/local-pages.mjs';
import { sampleNames, themePrefix } from './fixtures';

test('each sample page links the built theme beside it, and every file that it loads from the folder is there', () => {
  const outdir = mkdtempSync(path.join(os.tmpdir(), 'org-html-github-local-'));
  try {
    const pages = writeLocalPages(outdir);
    expect([...pages].sort()).toEqual(sampleNames.map((name) => `${name}.html`).sort());
    for (const page of pages) {
      const html = readFileSync(path.join(outdir, page), 'utf8');
      expect(html, page).not.toContain(`="${themePrefix}`);
      expect(html, page).toContain('<link rel="stylesheet" href="github.css">');
      expect(html, page).toContain('<script defer src="github.js"></script>');
      // A relative link has no scheme, such as https:, and is not a #hash.
      for (const [, file] of html.matchAll(/\b(?:href|src)="([^"#:]+)"/g)) {
        expect(existsSync(path.join(outdir, file)), `${page} loads ${file}`).toBe(true);
      }
    }
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
});

test('a page that does not link the theme stops the copy', () => {
  expect(() => localPage('<p>No theme here</p>', themePrefix)).toThrow(`The page links nothing under ${themePrefix}`);
});
