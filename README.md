# org-html-github

A theme that makes Emacs Org mode's HTML export look like a README rendered on
GitHub. One line in an Org file switches it on.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/overview.spec.ts/overview-dark.png">
  <img alt="An Org file exported with the theme. Its title, text, code blocks and numbered list look as they do in a README on GitHub, and its table of contents is a sidebar on the left." src="tests/__screenshots__/overview.spec.ts/overview-light.png">
</picture>

The [live demo](https://chrisleaman.github.io/org-html-github/) shows each of
the theme's sample pages, exported with the latest release.

On top of GitHub's look, the theme adds a table of contents in a sidebar that
highlights the section on screen, tables that sort, a search box and column
filters on long tables, GitHub's alerts and labels, a copy button on code
blocks, and task-list checkboxes. Pages follow the reader's light or dark mode.

The theme is CSS, JS and Org export settings. The CSS is
[github-markdown-css](https://github.com/sindresorhus/github-markdown-css), the
CSS that GitHub uses to render markdown, plus this repo's Org layer: styles for
what Org exports that markdown never does. The theme ships no Emacs Lisp.

## Usage

Put this line at the top of an Org file:

```org
#+SETUPFILE: https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1/github.setup
```

Then add these lines to your Emacs config:

```elisp
(with-eval-after-load 'org
  (add-to-list 'org-safe-remote-resources
               "\\`https://cdn\\.jsdelivr\\.net/gh/chrisleaman/org-html-github@"))
(with-eval-after-load 'ox-html
  (setq org-html-htmlize-output-type 'css))
```

- The first line lets Org fetch the setup file without asking you each time.
- The second line makes code blocks carry CSS classes instead of the colours
  of your own Emacs theme. It needs the `htmlize` package from NonGNU ELPA.
  Org has no keyword for this setting, so a setup file cannot set it.

Export as usual, for example with `C-c C-e h h`. The page links the theme's
CSS and JS from jsDelivr, so it needs the network to look right. `@1` follows
the newest `v1.x.y` release, so pages that you exported earlier get fixes
without being exported again.

### Content defaults

The setup file sets these export options:

| Option | Effect |
|:--|:--|
| `num:nil` | No section numbers, as on GitHub. |
| `^:{}` | Sub- and superscripts only with braces, so `snake_case` stays as typed. |
| `H:6` | Headlines down to level 6 export as headings, not list items. |
| `toc:3` | The table of contents lists three levels of headings. |

A file's own `#+OPTIONS` line, placed after its `#+SETUPFILE` line, overrides
these defaults option by option. This file numbers its sections and has no
table of contents, and keeps `^:{}` and `H:6`:

```org
#+SETUPFILE: https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1/github.setup
#+OPTIONS: num:t toc:nil
```

A file's own `#+HTML_HEAD` lines are added to the theme's lines.

## Features

### Alerts

A `note`, `tip`, `important`, `warning` or `caution` block looks like GitHub's
alert of the same name, with its icon, its title and a coloured bar:

```org
#+begin_warning
Back up the survey folder before you prune it.
#+end_warning
```

The theme shows that block as GitHub shows this alert:

> [!WARNING]
> Back up the survey folder before you prune it.

Org reads block names in any case, so `#+BEGIN_WARNING` works too. An alert
can hold anything that a section can, such as lists and code blocks. Other
special blocks stay plain.

### Labels

TODO keywords, priorities and tags look like GitHub's rounded issue labels, in
the headings and in the table of contents. Each label is filled with a tint of
its colour, with a border and text in the same colour. Timestamps, such as
`<2026-03-14 Sat>`, are muted.

```org
#+TODO: TODO NEXT | DONE CANCELLED
#+OPTIONS: pri:t

* NEXT [#A] Replace the handrail :safety:steel:
```

| Org | Label colour |
|:--|:--|
| `TODO`, and a keyword before the `\|` in `#+TODO`, such as `NEXT` | Green, as GitHub marks an open issue |
| `DONE`, and a keyword after the `\|`, such as `CANCELLED` | Purple, as GitHub marks a completed issue |
| A priority, such as `[#A]` | Yellow |
| Each tag, such as `safety` | Blue |

Org exports priorities only when a file sets `pri:t` in its own `#+OPTIONS`
line, as in the example.

### Code blocks

Source blocks look like code blocks on GitHub.

- **Syntax colours.** Code takes GitHub's own syntax colours, which change
  with light and dark mode. They need the htmlize setting from
  [Usage](#usage) in your Emacs config:

  ```elisp
  (with-eval-after-load 'ox-html
    (setq org-html-htmlize-output-type 'css))
  ```

  With it, htmlize marks each word of code with a class named for its Emacs
  face, such as `org-keyword` or `org-string`, and the theme gives each class
  a GitHub colour. Every language that Emacs has a mode for gets colours, Org
  and Emacs Lisp included, and so do inline source blocks such as
  `src_python{len(tides)}`. The theme colours these faces:

  - the font-lock faces that Emacs's own major modes use: comments, strings,
    docstrings, keywords, built-ins, constants, operators, the names of
    functions, variables and types, preprocessor directives, negation,
    warnings and the groups of a regular expression;
  - Org's faces, in an Org block, links included;
  - diff-mode's faces, in a diff block.

  Other faces show in the text colour. For now these include the faces that
  only tree-sitter modes use, such as `org-function-call`, `org-number` and
  `org-property-name`, and the faces that only one other mode uses. Emacs
  splits code into fewer kinds of word than GitHub does, so the colours are
  close to GitHub's but not the same.

  Without the setting, Org writes the colours of your own Emacs theme into the
  page, where they can clash with the theme. The theme's JS removes those
  colours, so the code shows plain.
- **Language label and copy button.** Point at a block to see, at its top
  right, the language named after `#+begin_src` and a button that copies the
  code. The copy leaves out line numbers. The button is in the tab order, and
  both show while it has keyboard focus. A screen reader announces whether
  the copy worked. On a touch screen the label and button always show, above
  the first line of code. A block that names no language has no label.

  The button uses the browser's Clipboard API, which works only on a page
  opened from a file, served over HTTPS, or served from `localhost`. A page
  served over plain HTTP from any other address has the label but no copy
  button.
- **Code references.** A link in the text to a labelled line of a source or
  example block, such as `[[(read)]]` for a line that ends in `(ref:read)`,
  lights that line. While the pointer is over the link, or the link has
  keyboard focus, the link and its line take a pale yellow background, amber
  in dark mode. Follow the link, and the line stays lit, as a line does on
  GitHub after a `#L12` link. That part works without JS too. Org's own
  script for this is left out by the setup file, so the theme's JS does the
  same work instead.

### Table of contents

The theme lays out the table of contents that Org exports. It lists headings
down to level 3, because the setup file sets `toc:3`.

- **Sidebar.** On a screen 1012px or wider, the table of contents moves to a
  260px sidebar left of the text, and the two columns are centred together.
  The sidebar stays on screen while the page scrolls. When its list is taller
  than the screen, it scrolls on its own. The text column is up to 980px
  wide, and narrows to fit on a screen narrower than 1240px.
- **Inline.** On a narrower screen, and in print, the table of contents sits
  open between the title and the text, where Org puts it.

The layout is CSS only, so the links work without JS.

The sidebar takes the page's first table of contents, which is the one that
the setup file turns on. On a page with `toc:nil`, a `#+TOC:` keyword before
the first heading makes the first table of contents, so that one becomes the
sidebar. Every other table of contents that a `#+TOC:` keyword makes, such as
one inside a section, stays in the text as a list.

To list all six heading levels, or to have no table of contents, set `toc` in
the file's own `#+OPTIONS` line, after its `#+SETUPFILE` line. A page with
`toc:nil` and no `#+TOC:` keyword before its first heading keeps one centred
column at every width.

```org
#+OPTIONS: toc:6
```

```org
#+OPTIONS: toc:nil
```

### Section highlight

In the sidebar, the table of contents highlights the section on screen. The
link to that section is semibold, with a grey background and a blue bar to its
left, and the links to the sections that hold it are semibold too. As the page
scrolls, the highlight follows. When the highlighted link would leave the
sidebar, the sidebar scrolls to bring it back to the middle. The page itself
does not move.

- **Which section.** It is the section whose heading is in the upper quarter
  of the screen, or else the section whose heading last scrolled past the top.
  A heading deeper than the table of contents lists, such as a level-4 heading
  with `toc:3`, highlights the nearest section that the table of contents
  lists.
- **The end of the page.** The last few sections of a page never reach the
  top of the screen. Near the bottom of the page, the highlight moves ahead of
  the top of the screen, so that each of them gets its turn. While the
  footnotes are on screen at the bottom of the page, no link is highlighted,
  because the table of contents does not list them.
- **Links.** A click on a link to a place in the page highlights that place's
  section at once. The highlight stays there while the page scrolls to it,
  smoothly or not, and until the page scrolls again. Back and Forward to a
  `#` link, and a page opened at one, highlight that section in the same way.
  A reload puts back the scroll position that the page had, so the highlight
  follows that position instead. The theme itself does not turn on smooth
  scrolling.
- **Pages that change.** When an image loads, the sections below it move, and
  the highlight follows them without a scroll.

The highlight is about 1 KB of the theme's own JS, with no library. It marks
the highlighted link with `aria-current="location"`, so a screen reader can
announce it, in the inline table of contents too. The inline table of
contents shows no highlight. Without JS, the table of contents is plain links.

### Sorting tables

Click a header cell to sort a table by that column. The first click sorts in
ascending order, and the next click reverses the order. From the keyboard,
Tab moves to a header cell and Enter or Space sorts. An arrow beside the
header text shows which column is sorted, and in which direction.

- **Numbers** sort as numbers, so 9 comes before 10. Negative numbers and
  decimals sort correctly too. A number with a unit (`2.1 m`) or a thousands
  separator (`1,200`) sorts as text.
- **Row groups**, the rows between two horizontal rules, each sort on their
  own, so the groups stay as you wrote them.
- **Org timestamps** sort by date and time, active (`<2026-03-11 Wed>`) and
  inactive (`[2026-03-11 Wed]`) ones together.
- **Other dates** sort as text. ISO dates (`2026-03-11`) therefore sort in
  date order, but dates such as `3/11/2026` do not.

Every table with a header row sorts. A table with no horizontal rule under
its first row has no header row, so it does not sort. When a table has more
than one line above its first rule, only the first line sorts, and the lines
under it stay as they are. To stop a table that has a header row from
sorting, mark it `plain`, which also keeps it without a search box or column
filters (see [Searching tables](#searching-tables)):

```org
#+ATTR_HTML: :class plain
| Unit | Metres |
|------+--------|
| feet | 0.3048 |
```

### Searching tables

A table with more than 10 body rows, the rows under its first horizontal
rule, gets a search box above it. Type in the box to show only the rows that
have a cell with what you typed in it. Beside the box, a count such as
`4 of 11 rows` says how many rows show, and a screen reader says the count
when it changes.

- **Any case, any part of a cell.** `heron` finds `Grey Heron` and
  `Heron Creek`, and so does `ERON`. Spaces at either end of the search do
  not count.
- **One cell at a time.** A row shows when one of its cells holds the whole
  search, so `curlew waders` finds no row, even a row with `Curlew` in one
  cell and `Waders` in the next.
- **Row groups** whose rows all fail to match hide too, with the heavier rule
  above them. Clear the box to show every row again.
- **Sorting** still works while a search is active, and the search stays
  applied to the sorted rows.

A table with 10 body rows or fewer has no search box. To give a shorter table
a search box and [column filters](#column-filters), mark it `filterable`:

```org
#+ATTR_HTML: :class filterable
| Hide      | Visits |
|-----------+--------|
| East Hide |     12 |
| Reed Hide |      7 |
```

To keep a long table without a search box or column filters, mark it
`plain`, which stops it sorting too. A table with no header row never has a
search box.

### Column filters

A table with a search box also gets a filter for each column. Click
**Filters**, beside the search box, to open a row of filters under the header
row, and click it again to close the row. The filters stay on while the row is
closed, and the button then says how many are on, such as `Filters (2)`.

A row shows only when the search box and every filter match it. The count
beside the search box says how many rows they leave, and a row group whose
rows all fail to match hides. Sorting keeps the filters applied.

Each column gets one of two filters:

- **A dropdown** of the column's values, when it has 10 different values or
  fewer, and no more values than half its rows. A column with 6 values in 12
  rows gets a dropdown, but a column with 7 values in 12 rows gets a text box.
  Empty cells are not a value. Pick **All** to turn the filter off.
- **A text box** in every other column. It shows the rows whose cell holds
  what you type, in any case, as the search box does.

In a column where most cells that are not empty hold a number, the text box
also takes a comparison or a range, and its placeholder says `e.g. >100`:

| Type | Shows the rows whose number is |
|:--|:--|
| `>100` | more than 100 |
| `>=100` | 100 or more |
| `<50` | less than 50 |
| `<=50` | 50 or less |
| `10..20` | from 10 to 20, both included |

- **The first number** in a cell is the one tested, so `2 x 300 mm` counts as
  2. A cell with no number never matches a comparison.
- **Signs.** A minus sign counts, so `-4` is less than 0, and so does the
  Unicode minus sign `−`. A plus sign counts too, so `+12` counts as 12, and
  you can type `>+5`. A dash after a letter is no sign, so `SR-204` counts as
  204.
- **Decimal points.** `.5` counts as 0.5. A point right after a letter starts
  no number, so `No.5` counts as 5.
- **Thousands separators.** A comma followed by exactly three digits is part
  of the number, so `1,200` counts as 1200, and you can type `>1,000` or
  `>1000`. Any other comma ends the number, so `1,2000` counts as 1.
- **Spaces** around the sign or the dots do not count, so `> 100` and
  `10 .. 20` work too. The ends of a range can come in either order.
- **Anything else** matches as text. `10` finds `100` and `101`, and `=12`
  finds only a cell that holds `=12`.

From the keyboard, Tab moves from the search box to the Filters button, and
Enter or Space opens and closes the row. The filters come after the header
cells in the tab order. A screen reader names each filter for its column,
such as "Filter Stock", and says whether the row is open. A filter whose
header cell is empty is named for its place, such as "Filter column 1".

Opening the row can widen narrow columns, so that each filter has room to
show what you type.

### Checkboxes

A list item that starts with an Org checkbox shows as a GitHub task-list item:

```org
- [X] Charge the GPS unit
- [ ] Print the quadrat sheets
- [-] Waders [1/2]
  - [X] Patch the left knee
  - [ ] Borrow a second pair
```

- `[X]` shows as a ticked box, `[ ]` as an empty box, and `[-]` as a box
  with a dash, for an item whose sub-items are only partly done.
- The boxes are read-only, as on GitHub. Tick a box in the Org file and
  export again.
- A list can mix items with and without a checkbox, and checkbox lists can
  nest. In a numbered list the boxes take the place of the numbers, as on
  GitHub.
- A statistics cookie such as `[1/2]` or `[33%]`, in a heading or an item,
  shows as inline code.
- A checkbox in a description list (`- [X] term :: text`) keeps its `[X]`
  text, because GitHub has nothing like it.

The theme's JS makes the boxes. Without JS, each item shows its checkbox as
Org text, such as `[X]`.

### Light and dark mode

The page follows the light or dark setting of the reader's operating system,
as GitHub does. There is no toggle. Every colour in the theme comes from the
upstream CSS's own colour variables, so the parts that markdown never has,
such as captions, footnotes and line numbers, change with the rest of the
page. The footer and the up and home links sit outside the content, where
those variables do not reach, so they use the browser's own text colour,
faded, which follows the same setting.

## Development

### Tools

- [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/), at the
  version that `packageManager` in `package.json` names.
- [just](https://just.systems/), to run the recipes below.
- [Docker](https://www.docker.com/). The sample pages export in a pinned Emacs
  image, and the tests run Chromium in Playwright's pinned Linux image. You do
  not need Emacs or a local browser.
- Git and bash. The release job's tests run `scripts/release.sh` in scratch
  git repositories. On Windows they use the bash that comes with Git for
  Windows, not `bash` on PATH, which can be WSL's.

### Recipes

| Recipe | What it does |
|:--|:--|
| `just setup` | Installs the packages, builds the Emacs image and pulls the browser image. Run it once after you clone, and again after a dependency changes. |
| `just build` | Bundles `dist/github.css` and `dist/github.js` with esbuild. It fails when `dist/github.css` is over 12 KB gzipped or `dist/github.js` is over 6 KB gzipped. |
| `just watch` | Rebuilds `dist/` on every change under `src/`. |
| `just export` | Exports each sample page, `samples/*.org`, to `out/samples/*.html` with `emacs --batch -Q`. |
| `just local-pages` | Builds, exports, and copies each sample page to `out/local/`, with the theme's `github.css` and `github.js` beside it, so that it opens from disk in any browser with the theme you just built. See [Checking Firefox and Safari](#checking-firefox-and-safari). |
| `just demo` | Builds the [live demo](#live-demo) in `out/demo/` from the sample pages in your checkout, or with a tag, such as `just demo v1.0.0`, from that release's sample pages. The pages load the released theme from jsDelivr, not the theme you built, so the export needs the network. Open `out/demo/index.html`. |
| `just test` | Builds, exports, and runs every test. |
| `just test-update-screenshots` | Builds, exports, and rewrites each screenshot baseline that no longer matches. |

`dist/` and `out/` are not committed. Only release commits hold `dist/`.

### Layout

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

### How the tests see unreleased files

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

### Screenshots

Each sample page is compared with a full-page baseline at 1280px and 390px
wide, in light and dark mode, in Chromium. The baselines are in
`tests/__screenshots__/screenshots.spec.ts/`. A new sample page gets its
screenshot tests with no change to the tests.

A feature's own tests can also compare a state that needs a click or a key
press, such as a sorted table, with a baseline. Those baselines are in
`tests/__screenshots__/<feature>.spec.ts/`.

The screenshot at the top of this README is a baseline too:
`tests/__screenshots__/overview.spec.ts/`, the top of the readme sample page
in a 1280×800 window, in light and dark mode. A change to the look updates it
with the other baselines.

The browser always renders on Linux in the pinned image, so a baseline made on
any machine matches in CI. After a change that should alter the look of a
page, run `just test-update-screenshots`, look at each changed PNG, and commit
the baselines with the change.

### Adding a feature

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

### Continuous integration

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

### Upstream updates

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

### Releases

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

The merge to `main` cuts the release at once. So for a `feat` or a breaking
change, do the Firefox and Safari check below on its branch, after you rebase
the branch on `main` and just before you merge it.

### Live demo

The [live demo](https://chrisleaman.github.io/org-html-github/) on GitHub
Pages shows the sample pages of the latest release, with an index page that
links each one. It is the one place where pages name the setup file by its
jsDelivr URL, as users' pages do. The tests never use that form, because the
sample pages name the setup file by relative path.

`scripts/demo.mjs` builds it in `out/demo/`:

1. It copies each sample page to `out/demo-src/`, with its
   `#+SETUPFILE: ../github.setup` line changed to the URL in
   [Usage](#usage). It reads the URL from `github.setup`.
2. It exports the copies in the pinned Emacs image. Org asks before it
   fetches a remote setup file, and batch mode cannot answer, so the export
   allows that one URL in `org-safe-remote-resources` and fetches nothing
   else.
3. It writes `index.html`, which says what each page shows. That text is in
   `pages` in the script.
4. It checks that each page links the theme on jsDelivr, which shows that Org
   applied the setup file, and that every file that a page loads is in the
   folder.

`just demo` builds the demo from the sample pages in your checkout.
`just demo <tag>`, such as `just demo v1.0.0`, builds the demo of that
release, exactly as the release workflow does. Run `git fetch --tags` first.

The release workflow builds and deploys the demo in two jobs, after the
purge:

- **demo** finds the newest release on `main` with
  `scripts/release.sh last origin/main`. After a push, that is the release
  that the run cut, because push runs go one at a time. A re-run of an older
  run builds the newest release too, not its own. Then it runs
  `just demo <tag>`, which reads the sample pages from the release's tag, not
  from `main`. First it checks that jsDelivr serves that tag's
  `github.setup`, `dist/github.css` and `dist/github.js` at `@1`, byte for
  byte. jsDelivr can serve the release before for some minutes after a purge,
  so the check tries once a minute for ten minutes. After that, the job fails
  and nothing is deployed.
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

### Checking Firefox and Safari

CI runs Chromium only. Before each minor or major release, v1.0.0 first,
someone checks the sample pages by hand in Firefox and in Safari on macOS.
The section highlight and the table filters depend on scroll events, smooth
scrolling and form handling, which differ from one browser engine to
another. Work through the whole list in Firefox, then again in Safari.

#### Get the pages

1. Just before you merge the branch that cuts the release, rebase it on
   `main` and check it out, because the merge cuts the release. Run
   `just setup` in a new checkout, and again whenever a dependency has
   changed since you last ran it. Without it, `just local-pages` stops with
   `Cannot find package 'esbuild'`.
2. Run `just local-pages`. It builds the theme from the branch, exports every
   sample page, and copies the pages to `out/local/` with the theme's
   `github.css` and `github.js` beside them. Do not check the pages in
   `out/samples/`: they link the theme on jsDelivr, which serves only
   released files.
3. Open a page from `out/local/`, such as `out/local/scrollspy.html`. In
   Firefox, drag the file onto the window, or press Ctrl+O (Cmd+O on macOS).
   In Safari on macOS, use **File > Open File**. The folder holds everything
   that the pages load, so a Mac without the tools above can open a copy of
   `out/local/` made on another machine.
4. In Safari, turn on **Settings > Advanced > Show features for web
   developers**, for the **Develop** menu. On macOS, Tab reaches buttons and
   header cells only when **System Settings > Keyboard > Keyboard
   navigation** is on, and in Safari only when **Settings > Advanced > Press
   Tab to highlight each item on a webpage** is on too.

Some steps use the browser's tools:

- **Console.** Press Ctrl+Shift+K in Firefox (Cmd+Option+K on macOS), or
  Cmd+Option+C in Safari. Type `innerWidth` or `innerHeight` there to read
  the size of the window. Firefox may ask you to type `allow pasting` before
  it takes pasted code.
- **Window size.** Firefox's responsive design mode, Ctrl+Shift+M
  (Cmd+Option+M on macOS), takes a width and a height that you type. In
  Safari, drag the edges of the window, and read its size in the console.
  For a phone width, use **Develop > Enter Responsive Design Mode**, which
  offers iPhone sizes.
- **Light and dark mode.** Switch the appearance of the operating system,
  which the page follows. In Firefox, leave **Settings > General > Website
  appearance** on **Automatic**.

The steps assume a window about 1280px wide and 800px tall, the size that
the tests use, unless a step gives another size. The height matters: in a
taller window, more of the last headings reach the top of the screen, and
the sidebar scrolls later.

To tick the list off, copy its Markdown into a comment on the branch's issue.
For v1.0.0 the check had an issue of its own,
[#12](https://github.com/chrisleaman/org-html-github/issues/12). Copy the
list from `README.md` itself, in your checkout or from GitHub's **Raw** view,
because text copied from the rendered page loses the boxes. Each item is one
line, so it shows whole in the comment. To see how a page should look, open
its screenshot baselines in `tests/__screenshots__/screenshots.spec.ts/`,
which Chromium rendered at 1280px and 390px wide, in light and dark mode.

#### The list

`scrollspy.html`, in a window about 1280×800:

- [ ] **Scrolling.** Scroll slowly from the top to the bottom. The sidebar stays on screen. The link to the section on screen is highlighted: semibold, with a grey background and a blue bar to its left. The links to the sections that hold it are semibold. The highlight moves on as each heading nears the top. While the Boiler inspections heading, at level 5, is at the top, **Locomotives** is highlighted, and **Rolling stock** and **The line** are semibold. The five short sections under **Roles** each take the highlight in turn. Scroll back up, and the highlight follows.
- [ ] **The page bottom.** Scroll to the very bottom. On the way, **Timetable**, **Fares**, **Before you go**, **Lost property** and **Contact** each take the highlight in turn, although at this height their headings never reach the top of the screen.
- [ ] **Footnotes.** At the bottom, with the footnotes on screen, no sidebar link is highlighted. Scroll up to Fares and click the footnote mark `1` at the end of its text: the page goes to the footnotes, and no link is highlighted. Click the `1` at the start of that footnote: **Fares** is highlighted again.
- [ ] **A clicked link, with smooth scrolling.** Scroll to the top. The theme does not turn on smooth scrolling, so in the console, run `document.documentElement.style.scrollBehavior = 'smooth'`. Click **Safety** in the sidebar. The page glides down to Safety. **Safety** is highlighted at the click and stays highlighted all the way down, with no flicker through the sections that pass. Then scroll a little with the wheel or trackpad: the highlight follows the page again.
- [ ] **A link to a section that cannot reach the top.** With smooth scrolling still on, click **Contact** in the sidebar. The page glides to its bottom, and **Contact** stays highlighted once the page stops, although its heading is below the top of the screen.
- [ ] **Back and Forward.** Press Back, then Forward. The page goes back to Safety, then to Contact, and after each the highlighted link is the section on screen. Firefox and Safari may put back the old scroll position on Back instead of going to the `#hash`, so watch for a highlight left on the section you came from.
- [ ] **A clicked link, without smooth scrolling.** Reload the page, which turns smooth scrolling off again, and click **Volunteering** in the sidebar. The page jumps to Volunteering, and **Volunteering** is highlighted.
- [ ] **A `#hash` on load.** Copy the page's address, open a new tab, and paste it there with `#boiler-inspections` on the end, in place of any `#hash` that it has. Press Enter. The page opens at Boiler inspections, and **Locomotives** is highlighted. Do the same with `#lost-property`, which highlights **Lost property**, and with `#fn.office`, which opens at the footnotes with no link highlighted. Use a new tab each time, because a change to the `#hash` alone does not load the page again.
- [ ] **A reload at a `#hash`.** In the tab opened at `#lost-property`, scroll up to Rolling stock, and reload. Wherever the browser puts the page back, the highlighted link is the section on screen.

`toc.html`, for the sidebar at different widths, in a window about 800px tall:

- [ ] **The sidebar follows the highlight.** In a window about 1280×800, scroll the page down slowly. Once the highlighted link would leave the bottom of the sidebar, the sidebar scrolls itself to bring it back to the middle, and the page does not jump. At this height, that happens near Birds, under Growing. At the bottom of the page, **Leaving your plot** is highlighted and in view. Scroll back up to About the site, and the sidebar is back at its top.
- [ ] **The sidebar scrolled by hand.** With the pointer over the sidebar, scroll it partway down. The sidebar scrolls and the page does not, and the sidebar stays where you leave it while the page scrolls within one section.
- [ ] **Between 1012px and 1240px.** Make the window about 1100×800. The sidebar sits left of a narrower text column, and the page has no horizontal scroll bar. Scroll the page down: the highlighted link stays in view in the sidebar.
- [ ] **Across 1012px.** Make the window narrower than 1012px, so that the table of contents sits inline above the text, and scroll to the bottom of the page. Widen the window to about 1280px. The sidebar shows again, with **Leaving your plot** highlighted and in view.

`toc.html` and `readme.html`, 390px wide, or the nearest iPhone size in Safari:

- [ ] **The inline table of contents.** The table of contents sits open between the title and the text, with three levels of headings and no sidebar. The page has no horizontal scroll.
- [ ] **The page stays put.** Click a link in the table of contents: the page goes to that section. Then scroll slowly through a few sections: the page moves only as you scroll it, and never jumps by itself.

`sort.html`:

- [ ] **A click sorts.** In the Stations table, click **Range (m)**. Each row group sorts on its own, smallest first: North Spit, Heron Creek and Gull Point above the rule, and Mudflat End, Saltings Quay and Cormorant Rock below it. An arrow beside the header text shows the direction. Click again, and each group reverses.
- [ ] **Numbers and dates.** Click **Records**: the first group reads Gull Point (9), Heron Creek (100), North Spit (1200). Click **Lowest tide (m)**: Heron Creek (-0.45), North Spit (-0.3), Gull Point (0.2). Click **Last visit**: North Spit, Heron Creek, Gull Point, then Saltings Quay, Cormorant Rock, Mudflat End, in date order, active and inactive timestamps together.
- [ ] **Keyboard.** Press Tab until a header cell of the Stations table has focus. Enter sorts by that column, and Space then reverses the order. Space does not scroll the page.
- [ ] **Tables that sort in part, or not at all.** In the table with two header rows, click **Depth**: the rows read Inner dock, Pier head, Outer buoy, and the `m` and `min` row stays under the headers. A click on a header cell of the table marked plain, or on the first row of the table with no header row, sorts nothing.

`search.html`:

- [ ] **Search.** Type `heron` in the search box of the Birds counted table. Redshank, Teal, Little Egret and Grey Heron show, and the count says `4 of 11 rows`. `ERON` shows the same rows.
- [ ] **Row groups.** Type `gull` instead. Grey Plover and Black-headed Gull show, `2 of 11 rows`, and the wildfowl group hides, with the rule above it. `curlew waders` shows no row, `0 of 11 rows`.
- [ ] **Search and sort.** Type `north`, then click **Count** twice. Dunlin comes above Curlew, Black-headed Gull above Little Egret, the wildfowl group stays hidden, and the count stays at `4 of 11 rows`.
- [ ] **Clearing.** Delete the search, and every row shows, `11 of 11 rows`. Type again, and if the box shows a clear button (×), click it: every row shows again.

`filters.html`:

- [ ] **Open and filter.** In the Survey kit table, click **Filters**. A row of filters opens under the header row, with dropdowns for Kind and Condition, and text boxes for the other columns. Stock's says `e.g. >100`. Pick **Rope** in Kind: Mooring rope and Throw line show, and the count says `2 of 12 rows`. Type `>50` in Stock: Throw line alone shows, `1 of 12 rows`.
- [ ] **Closed with filters on.** Click **Filters** again. The row closes, the button says `Filters (2)`, and Throw line still shows alone.
- [ ] **Number filters.** In the Birds ringed table, open the filters and type `<0` in Weight change (g): `9 of 22 rows` show, each with a minus sign. Change it to `10..20`: SR-201, SR-213 and SR-219 show, `3 of 22 rows`.
- [ ] **Keyboard.** Click in the Survey kit's search box and press Tab. The Filters button takes focus, and Enter opens and closes the row. With the row open, Tab goes on through the header cells to the filters.
- [ ] **Reload in Firefox.** In the Survey kit table, pick **Rope** in Kind and type `rope` in the search box. Reload the page with F5 (Cmd+R on macOS), not a hard reload. The search box is empty, the button says **Filters** with no count, and the count says `12 of 12 rows`. Open the filters: the text boxes are empty and the dropdowns say **All**. No control shows a value that the rows do not apply. Every control has `autocomplete="off"` for this, and the check is by hand because Chromium in CI cannot reproduce Firefox's form restore. Do the same in Safari.

`code.html`:

- [ ] **Copy.** Point at the Python block. The label `python` and a copy button show at its top right. Click the button: it shows a tick for about two seconds. Paste into a text editor: the code from `from dataclasses import dataclass` to `return self.height > datum`, without line numbers. If no block has a copy button, the browser may not count a page opened from a file as a secure context, outside which the theme leaves the button out. Before you file a bug, run `python3 -m http.server` in `out/local/` (`py -m http.server` on Windows), open `http://localhost:8000/code.html`, and check again.
- [ ] **Keyboard and no language.** Press Tab until a copy button has focus. The label and the button show while it has focus, and Enter copies. The block with no language has a copy button and no label.

`coderefs.html`, with the browser's console open:

- [ ] **Point.** Point at **the loop**. It and line 3 of the Python block take a pale yellow background, and both clear when the pointer leaves. Do the same with **1** under Labels removed, which lights line 1 of the shell block, and with **first line**, which lights the first line of the example block. The console shows no errors.
- [ ] **Keyboard.** Click the page's title, then press Tab. **read** has focus, and it and line 2 of the Python block are lit. Press Tab again: **the loop** and line 3 are lit, and **read** and line 2 are not.
- [ ] **Follow.** Click **next tide**. The page goes to line 4 of the Python block, which stays lit after the pointer leaves the link. Click **2** under Labels removed: line 2 of the shell block is lit, and line 4 of the Python block is not.

`checkboxes.html`:

- [ ] **Boxes.** Each `[X]` item shows a ticked box, each `[ ]` item an empty box, and Waders a box with a dash. In the numbered list under On the marsh, the boxes take the place of the numbers. A click on a box does not change it.
- [ ] **Org text.** The cookies `[2/3]`, `[1/4]`, `[1/2]` and `[33%]` show as inline code, and the item under Notes keeps its `[X]` text.

Light and dark mode, with the operating system in dark mode:

- [ ] **Dark pages.** Open `readme.html`, `code.html`, `alerts.html`, `labels.html`, `checkboxes.html` and `baseline.html`, and `filters.html` with a filter row open. Each page is dark, and its text is easy to read. Code shows GitHub's dark syntax colours, alerts keep their coloured bars and icons, and labels keep their tints. The checkboxes, search box, Filters button and filters are dark too. On `baseline.html`, the footer and the UP and HOME links are faded but readable. On `coderefs.html`, a link that the pointer is over, and its line, take a dark amber background.
- [ ] **The highlight in dark mode.** On `scrollspy.html`, scroll a little. The highlighted link has its grey background and blue bar.
- [ ] **Switching.** With a page open, switch the operating system to light mode. The page turns light without a reload.

#### When something is wrong

- File each bug as its own issue. Give the page, the step, the browser and
  its version, the operating system, what you saw and what you expected. A
  screenshot helps.
- If the bug must be fixed before the release, fix it before the branch
  reaches `main`, because the merge to `main` cuts the release (see
  [Releases](#releases)).
- When both browsers pass, say so on the branch's issue, with each browser's
  version and the commit that you checked (`git rev-parse --short HEAD`).

## Licence

MIT. Bundled third-party code keeps its own licence: see [LICENSE](LICENSE).
