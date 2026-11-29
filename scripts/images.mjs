// Prepares both pinned Docker images: builds the Emacs image that exports the
// sample pages, and pulls Playwright's image that renders the screenshots.
//
//   node scripts/images.mjs

import { browserImage, buildEmacsImage, run } from './lib/run.mjs';

await buildEmacsImage();
await run('docker', ['pull', browserImage()]);
