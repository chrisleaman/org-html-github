// Builds the theme into dist/ with esbuild (Routine choices, Q14), and fails
// when a file is over its size budget (Routine choices, Q11).
//
//   node scripts/build.mjs           build once
//   node scripts/build.mjs --watch   rebuild on every change under src/
//
// dist/github.css is the upstream CSS followed by the Org layer, bundled from
// src/css/github.css. dist/github.js is one minified IIFE, bundled from
// src/js/github.js.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import * as esbuild from 'esbuild';
import { root } from './lib/run.mjs';

/** Gzipped size limits in bytes, where 1 KB is 1024 bytes. */
export const budget = {
  'github.css': 12 * 1024,
  'github.js': 6 * 1024,
};

// jsDelivr serves each file on its own, so each carries the notices of the
// code bundled into it.
const banner = {
  css: '/*! org-html-github, MIT licence. Bundles github-markdown-css (c) Sindre Sorhus, MIT. See LICENSE. */',
  js: '/*! org-html-github, MIT licence. Bundled third-party code keeps its own licence: see LICENSE. */',
};

function buildOptions(outdir) {
  const shared = { bundle: true, minify: true, logLevel: 'warning' };
  return [
    {
      ...shared,
      entryPoints: [path.join(root, 'src/css/github.css')],
      outfile: path.join(outdir, 'github.css'),
      banner: { css: banner.css },
    },
    {
      ...shared,
      entryPoints: [path.join(root, 'src/js/github.js')],
      outfile: path.join(outdir, 'github.js'),
      format: 'iife',
      banner: { js: banner.js },
    },
  ];
}

export function gzipSize(contents) {
  return gzipSync(contents, { level: 9 }).length;
}

/** Returns one message for each file whose gzipped size is over its limit. */
export function overBudget(sizes, limits = budget) {
  return Object.entries(sizes)
    .filter(([name, size]) => size > limits[name])
    .map(([name, size]) => `${name} is ${size} bytes gzipped, over its budget of ${limits[name]} bytes`);
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function measure(outdir) {
  return Object.fromEntries(
    Object.keys(budget).map((name) => [name, gzipSize(readFileSync(path.join(outdir, name)))]),
  );
}

function report(sizes, limits) {
  for (const [name, size] of Object.entries(sizes)) {
    console.log(`${name.padEnd(11)} ${kb(size).padStart(8)} gzipped, budget ${kb(limits[name])}`);
  }
}

/**
 * Builds both files into `outdir` and rejects when either is over its limit.
 * Resolves with the gzipped size of each file.
 */
export async function build({ outdir = path.join(root, 'dist'), limits = budget } = {}) {
  await Promise.all(buildOptions(outdir).map((options) => esbuild.build(options)));
  const sizes = measure(outdir);
  report(sizes, limits);
  const problems = overBudget(sizes, limits);
  if (problems.length > 0) throw new Error(`Size budget exceeded:\n${problems.join('\n')}`);
  return sizes;
}

/** Rebuilds on every change, and warns instead of failing when a file is over budget. */
async function watch(outdir = path.join(root, 'dist')) {
  const checkBudget = {
    name: 'size-budget',
    setup(pluginBuild) {
      pluginBuild.onEnd((result) => {
        if (result.errors.length > 0) return;
        const name = path.basename(pluginBuild.initialOptions.outfile);
        const sizes = { [name]: gzipSize(readFileSync(path.join(outdir, name))) };
        report(sizes, budget);
        for (const problem of overBudget(sizes)) console.warn(`Warning: ${problem}`);
      });
    },
  };
  for (const options of buildOptions(outdir)) {
    const context = await esbuild.context({ ...options, plugins: [checkBudget] });
    await context.watch();
  }
  console.log('Watching src/ for changes. Press Ctrl+C to stop.');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--watch')) {
    await watch();
  } else {
    try {
      await build();
    } catch (error) {
      console.error(error.message);
      process.exit(1);
    }
  }
}
