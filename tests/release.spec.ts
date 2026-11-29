// The release job's git logic, scripts/release.sh (decision 11 and Routine
// choices, Q12). Each test runs the script in a scratch repository whose
// origin is a bare repository beside it, so no test reaches the network or
// this repo's own tags. These tests need no browser.
//
// The script runs in bash on PATH, or in Git for Windows' bash on Windows
// (bashPath in scripts/lib/run.mjs), because bash on PATH there can be WSL's.

import { expect, test } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { bashPath } from '../scripts/lib/run.mjs';

test.describe.configure({ mode: 'parallel' });

const root = fileURLToPath(new URL('..', import.meta.url));
const script = path.join(root, 'scripts', 'release.sh').replaceAll('\\', '/');
const bash = bashPath();

/** The environment for git in a scratch repository: an invented identity, and none of the caller's git settings. */
function scratchEnv(dir: string): NodeJS.ProcessEnv {
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_')));
  const globalConfig = path.join(dir, 'gitconfig');
  writeFileSync(globalConfig, '');
  return {
    ...env,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: globalConfig,
    // Git never looks above the scratch folder for a repository, so a
    // mistake in a test cannot reach this checkout.
    GIT_CEILING_DIRECTORIES: path.dirname(dir),
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.invalid',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.invalid',
    GIT_TERMINAL_PROMPT: '0',
    GIT_MERGE_AUTOEDIT: 'no',
  };
}

/**
 * The text of one line of Markdown outside its code spans, by CommonMark's
 * rule: a run of n backticks opens a span that the next run of exactly n
 * backticks closes, and a run that nothing closes is plain text. GitHub links
 * no @-mention inside a code span.
 */
