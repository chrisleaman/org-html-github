// The guards in the GitHub Actions workflows, read from the files themselves:
// what starts the release workflow, which job may write, and which job may
// deploy the live demo (decision 11, Routine choices, Q12 and Q29). These
// tests need no browser.

import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = fileURLToPath(new URL('..', import.meta.url));

type Step = { uses?: string; run?: string; with?: Record<string, unknown> };
type Job = {
  if?: string;
  needs?: string | string[];
  permissions?: Record<string, string>;
  environment?: { name: string; url?: string };
  concurrency?: unknown;
  outputs?: Record<string, string>;
  steps: Step[];
};
type Workflow = {
  on: Record<string, unknown>;
  permissions: Record<string, string>;
  concurrency: { group: string; 'cancel-in-progress': boolean };
  jobs: Record<string, Job>;
};

function workflow(name: string): Workflow {
  return parse(readFileSync(path.join(root, '.github', 'workflows', name), 'utf8')) as Workflow;
}

const release = workflow('release.yml');
const jobs = release.jobs;

test.describe('the release workflow', () => {
  test('starts on a push to main, or by hand with no inputs, and on nothing else', () => {
    expect(Object.keys(release.on).sort()).toEqual(['push', 'workflow_dispatch']);
    expect(release.on.push).toEqual({ branches: ['main'] });
    expect(release.on.workflow_dispatch ?? null).toBeNull();
  });

  test('runs one run on main at a time, never cancels one that runs, and keeps a run on another branch out of that queue', () => {
    // GitHub keeps one waiting run per group, and a newer run cancels it. A
    // run by hand on another branch does nothing, so it gets a group of its
    // own, where it can cancel no push's run.
    expect(release.concurrency).toEqual({
      group: '${{ github.ref == \'refs/heads/main\' && \'release\' || format(\'release-elsewhere-{0}\', github.run_id) }}',
      'cancel-in-progress': false,
    });
  });

  test('has each job check the repository and main, because a run by hand can start on any branch', () => {
    for (const [name, job] of Object.entries(jobs)) {
      expect(job.if, name).toContain('github.repository == \'chrisleaman/org-html-github\'');
      expect(job.if, name).toContain('github.ref == \'refs/heads/main\'');
    }
  });

  test('builds, tags and purges only on a push, so that a run by hand releases nothing', () => {
    expect(Object.keys(jobs)).toEqual(['build', 'release', 'purge', 'demo', 'deploy']);
    for (const name of ['build', 'release', 'purge']) {
      expect(jobs[name].if, name).toContain('github.event_name == \'push\'');
    }
  });

  test('builds the demo after the release and the purge, or in a run by hand, and deploys it after that', () => {
    expect(jobs.demo.needs).toEqual(['release', 'purge']);
    expect(jobs.demo.if).toContain('needs.purge.result == \'success\'');
    expect(jobs.demo.if).toContain('github.event_name == \'workflow_dispatch\'');
    expect(jobs.deploy.needs).toBe('demo');
    expect(jobs.deploy.if).toContain('needs.demo.result == \'success\'');
    expect(jobs.deploy.environment?.name).toBe('github-pages');
  });

  test('lets the release job alone write to the repo, and the deploy job alone deploy to GitHub Pages', () => {
    expect(release.permissions).toEqual({ contents: 'read' });
    const granted = Object.fromEntries(
      Object.entries(jobs).filter(([, job]) => job.permissions).map(([name, job]) => [name, job.permissions]),
    );
    expect(granted).toEqual({
      release: { contents: 'write' },
      deploy: { pages: 'write', 'id-token': 'write' },
    });
  });

  test('builds the demo of the newest release on main, also in a re-run of an older run', () => {
    const scripts = jobs.demo.steps.map((step) => step.run ?? '').join('\n');
    expect(scripts).toContain('bash scripts/release.sh last origin/main');
    expect(scripts).toContain('node scripts/demo.mjs --release "$tag"');
  });

  test('deploys the artifact of the demo job\'s own attempt, so that a re-run deploys what it built, for a week', () => {
    const upload = jobs.demo.steps.find((step) => step.uses?.startsWith('actions/upload-pages-artifact@'));
    const deploy = jobs.deploy.steps.find((step) => step.uses?.startsWith('actions/deploy-pages@'));
    expect(upload?.with?.name).toBe('github-pages-attempt-${{ github.run_attempt }}');
    expect(upload?.with?.['retention-days']).toBe(7);
    expect(jobs.demo.outputs?.artifact).toBe(upload?.with?.name);
    expect(deploy?.with?.artifact_name).toBe('${{ needs.demo.outputs.artifact }}');
  });
});

for (const name of ['ci.yml', 'release.yml']) {
  test.describe(name, () => {
    const steps = Object.values(workflow(name).jobs).flatMap((job) => job.steps);

    test('puts no expression into a script, where text from outside could run as code', () => {
      for (const step of steps.filter((each) => each.run !== undefined)) {
        expect(step.run, step.run).not.toContain('${{');
      }
    });

    test('pins every action to a commit', () => {
      for (const step of steps.filter((each) => each.uses !== undefined)) {
        expect(step.uses, step.uses).toMatch(/^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/);
      }
    });
  });
}
