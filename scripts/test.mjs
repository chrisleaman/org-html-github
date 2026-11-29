// Runs the Playwright tests against Chromium in Playwright's pinned Linux
// image, so that screenshots render the same on every machine and in CI.
//
//   node scripts/test.mjs [playwright test arguments]
//
// The browser runs in the container as a Playwright server, and the tests run
// here and connect to it. The tests answer every request the pages make
// themselves (tests/fixtures.ts), so the browser needs no access to this
// checkout.

import { createServer } from 'node:net';
import { setTimeout as sleep } from 'node:timers/promises';
import { browserImage, playwrightVersion, root, run } from './lib/run.mjs';

const container = `org-html-github-browser-${process.pid}`;

function freePort() {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function startBrowserServer(port) {
  const version = playwrightVersion();
  await run('docker', [
    'run', '--detach', '--rm', '--init',
    '--name', container,
    '--publish', `127.0.0.1:${port}:3000`,
    '--user', 'pwuser',
    '--workdir', '/home/pwuser',
    browserImage(),
    'npx', '--yes', `playwright@${version}`, 'run-server', '--port', '3000', '--host', '0.0.0.0',
  ], { quiet: true });

  // Docker accepts connections on the published port before the server
  // listens, so wait for the server's own message instead.
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const logs = await run('docker', ['logs', container], { capture: true }).catch(() => '');
    if (logs.includes('Listening on')) return;
    await sleep(500);
  }
  throw new Error(`The Playwright server in ${container} did not start within 2 minutes`);
}

async function stopBrowserServer() {
  await run('docker', ['stop', '--time', '1', container], { quiet: true }).catch(() => {});
}

process.on('SIGINT', async () => {
  await stopBrowserServer();
  process.exit(130);
});

const port = await freePort();
let exitCode = 0;
try {
  await startBrowserServer(port);
} catch (error) {
  console.error(error.message);
  exitCode = 1;
}
if (exitCode === 0) {
  // Playwright reports its own failures, so only its exit code is passed on.
  exitCode = await run(process.execPath, [
    'node_modules/@playwright/test/cli.js', 'test', ...process.argv.slice(2),
  ], { cwd: root, env: { PW_TEST_CONNECT_WS_ENDPOINT: `ws://127.0.0.1:${port}/` } })
    .then(() => 0, (error) => error.exitCode ?? 1);
}
await stopBrowserServer();
process.exit(exitCode);