function outsideCodeSpans(line: string): string {
  const runs = [...line.matchAll(/`+/g)];
  let outside = '';
  let from = 0;
  for (let i = 0; i < runs.length; i += 1) {
    const open = runs[i];
    const closeAt = runs.findIndex((run, j) => j > i && run[0].length === open[0].length);
    if (closeAt === -1) continue;
    const close = runs[closeAt];
    outside += line.slice(from, open.index);
    from = close.index! + close[0].length;
    i = closeAt;
  }
  return outside + line.slice(from);
}

interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** A clone of the scratch remote, with the commands that the tests run in it. */
class Clone {
  private changes = 0;

  constructor(readonly dir: string, private readonly env: NodeJS.ProcessEnv) {}

  git(...args: string[]): string {
    return execFileSync('git', args, { cwd: this.dir, env: this.env, encoding: 'utf8', stdio: 'pipe' }).trim();
  }

  /**
   * Commits a change with exactly this message, and returns the commit. Each
   * change is a new file, so that merging two branches never conflicts.
   */
  commit(message: string): string {
    this.changes += 1;
    const file = `${path.basename(this.dir)}-${this.changes}.txt`;
    writeFileSync(path.join(this.dir, file), `${this.changes}\n`);
    this.git('add', file);
    execFileSync('git', ['commit', '--quiet', '--cleanup=verbatim', '--file=-'], {
      cwd: this.dir, env: this.env, input: message,
    });
    return this.git('rev-parse', 'HEAD');
  }

  /** Commits each message in turn, and pushes main. */
  commitAndPush(...messages: string[]): string {
    for (const message of messages) this.commit(message);
    this.git('push', '--quiet', 'origin', 'main');
    return this.git('rev-parse', 'HEAD');
  }

  /** Writes the built files that the release job adds to its release-only commit. */
  writeDist(css = 'body{}') {
    mkdirSync(path.join(this.dir, 'dist'), { recursive: true });
    writeFileSync(path.join(this.dir, 'dist', 'github.css'), css);
    writeFileSync(path.join(this.dir, 'dist', 'github.js'), '(()=>{})();');
  }

  /**
   * Makes a release by hand, the way decision 11 lays it out and without the
   * script: a commit beside main's head that adds dist/, tagged and pushed.
   */
  releaseBesideMain(tag: string) {
    this.git('switch', '--quiet', '--detach');
    this.writeDist();
    this.git('add', '--force', 'dist');
    this.git('commit', '--quiet', '-m', `chore(release): ${tag}`);
    this.git('tag', '--annotate', '--message', tag, tag);
    this.git('switch', '--quiet', 'main');
    this.git('push', '--quiet', 'origin', `refs/tags/${tag}`);
  }

  run(...args: string[]): Run {
    const result = spawnSync(bash, [script, ...args], { cwd: this.dir, env: this.env, encoding: 'utf8' });
    if (result.error) throw result.error;
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  /**
   * Runs a workflow step's script here, as GitHub runs it (bash -eo
   * pipefail), with the script that it calls copied to scripts/release.sh.
   */
  runStep(stepScript: string, env: NodeJS.ProcessEnv): Run {
    mkdirSync(path.join(this.dir, 'scripts'), { recursive: true });
    writeFileSync(path.join(this.dir, 'scripts', 'release.sh'), readFileSync(script));
    const result = spawnSync(bash, ['-eo', 'pipefail', '-c', stepScript], {
      cwd: this.dir, env: { ...this.env, ...env }, encoding: 'utf8',
    });
    if (result.error) throw result.error;
    return { status: result.status, stdout: result.stdout, stderr: result.stderr };
  }

  /** Runs a subcommand that must succeed, and returns what it printed. */
  output(...args: string[]): string {
    const result = this.run(...args);
    expect(result.status, `release.sh ${args.join(' ')} failed: ${result.stderr}`).toBe(0);
    return result.stdout;
  }

  /** The branches and tags on the remote, as one "<object> <ref>" line each. */
  remoteRefs(): string[] {
    return this.git('ls-remote', '--refs', 'origin').split('\n').map((line) => line.replace('\t', ' ')).sort();
  }

  /** A second clone of the same remote, such as another push to main or a rerun of an older one. */
  cloneAgain(name: string): Clone {
    const dir = path.join(path.dirname(this.dir), name);
    execFileSync('git', ['clone', '--quiet', path.join(path.dirname(this.dir), 'remote.git'), dir], { env: this.env });
    return new Clone(dir, this.env);
  }
}

const scratchFolders: string[] = [];

/** A scratch repository with one commit on main, pushed to a bare origin beside it. */
function scratch(): Clone {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'org-html-github-release-'));
  scratchFolders.push(dir);
  const env = scratchEnv(dir);
  execFileSync('git', ['init', '--quiet', '--bare', '--initial-branch=main', path.join(dir, 'remote.git')], { env });
  const work = path.join(dir, 'work');
  execFileSync('git', ['init', '--quiet', '--initial-branch=main', work], { env });
  const clone = new Clone(work, env);
  expect(path.resolve(clone.git('rev-parse', '--show-toplevel'))).toBe(path.resolve(work));
  clone.git('remote', 'add', 'origin', path.join(dir, 'remote.git'));
  writeFileSync(path.join(work, '.gitignore'), 'dist/\n');
  clone.git('add', '.gitignore');
  clone.git('commit', '--quiet', '-m', 'chore: start the project');
  clone.git('push', '--quiet', '--set-upstream', 'origin', 'main');
  return clone;
}

test.afterEach(() => {
  for (const dir of scratchFolders.splice(0)) rmSync(dir, { recursive: true, force: true });
});

test.describe('the next version', () => {
  test('with no earlier release, the first release is v1.0.0', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar', 'fix: keep the sidebar on screen', 'feat!: rename the classes');
    expect(repo.output('last')).toBe('');
    expect(repo.output('next')).toBe('v1.0.0\n');
  });

  test('with no earlier release and no fix or feat commit, no release is due', () => {
    const repo = scratch();
    repo.commitAndPush('docs: describe the project');
    expect(repo.output('next')).toBe('');
  });

  test('a fix gives a patch', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.2.3');
    repo.commitAndPush('fix: keep the sidebar on screen');
    expect(repo.output('next')).toBe('v1.2.4\n');
  });

  test('a feat gives a minor, whatever fixes come with it', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.2.3');
    repo.commitAndPush('fix: keep the sidebar on screen', 'feat(tables): sort the columns', 'fix(tables): sort dates');
    expect(repo.output('next')).toBe('v1.3.0\n');
  });

  for (const message of ['feat!: rename the classes', 'fix(tables)!: drop the old filter syntax', 'refactor!: move the theme files']) {
    test(`a ! after the type gives a major: ${message}`, () => {
      const repo = scratch();
      repo.commitAndPush('feat: add the sidebar');
      repo.releaseBesideMain('v1.4.2');
      repo.commitAndPush('fix: keep the sidebar on screen', message);
      expect(repo.output('next')).toBe('v2.0.0\n');
    });
  }

  for (const footer of ['BREAKING CHANGE: the classes are renamed', 'BREAKING-CHANGE: the classes are renamed']) {
    test(`a ${footer.split(':')[0]} footer gives a major`, () => {
      const repo = scratch();
      repo.commitAndPush('feat: add the sidebar');
      repo.releaseBesideMain('v1.4.2');
      repo.commitAndPush(`feat: rename the classes\n\nThe old names clashed.\n\n${footer}\n`);
      expect(repo.output('next')).toBe('v2.0.0\n');
    });
  }

  test('a BREAKING CHANGE footer gives a major on a type that cuts no release too', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.4.2');
    repo.commitAndPush('docs: drop the old class names from the README\n\nBREAKING CHANGE: the old class names are gone\n');
    expect(repo.output('next')).toBe('v2.0.0\n');
  });

  test('a merge commit does not count, but the commits that it merges do', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.git('switch', '--quiet', '--create', 'side');
    repo.commit('docs: describe the sidebar');
    repo.git('switch', '--quiet', 'main');
    repo.commit('test: cover the sidebar');
    repo.git('merge', '--quiet', '--no-ff', '--message', 'feat: merge the side branch', 'side');
    repo.git('push', '--quiet', 'origin', 'main');
    expect(repo.git('rev-list', '--merges', '--count', 'v1.0.0^..main')).toBe('1');
    expect(repo.output('next')).toBe('');

    repo.git('switch', '--quiet', 'side');
    repo.commit('fix: keep the sidebar on screen');
    repo.git('switch', '--quiet', 'main');
    repo.git('merge', '--quiet', '--no-ff', '--message', 'Merge branch side', 'side');
    expect(repo.output('next')).toBe('v1.0.1\n');
  });

  test('BREAKING CHANGE counts only at the start of a line of the body', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.4.2');
    repo.commitAndPush(
      'fix(deps): bump a package\n\nIts notes say:\n> BREAKING CHANGE: something upstream\n',
      'fix: say that a BREAKING CHANGE: needs a major',
    );
    expect(repo.output('next')).toBe('v1.4.3\n');
  });

  test('only chore, docs, ci, test, build and chore(deps-dev) commits give no release', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush(
      'chore: tidy the scripts',
      'docs(readme): describe the filters',
      'ci(deps): bump actions/checkout from 6 to 7',
      'test(tables): cover an empty table',
      'build: pin esbuild',
      'chore(deps-dev): bump @playwright/test from 1.65.0 to 1.65.1',
    );
    expect(repo.output('next')).toBe('');
  });

  test('fix(deps), as Dependabot writes it for a runtime dependency, gives a patch', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush([
      'fix(deps): bump github-markdown-css from 5.9.0 to 5.10.0',
      '',
      'Bumps [github-markdown-css](https://github.com/sindresorhus/github-markdown-css) from 5.9.0 to 5.10.0.',
      '- [Release notes](https://github.com/sindresorhus/github-markdown-css/releases)',
      '',
      '---',
      'updated-dependencies:',
      '- dependency-name: github-markdown-css',
      '  dependency-type: direct:production',
      '',
    ].join('\n'));
    expect(repo.output('next')).toBe('v1.0.1\n');
  });

  test('a type is read whatever its case', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush('Feat: add the filters');
    expect(repo.output('next')).toBe('v1.1.0\n');
  });

  test('a word that only starts like a type does not count', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush('fixup: the sidebar', 'feature: the filters', 'fix the sort', 'feat add the toc', 'Merge branch fix: x');
    expect(repo.output('next')).toBe('');
  });

  test('the last release is found when its tag sits beside main, and commits before it do not count', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush('fix: keep the sidebar on screen');
    // The tag is not on main, so git describe cannot find it.
    expect(() => repo.git('describe', '--tags', '--abbrev=0', 'main')).toThrow();
    expect(repo.output('last')).toBe('v1.0.0\n');
    expect(repo.output('next')).toBe('v1.0.1\n');
  });

  test('the last release is the highest version beside main, and a tag off main is ignored', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush('feat: add the filters');
    repo.releaseBesideMain('v1.1.0');
    // A tag on a branch that never reached main, whose parent is not on
    // main either.
    repo.git('switch', '--quiet', '--create', 'spike');
    repo.commit('feat!: try another layout');
    repo.commit('feat: try a wider sidebar');
    repo.git('tag', '--annotate', '--message', 'v9.0.0', 'v9.0.0');
    repo.git('switch', '--quiet', 'main');
    // A tag that is not a release version.
    repo.git('tag', 'v2-draft');
    repo.commitAndPush('fix: sort dates');
    expect(repo.output('last')).toBe('v1.1.0\n');
    expect(repo.output('next')).toBe('v1.1.1\n');
  });

  test('last <rev> finds the last release before another commit, such as the remote\'s main, whatever is checked out', () => {
    const repo = scratch();
    const first = repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush('feat: add the filters');
    repo.releaseBesideMain('v1.1.0');
    // A rerun of the run for the first release checks out its commit.
    repo.git('switch', '--quiet', '--detach', first);
    expect(repo.output('last')).toBe('v1.0.0\n');
    expect(repo.output('last', 'origin/main')).toBe('v1.1.0\n');
    const missing = repo.run('last', 'no-such-branch');
    expect(missing.status).not.toBe(0);
    expect(missing.stderr).toContain('no-such-branch is not a commit');
  });
});

test.describe('the plan', () => {
  test('says when a release is due, and its tag', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    expect(repo.output('plan')).toBe('state=release\ntag=v1.0.0\n');
  });

  test('says when no release is due', () => {
    const repo = scratch();
    repo.commitAndPush('docs: describe the project');
    expect(repo.output('plan')).toBe('state=none\ntag=\n');
  });

  test('fails, and prints no state, when it cannot reach the remote', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.git('remote', 'set-url', 'origin', path.join(path.dirname(repo.dir), 'missing.git'));
    const result = repo.run('plan');
    expect(result.status).not.toBe(0);
    expect(result.stdout).toBe('');
  });

  test('says stale when main on the remote has moved past this commit', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.cloneAgain('newer').commitAndPush('fix: keep the sidebar on screen');
    expect(repo.output('plan')).toBe('state=stale\ntag=\n');
  });

  test('after the tag is pushed, a rerun cuts no new release and finishes the one it cut', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.writeDist();
    repo.output('commit', 'v1.0.0');
    repo.output('push', 'v1.0.0');
    expect(repo.output('next')).toBe('');
    expect(repo.output('plan')).toBe('state=released\ntag=v1.0.0\n');
    // A rerun starts from a new checkout of the same commit.
    const rerun = repo.cloneAgain('rerun');
    expect(rerun.output('plan')).toBe('state=released\ntag=v1.0.0\n');
  });

  test('of two pushes close together, only the newer one releases, and only once', () => {
    const older = scratch();
    older.commitAndPush('feat: add the sidebar');
    const newer = older.cloneAgain('newer');
    newer.commitAndPush('fix: keep the sidebar on screen');

    expect(older.output('plan')).toBe('state=stale\ntag=\n');
    expect(newer.output('plan')).toBe('state=release\ntag=v1.0.0\n');
    newer.writeDist();
    newer.output('commit', 'v1.0.0');
    newer.output('push', 'v1.0.0');

    // The older run, rerun later, still releases nothing, and the newer one
    // finishes its release without a second tag.
    older.git('fetch', '--quiet', '--tags');
    expect(older.output('plan')).toBe('state=stale\ntag=\n');
    expect(newer.output('plan')).toBe('state=released\ntag=v1.0.0\n');
    expect(newer.remoteRefs().filter((ref) => ref.includes('refs/tags/'))).toHaveLength(1);
  });
});

test.describe('the release-only commit', () => {
  test('holds main\'s files and dist/, and sits beside main', () => {
    const repo = scratch();
    const main = repo.commitAndPush('feat: add the sidebar');
    repo.writeDist();
    const commit = repo.output('commit', 'v1.0.0').trim();

    expect(repo.git('rev-parse', 'v1.0.0^{commit}')).toBe(commit);
    // Its one parent is main's head.
    expect(repo.git('log', '-1', '--format=%P', commit)).toBe(main);
    expect(repo.git('diff', '--name-status', main, commit).split('\n')).toEqual(['A\tdist/github.css', 'A\tdist/github.js']);
    expect(repo.git('show', `${commit}:dist/github.css`)).toBe('body{}');
    expect(repo.git('cat-file', '-t', 'v1.0.0')).toBe('tag');
    expect(repo.git('ls-tree', '-r', '--name-only', 'main')).not.toContain('dist/');
  });

  test('moves no branch and changes nothing in the checkout', () => {
    const repo = scratch();
    const main = repo.commitAndPush('feat: add the sidebar');
    repo.writeDist();
    repo.output('commit', 'v1.0.0');

    expect(repo.git('symbolic-ref', 'HEAD')).toBe('refs/heads/main');
    expect(repo.git('rev-parse', 'main')).toBe(main);
    expect(repo.git('status', '--porcelain')).toBe('');
    expect(repo.git('ls-files', 'dist')).toBe('');
    expect(repo.git('branch', '--list', '--format=%(refname)')).toBe('refs/heads/main');
  });

  test('refuses a tag that exists already, and leaves it where it is', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.writeDist();
    const first = repo.output('commit', 'v1.0.0').trim();
    repo.writeDist('body{color:red}');
    const again = repo.run('commit', 'v1.0.0');
    expect(again.status).not.toBe(0);
    expect(again.stderr).toContain('v1.0.0 exists already');
    expect(repo.git('rev-parse', 'v1.0.0^{commit}')).toBe(first);
  });

  test('refuses to commit without dist/', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    const result = repo.run('commit', 'v1.0.0');
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain('dist/');
    expect(repo.git('tag', '--list')).toBe('');
  });

  test('refuses a tag that is not vX.Y.Z', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.writeDist();
    const result = repo.run('commit', '1.0.0');
    expect(result.status).not.toBe(0);
    expect(repo.git('tag', '--list')).toBe('');
  });
});

test.describe('the push', () => {
  test('sends the tag alone, and leaves main on the remote as it was', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    const before = repo.remoteRefs();
    repo.writeDist();
    repo.output('commit', 'v1.0.0');
    // A local commit on main that the push must not send.
    repo.commit('docs: a note not yet pushed');
    repo.output('push', 'v1.0.0');

    const tag = repo.git('rev-parse', 'v1.0.0');
    expect(repo.remoteRefs()).toEqual([...before, `${tag} refs/tags/v1.0.0`].sort());
  });

  test('never moves a tag that the remote has already', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    const other = repo.cloneAgain('other');
    other.writeDist('body{color:blue}');
    other.output('commit', 'v1.0.0');
    other.output('push', 'v1.0.0');
    const pushed = repo.remoteRefs();

    // This clone has not fetched the tag, so it makes its own v1.0.0.
    repo.writeDist();
    repo.output('commit', 'v1.0.0');
    const result = repo.run('push', 'v1.0.0');
    expect(result.status).not.toBe(0);
    expect(repo.remoteRefs()).toEqual(pushed);
  });
});

test.describe('the release notes', () => {
  test('list the commits since the last release, by kind', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush('fix(toc): keep the sidebar on screen');
    const docs = repo.commit('docs: describe the filters');
    const feat = repo.commit('feat(tables): add the filters');
    repo.commitAndPush('feat!: rename the classes\n\nThe old names clashed.\n');
    repo.writeDist();
    repo.output('commit', 'v2.0.0');

    const short = (commit: string) => repo.git('rev-parse', '--short', commit);
    const fix = repo.git('rev-parse', 'HEAD~3');
    const breaking = repo.git('rev-parse', 'HEAD');
    expect(repo.output('notes', 'v2.0.0')).toBe([
      '## Breaking changes',
      '',
      `- feat!: rename the classes (${short(breaking)})`,
      '',
      '## Features',
      '',
      `- feat(tables): add the filters (${short(feat)})`,
      '',
      '## Fixes',
      '',
      `- fix(toc): keep the sidebar on screen (${short(fix)})`,
      '',
      '## Other changes',
      '',
      `- docs: describe the filters (${short(docs)})`,
      '',
    ].join('\n'));
  });

  test('put no @ outside a code span, so that no subject mentions anyone, and keep issue links', () => {
    const repo = scratch();
    const subjects = [
      'chore(deps-dev): bump @playwright/test from 1.65.0 to 1.65.1',
      'fix: thank @someone and @an-org/a-team for the report (#13)',
      'docs: say `@code` is a decorator, inside a `b @c d` span',
      'fix: write to user@example.invalid',
      'docs: an unclosed ``` run, and an @tail`',
      // An @ straight after a backtick that closes a span opened in an
      // earlier word.
      'docs: say `npm i -g`@latest works',
      'fix: `a b`@c',
      'fix: ``a b``@d',
      'fix: `x`@y, as asked in (#13), and in #14',
    ];
    repo.commitAndPush(...subjects);
    repo.writeDist();
    repo.output('commit', 'v1.0.0');

    const lines = repo.output('notes', 'v1.0.0').split('\n');
    const line = (subject: string) => {
      const hash = repo.git('log', '-1', '--format=%h', '--fixed-strings', `--grep=${subject}`);
      const found = lines.find((each) => each.endsWith(` (${hash})`));
      expect(found, subject).toBeDefined();
      return found!.slice(0, -` (${hash})`.length);
    };
    // A subject with an @ and no backtick: each word with an @ in a span.
    expect(line(subjects[0])).toBe('- chore(deps-dev): bump `@playwright/test` from 1.65.0 to 1.65.1');
    expect(line(subjects[1])).toBe('- fix: thank `@someone` and `@an-org/a-team` for the report (#13)');
    // A subject with an @ and a backtick: the whole subject in a span whose
    // fence is longer than any run of backticks in it, around its issue numbers.
    expect(line(subjects[5])).toBe('- `` docs: say `npm i -g`@latest works ``');
    expect(line(subjects[6])).toBe('- `` fix: `a b`@c ``');
    expect(line(subjects[7])).toBe('- ``` fix: ``a b``@d ```');
    expect(line(subjects[8])).toBe('- `` fix: `x`@y, as asked in `` (#13)`` , and in `` #14');

    for (const each of lines) {
      expect(outsideCodeSpans(each), each).not.toContain('@');
    }
    expect(outsideCodeSpans(line(subjects[1]))).toContain('(#13)');
    expect(outsideCodeSpans(line(subjects[8]))).toContain('(#13)');
    expect(outsideCodeSpans(line(subjects[8]))).toContain('#14');
  });

  test('the code-span reader that the test above uses sees a mention outside a span', () => {
    expect(outsideCodeSpans('a `b` @c')).toBe('a  @c');
    expect(outsideCodeSpans('a ``b` @c``')).toBe('a ');
    expect(outsideCodeSpans('an unclosed `` @c')).toBe('an unclosed `` @c');
  });

  test('of the first release list every commit, and leave out empty kinds', () => {
    const repo = scratch();
    const start = repo.git('rev-parse', 'HEAD');
    const feat = repo.commitAndPush('feat: add the sidebar');
    repo.writeDist();
    repo.output('commit', 'v1.0.0');

    const short = (commit: string) => repo.git('rev-parse', '--short', commit);
    expect(repo.output('notes', 'v1.0.0')).toBe([
      '## Features',
      '',
      `- feat: add the sidebar (${short(feat)})`,
      '',
      '## Other changes',
      '',
      `- chore: start the project (${short(start)})`,
      '',
    ].join('\n'));
  });
});

