// Exports every sample page, samples/*.org, to out/samples/*.html with
// `emacs --batch -Q` in the pinned Emacs image (Routine choices, Q8).
//
//   node scripts/export.mjs

import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { exportOrg, root } from './lib/run.mjs';

const outdir = 'out/samples';

const samples = readdirSync(path.join(root, 'samples'))
  .filter((name) => name.endsWith('.org'))
  .sort()
  .map((name) => `samples/${name}`);

if (samples.length === 0) throw new Error('No sample pages in samples/');

// Start from an empty folder, so a deleted sample page leaves no stale HTML.
rmSync(path.join(root, outdir), { recursive: true, force: true });
mkdirSync(path.join(root, outdir), { recursive: true });

await exportOrg(outdir, samples);
