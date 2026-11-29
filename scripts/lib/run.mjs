// Shared helpers for the scripts that the justfile calls: the repo root, the
// two pinned Docker images, running a command, exporting Org files in the
// Emacs image, and the bash that runs the repo's shell scripts.

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/** The repo root, with no trailing separator. */
export const root = fileURLToPath(new URL('../..', import.meta.url)).replace(/[\\/]$/, '');

/** The Emacs image that exports the sample pages, built from docker/Dockerfile. */
export const emacsImage = 'org-html-github-emacs';

/**
 * Playwright's own Linux image for the installed Playwright version. The
 * browsers in it render the screenshots, so a baseline made on any machine
 * matches in CI. Its tag follows @playwright/test in the lockfile.
 */
export function browserImage() {
  return `mcr.microsoft.com/playwright:v${playwrightVersion()}-noble`;
}

export function playwrightVersion() {
  const manifest = new URL('../../node_modules/@playwright/test/package.json', import.meta.url);
  return JSON.parse(readFileSync(manifest, 'utf8')).version;
}

/** Builds the Emacs image. Docker's layer cache makes this quick after the first time. */
export function buildEmacsImage() {
  return run('docker', ['build', '--quiet', '--tag', emacsImage, 'docker'], { cwd: root, quiet: true });
}

/**
 * Runs a command with its output on this terminal. With `capture`, it
 * collects stdout and stderr together instead, and resolves with them. With
 * `quiet`, it drops stdout and keeps stderr. Rejects when the command fails,
 * with the exit code in `error.exitCode`.
 */
export function run(command, args, { cwd = root, env, capture = false, quiet = false } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env: env ? { ...process.env, ...env } : process.env,
      stdio: ['ignore', capture || quiet ? 'pipe' : 'inherit', capture ? 'pipe' : 'inherit'],
    });
    let output = '';
    child.stdout?.on('data', (chunk) => (output += chunk));
    child.stderr?.on('data', (chunk) => (output += chunk));
    child.on('error', reject);
    child.on('close', (code, signal) => {
      if (code === 0) return resolve(output);
      const error = new Error(`${command} ${args.join(' ')} failed with ${signal ?? `exit code ${code}`}`);
      error.exitCode = code ?? 1;
      reject(error);
    });
  });
}

/** Docker's --user flag on Linux and macOS, so files written to the repo stay the caller's. */
export function hostUser() {
  return process.getuid ? ['--user', `${process.getuid()}:${process.getgid()}`] : [];
}

/**
 * Exports Org files to HTML in `outdir` with scripts/export.el, in the pinned
 * Emacs image, after building it. Paths are relative to the repo root, which
 * the container sees as its working folder. With `setupUrl`, the export may
 * fetch that one remote setup file, and no other remote file.
 *
 * @param {string} outdir
 * @param {string[]} files
 * @param {{ setupUrl?: string }} [options]
 */
export async function exportOrg(outdir, files, { setupUrl } = {}) {
  await buildEmacsImage();
  await run('docker', [
    'run', '--rm',
    ...hostUser(),
    ...(setupUrl ? ['--env', `EXPORT_SETUP_URL=${setupUrl}`] : []),
    '--mount', `type=bind,source=${root},target=/work`,
    '--workdir', '/work',
    emacsImage,
    'emacs', '--batch', '-Q', '-l', 'scripts/export.el', outdir, ...files,
  ]);
}

/**
 * The bash that runs the repo's shell scripts, such as scripts/release.sh.
 * On Linux and macOS it is bash on PATH. On Windows it is the bash that comes
 * with Git for Windows, found from `git --exec-path`, because `bash` on PATH
 * there can be WSL's, which runs in another file system with another git.
 */
export function bashPath() {
  if (process.platform !== 'win32') return 'bash';
  // git --exec-path is <Git for Windows>/<mingw64 or ucrt64>/libexec/git-core.
  const execPath = execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim();
  const gitRoot = path.resolve(execPath, '..', '..', '..');
  const candidates = [path.join(gitRoot, 'bin', 'bash.exe'), path.join(gitRoot, 'usr', 'bin', 'bash.exe')];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) throw new Error(`No bash.exe in ${gitRoot}, the Git for Windows that git on PATH belongs to`);
  return found;
}