test('every step of the release workflow runs in bash with pipefail, so that a failure before a pipe fails the step', () => {
  // GitHub runs shell: bash as bash -eo pipefail, but a step with no shell as bash -e alone.
  const workflow = readFileSync(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8').replaceAll('\r\n', '\n');
  expect(workflow).toMatch(/^defaults:\n {2}run:\n {4}shell: bash\n/m);
  // No job or step sets a shell of its own.
  const shells = [...workflow.matchAll(/^\s*shell:\s*(.*)$/gm)].map((match) => match[1].trim());
  expect(shells).toEqual(['bash']);
});

test.describe('the live demo\'s deploy', () => {
  // The deploy job's guard, read from the workflow: a run that built the demo
  // of an older release must not deploy it over the newest release's demo.
  const guard = (parse(readFileSync(path.join(root, '.github', 'workflows', 'release.yml'), 'utf8')) as {
    jobs: { deploy: { steps: { id?: string; run?: string }[] } };
  }).jobs.deploy.steps.find((step) => step.id === 'newest')?.run ?? '';

  function deployRun(repo: Clone, tag: string) {
    const output = path.join(path.dirname(repo.dir), 'github-output');
    writeFileSync(output, '');
    const result = repo.runStep(guard, { TAG: tag, GITHUB_OUTPUT: output });
    expect(result.status, result.stderr).toBe(0);
    return { stdout: result.stdout, output: readFileSync(output, 'utf8') };
  }

  test('deploys a demo whose release is the newest on main', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    expect(deployRun(repo, 'v1.0.0').output).toBe('deploy=true\n');
  });

  test('skips, with a notice and without failing, a demo whose release a newer one has replaced', () => {
    const repo = scratch();
    repo.commitAndPush('feat: add the sidebar');
    repo.releaseBesideMain('v1.0.0');
    repo.commitAndPush('fix: keep the sidebar on screen');
    repo.releaseBesideMain('v1.0.1');
    const { stdout, output } = deployRun(repo, 'v1.0.0');
    expect(output).toBe('deploy=false\n');
    expect(stdout).toMatch(/^::notice title=Live demo::.*v1\.0\.1/m);
  });
});

test('this checkout tracks no file under dist/, because only release commits hold it', () => {
  const tracked = execFileSync('git', ['ls-files', 'dist'], { cwd: root, encoding: 'utf8' });
  expect(tracked).toBe('');
});
