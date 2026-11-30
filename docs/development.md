# Development

This page is for people who work on the theme itself. The
[README](../README.md) says how to use it.

## Tools

- [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/), at the
  version that `packageManager` in `package.json` names.
- [just](https://just.systems/), to run the recipes below.
- [Docker](https://www.docker.com/). The sample pages export in a pinned Emacs
  image, and the tests run Chromium in Playwright's pinned Linux image. You do
  not need Emacs or a local browser.
- Git and bash. The release job's tests run `scripts/release.sh` in scratch
  git repositories. On Windows they use the bash that comes with Git for
  Windows, not `bash` on PATH, which can be WSL's.

## Recipes

| Recipe | What it does |
|:--|:--|
| `just setup` | Installs the packages, builds the Emacs image and pulls the browser image. Run it once after you clone, and again after a dependency changes. |
| `just build` | Bundles `dist/github.css` and `dist/github.js` with esbuild. It fails when `dist/github.css` is over 12 KB gzipped or `dist/github.js` is over 6 KB gzipped. |
| `just watch` | Rebuilds `dist/` on every change under `src/`. |
| `just export` | Exports each sample page, `samples/*.org`, to `out/samples/*.html` with `emacs --batch -Q`. |
| `just local-pages` | Builds, exports, and copies each sample page to `out/local/`, with the theme's `github.css` and `github.js` beside it, so that it opens from disk in a browser with the theme you just built. The pages in `out/samples/` link the theme on jsDelivr, which serves only released files. |
| `just demo` | Builds the [live demo](#live-demo) in `out/demo/` from the sample pages in your checkout, or with a tag, such as `just demo v1.0.0`, from that release's sample pages. The pages load the released theme from jsDelivr, not the theme you built, so the export needs the network. Open `out/demo/index.html`. |
| `just test` | Builds, exports, and runs every test. |
| `just test-update-screenshots` | Builds, exports, and rewrites each screenshot baseline that no longer matches. |

`dist/` and `out/` are not committed. Only release commits hold `dist/`.

## Layout

```
github.setup        the setup file
src/css/github.css  the upstream CSS, then one @import line per Org-layer partial
src/css/org-*.css   Org-layer partials, one per feature
src/js/github.js    one import line per feature module
src/js/*.js         feature modules
src/js/lib/*.js     rules that several feature modules share
samples/*.org       sample pages, with invented content
docker/Dockerfile   Emacs 31.1 with Org 9.8.13 from GNU ELPA and htmlize from NonGNU ELPA
scripts/            the build, the export, the local pages, the live demo and the test runner that the
                    recipes call, and release.sh and purge.mjs, which the release workflow calls
tests/              Playwright tests, and screenshot baselines in tests/__screenshots__/
.github/            the CI and release workflows, and the Dependabot settings
```

## How the tests see unreleased files

The tests open the exact HTML that `just export` wrote. The sample pages name
the setup file by relative path (`#+SETUPFILE: ../github.setup`), so the
export uses the setup file in your checkout, but the HTML still links the
theme's CSS and JS on jsDelivr.

The tests read that jsDelivr prefix from `github.setup`: it is the folder of
the `dist/github.css` link. Playwright answers every request under the prefix
from local `dist/`, so the tests check the files you just built. It serves the
sample pages from `http://samples.test/`, answered from `out/samples/`. A file
that the export did not write, such as an image beside a sample page, is
answered from `samples/`. Any other request is blocked and fails the test, and
so does a request for a file that `dist/` does not have.

`just test` starts Chromium as a Playwright server in
`mcr.microsoft.com/playwright:v<version>-noble`, where `<version>` is the
`@playwright/test` version in the lockfile. The tests run on your machine and
connect to it. To run some of the tests only, pass Playwright's own arguments
to the script after a build and an export:

```sh
node scripts/test.mjs tests/page.spec.ts
```

## Screenshots

Each sample page is compared with a full-page baseline at 1280px and 390px
wide, in light and dark mode, in Chromium. The baselines are in
`tests/__screenshots__/screenshots.spec.ts/`. A new sample page gets its
screenshot tests with no change to the tests.

A feature's own tests can also compare a state that needs a click or a key
press, such as a sorted table, with a baseline. Those baselines are in
`tests/__screenshots__/<feature>.spec.ts/`.

The screenshot at the top of the [README](../README.md) is a baseline too:
`tests/__screenshots__/overview.spec.ts/`, the top of the readme sample page
in a 1280×800 window, in light and dark mode. So is the screenshot under
each heading in the README's Features section:
`tests/__screenshots__/features.spec.ts/`, one for each feature, cropped from
its sample page, in light and dark mode. A change to the look updates them
with the other baselines.

The browser always renders on Linux in the pinned image, so a baseline made on
any machine matches in CI. After a change that should alter the look of a
page, run `just test-update-screenshots`, look at each changed PNG, and commit
the baselines with the change.

The comparison is strict. `playwright.config.ts` sets Playwright's `threshold`
to 0 and allows no differing pixel, so a screenshot fails when the colour of
any pixel changes, even by one level. Only pixels that Playwright judges
anti-aliased, such as the edges of letters, are skipped. The pinned image
renders the same pixels on every machine, so the gate needs no tolerance.
Playwright's default, 0.2, passed a 15% tint of any colour, and
`just test-update-screenshots` rewrites only the baselines that fail, so a
change like that left its baselines stale.

One screenshot has a tolerance of its own: the copy button after a copy, in
`tests/__screenshots__/code.spec.ts/copied-*.png`. Chromium draws the button's
rounded corners one of two ways from run to run, so that screenshot allows a
threshold of 0.01, which still fails a 15% tint of the colours it shows.

A rule whose state no baseline shows cannot fail a screenshot: the copy
button's failed state and its focus ring, and the Filters button's focus
ring, for example. The colours that those rules use are on other baselines,
so a change to an upstream colour still fails.

## Adding a feature

A feature adds its own files, and one import line in an entry file for each
CSS partial and JS module, so that features built in parallel do not edit the
same lines:

- **CSS:** `src/css/org-<feature>.css`, and `@import "./org-<feature>.css";`
  at the end of `src/css/github.css`. A feature with more than one partial,
  such as code blocks with `org-syntax.css` and `org-code.css`, adds one
  `@import` line for each. Use the upstream CSS variables for every
  colour. A `color-mix()` of upstream variables is fine. `tests/colours.spec.ts`
  fails on a literal colour in any partial, including one inside a colour
  function, and on a colour variable that the upstream CSS does not define in
  both modes.
- **JS:** `src/js/<feature>.js`, and `import './<feature>.js';` at the end of
  `src/js/github.js`. A module does its work when it is imported. The setup
  file loads the script with `defer`, so the page is parsed by then.
- **Sample page:** `samples/<feature>.org`, with invented content, starting
  with `#+SETUPFILE: ../github.setup`.
- **Demo entry:** an entry for the sample page in `pages` in
  `scripts/demo.mjs`, which says what the page shows on the live demo's index
  page. `tests/demo.spec.ts` fails until the entry is there.
- **Tests:** `tests/<feature>.spec.ts`. Import `test` and `expect` from
  `./fixtures`, and open the page with `openSample('<feature>')`.
- **README screenshot:** a test in `tests/features.spec.ts` that crops the
  sample page to the feature, in light and dark mode, and a `<picture>` under
  the feature's heading in the README that shows the two baselines, as the
  other features have.
- **Baselines:** run `just test-update-screenshots` to make the new page's
  baselines.
- **After a rebase that touches baselines:** never pick a side in a conflict
  on a baseline PNG. Other features change the shared sample pages too, so
  neither side is right. Regenerate the baselines with
  `just test-update-screenshots`, check that the features already on `main`
  and your own explain each changed baseline, and commit them.

`.gitattributes` gives both entry files git's union merge, so two branches
that each add an import line merge without a conflict. The merge decides the
order of those lines, so a CSS partial must not depend on where its `@import`
line sits, and a JS module must not depend on running before or after another
module.

## Continuous integration

GitHub Actions runs `.github/workflows/ci.yml` on every pull request,
Dependabot's included, and on every push to a branch of this repo. It runs the
same recipes as your machine, on Linux:

- `just build`, which fails when a file is over its size budget;
- `just export`, in the same pinned Emacs image;
- `just test`, the screenshot and behaviour tests, in Chromium only, in the
  same pinned browser image.

Because the images are the same, baselines that you make with
`just test-update-screenshots` pass in CI unchanged.

A pull request from a branch of this repo runs CI twice, once for the push and
once for the pull request. That is expected. A push to `main` also starts the
release workflow, which runs the same checks again before it cuts a release
(see [Releases](#releases)).

When a test fails, the run keeps Playwright's HTML report as an artifact,
`playwright-report-attempt-<n>`, for 30 days. It holds the expected, actual
and diff images of each failed screenshot, and a trace of each failed test.
Download it from the run's summary page, unzip it, and open it with
`pnpm exec playwright show-report <folder>`.

## Upstream updates

Dependabot (`.github/dependabot.yml`) looks for new releases of the npm
packages and the GitHub Actions once a week, and opens one pull request for
each. CI runs on it. Nothing merges itself: you merge each pull request by
hand.

An upstream CSS release arrives like this:

1. Dependabot opens a pull request that bumps `github-markdown-css` in
   `package.json` and `pnpm-lock.yaml`. Its commit message is
   `fix(deps): bump github-markdown-css from <old> to <new>`.
2. CI builds the theme with the new upstream CSS, and compares every sample
   page with its screenshot baselines.
3. If CI passes, the sample pages look as their baselines do. Merge the pull
   request.
4. If a screenshot differs, download the report and look at each diff. When
   the Org layer still fits the new look, check out the pull request's
   branch, run `just test-update-screenshots`, look at each changed PNG, and
   commit the baselines with a `test:` message. When the new look breaks the
   Org layer, fix the Org layer on that branch first. Push, and merge once CI
   passes.

The merge cuts a patch release (see Releases), because the commit is a `fix`.
Every runtime dependency, which the build bundles into `dist/`, commits as
`fix(deps): …`. Dev dependencies commit as `chore(deps-dev): …`, and GitHub
Actions as `ci(deps): …`, so they cut no release.

A `@playwright/test` update also changes the browser image, because its tag
follows the Playwright version. Its screenshots can then differ with no change
to the theme. Update the baselines in the same way.

## Releases

A push to `main` cuts a release when its commits call for one.
`.github/workflows/release.yml` reads the message of each commit since the
last release, in the [Conventional Commits](https://www.conventionalcommits.org/)
form `type(scope): summary`:

| Commit message | Release |
|:--|:--|
| `fix: …` or `fix(scope): …` | A patch, such as v1.4.2 to v1.4.3. |
| `feat: …` or `feat(scope): …` | A minor, such as v1.4.2 to v1.5.0. |
| `!` before the colon, such as `feat!: …` or `refactor(toc)!: …`, or a line in the body that starts with `BREAKING CHANGE: ` | A major, such as v1.4.2 to v2.0.0, whatever the type. |
| Any other type, such as `docs`, `test`, `ci`, `build`, `chore` or `refactor` | No release. |

The commit that asks for the most decides, so a `feat` and two `fix` commits
cut a minor. `BREAKING-CHANGE: ` counts as `BREAKING CHANGE: `, and a type
counts in any case, so `Fix:` is a `fix`. Merge commits do not count. The
first release is v1.0.0. Pick the type for what the change does to the pages
that link the theme: a `fix` or a `feat` reaches every page that links `@1`
at once, and a change to the tests, the docs or CI reaches none.

The release workflow does this:

1. **Decides.** `scripts/release.sh plan` works out the next version. When no
   release is due, the run stops here.
2. **Checks.** It runs `just setup` and `just test` on the commit, the same
   checks as CI. A commit that fails them cuts no release.
3. **Commits beside `main`.** It makes a release-only commit on top of
   `main`'s head that adds the built `dist/` with `git add -f`, and tags it
   `vX.Y.Z`. It pushes the tag only, never `main`, so `main` never holds
   `dist/`. jsDelivr serves the theme's files from the tag.
4. **Writes the GitHub release.** Its notes list the release's commits,
   under Breaking changes, Features, Fixes and Other changes.
5. **Purges jsDelivr's cache** of the `@1` URLs of `github.setup`,
   `dist/github.css` and `dist/github.js`, so that pages get the new release
   at once. This runs in a job of its own. jsDelivr can throttle a purge. A
   failed or throttled purge fails the run: re-run the failed jobs after the
   time that its error gives. The re-run purges again, tags nothing, and then
   deploys the live demo.
6. **Deploys the live demo** of the release to GitHub Pages, in two more
   jobs. See [Live demo](#live-demo).

The tags sit beside `main`, not on it, so `git describe` on `main` cannot find
the last release. To see the last release, and the release that your branch
cuts when it reaches `main`:

```sh
git fetch --tags
bash scripts/release.sh last
bash scripts/release.sh next
```

On Windows, run them in Git Bash, because `bash` in PowerShell can be WSL's.
`next` prints nothing when no release is due.

When pushes to `main` come close together, or a run is re-run:

- **One run at a time.** While a run goes, GitHub keeps one more run
  waiting, and a newer push to `main` takes its place. The newer run
  releases the commits of the run that it replaced too, so a burst of merges
  cuts one release.
- **Only `main`'s head.** A run whose commit is no longer the head of `main`
  releases nothing and says so. The run for the newer push releases its
  commits.
- **No second tag.** A pushed tag is never moved or deleted. A re-run after
  the tag was pushed tags nothing: it writes the GitHub release if that is
  missing, and purges again.
- **Re-run the newest run only.** A re-run joins the same queue as a new
  push. If you re-run an older run while a newer one waits, the re-run takes
  the waiting run's place and GitHub cancels the newer run. The older run then
  releases nothing, because its commit is not `main`'s head, and the newer
  commits wait for the next push. So re-run only the newest run of the
  release workflow, when no run is waiting. If a newer run was cancelled this
  way, re-run that one.

## Live demo

The [live demo](https://chrisleaman.github.io/org-html-github/) on GitHub
Pages shows the sample pages of the latest release, with an index page that
links each one. It is the one place where pages name the setup file by its
jsDelivr URL, as users' pages do. The tests never use that form, because the
sample pages name the setup file by relative path.

`scripts/demo.mjs` builds it in `out/demo/`:

1. It copies each sample page to `out/demo-src/`, with its
   `#+SETUPFILE: ../github.setup` line changed to the URL in
   [Usage](../README.md#usage). It reads the URL from `github.setup`.
2. It exports the copies in the pinned Emacs image. Org asks before it
   fetches a remote setup file, and batch mode cannot answer, so the export
   allows that one URL in `org-safe-remote-resources` and fetches nothing
   else.
3. It writes `index.html`, which says what each page shows. That text is in
   `pages` in the script.
4. For a release, it changes each page's links to the theme's CSS and JS
   from `@1` to the release's exact version, such as `@1.1.0`. jsDelivr
   tells browsers to keep a file at `@1` for a week, so a reader who saw the
   demo before a release would still see the release before. A file at an
   exact version has a URL of its own, so the browser fetches it. The index
   still shows the `@1` line, which is the one that users copy.
5. It puts a link back to the index page, "← All demo pages", above each
   sample page's title. Only the demo adds it, so `homeLink` in the script
   holds it, not the sample pages.
6. It checks that each page links the theme on jsDelivr, which shows that Org
   applied the setup file, that each sample page links back to the index,
   and that every file that a page loads is in the folder.

`just demo` builds the demo from the sample pages in your checkout, and its
pages link `@1`. `just demo <tag>`, such as `just demo v1.0.0`, builds the
demo of that release, exactly as the release workflow does. Run
`git fetch --tags` first.

The release workflow builds and deploys the demo in two jobs, after the
purge:

- **demo** finds the newest release on `main` with
  `scripts/release.sh last origin/main`. After a push, that is the release
  that the run cut, because push runs go one at a time. A re-run of an older
  run builds the newest release too, not its own. Then it runs
  `just demo <tag>`, which reads the sample pages from the release's tag, not
  from `main`. First it checks that jsDelivr serves that tag's
  `github.setup`, `dist/github.css` and `dist/github.js` at `@1`, byte for
  byte, and the CSS and JS at the release's exact version, which the pages
  link. jsDelivr can serve the release before at `@1` for some minutes after
  a purge, so the check tries once a minute for ten minutes. After that, the
  job fails and nothing is deployed.
- **deploy** first checks that the demo's release is still the newest on
  `main`. If a newer release has come out since the demo job ran, the job
  deploys nothing, passes, and says so in a notice: the newer release's run
  deploys its own demo. Otherwise it deploys `out/demo/` to GitHub Pages. It
  is the only job that can, and only one deploy runs at a time. While one
  runs, GitHub keeps one more deploy waiting, and a third cancels the waiting
  one. So if a release run's deploy job shows as cancelled, or fails, run the
  workflow by hand, as below.

If the demo job still finds the release before at `@1` after its ten
minutes, the purge did not take. Wait a few minutes more, so that a new purge
is not throttled. Then open the release's run, and re-run its purge job: open
the purge job's menu in the run's graph, and choose **Re-run job**. GitHub
re-runs the jobs after it too, so the demo and deploy jobs build and deploy
the demo again. A run by hand does not help here, because it never purges.
The re-run puts the release run back in the release queue, so the rule
**Re-run the newest run only** in [Releases](#releases) applies: re-run the
purge job of the newest release run only, and only when no run is waiting.

To deploy the demo of the newest release without a release, run the workflow
by hand. On GitHub, open **Actions**, then **Release**, and click **Run
workflow** on `main`. The run skips the build, release and purge jobs, so it
never tags, releases or purges. Its demo and deploy jobs build and deploy the
demo of the newest release, as above.

A run by hand has a queue of its own, so it never takes the place of a
push's run that waits to release (see [Releases](#releases)). It can run
while a release is cut. If it builds the release before, its deploy job finds
the newer release and deploys nothing. A run by hand on any other branch skips
every job.

GitHub Pages must take the site from GitHub Actions. In the repository's
**Settings > Pages**, set **Source** to **GitHub Actions**. GitHub then makes
the `github-pages` environment that the deploy job uses. In **Settings >
Environments > github-pages**, check that `main` may deploy.
