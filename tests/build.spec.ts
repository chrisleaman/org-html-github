// The build's size budget (Routine choices, Q11). These tests need no browser.

import { expect, test } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { budget, build, overBudget } from '../scripts/build.mjs';

test('the budget is 12 KB gzipped for the CSS and 6 KB for the JS', () => {
  expect(budget).toEqual({ 'github.css': 12 * 1024, 'github.js': 6 * 1024 });
});

test('a file at its limit passes and a file one byte over fails', () => {
  expect(overBudget({ 'github.css': 12 * 1024, 'github.js': 6 * 1024 + 1 })).toEqual([
    'github.js is 6145 bytes gzipped, over its budget of 6144 bytes',
  ]);
});

test('the build fails when a file is over its budget', async () => {
  const outdir = mkdtempSync(path.join(os.tmpdir(), 'org-html-github-build-'));
  try {
    await expect(build({ outdir, limits: { 'github.css': 10, 'github.js': 6 * 1024 } }))
      .rejects.toThrow(/github\.css is \d+ bytes gzipped, over its budget of 10 bytes/);
  } finally {
    rmSync(outdir, { recursive: true, force: true });
  }
});
