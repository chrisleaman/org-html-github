# org-html-github

A theme that makes Emacs Org mode's HTML export look like a README rendered on
GitHub. One line in an Org file switches it on.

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

### Recipes

| Recipe | What it does |
|:--|:--|
| `just setup` | Installs the packages, builds the Emacs image and pulls the browser image. Run it once after you clone, and again after a dependency changes. |
| `just build` | Bundles `dist/github.css` and `dist/github.js` with esbuild. It fails when `dist/github.css` is over 12 KB gzipped or `dist/github.js` is over 6 KB gzipped. |
| `just watch` | Rebuilds `dist/` on every change under `src/`. |
| `just export` | Exports each sample page, `samples/*.org`, to `out/samples/*.html` with `emacs --batch -Q`. |
| `just local-pages` | Builds, exports, and copies each sample page to `out/local/`, with the theme's `github.css` and `github.js` beside it, so that it opens from disk in any browser with the theme you just built. See [Checking Firefox and Safari](#checking-firefox-and-safari). |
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
scripts/            the build, the export, the local pages and the test runner that the recipes call
tests/              Playwright tests, and screenshot baselines in tests/__screenshots__/
.github/            the CI workflow and the Dependabot settings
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
once for the pull request. That is expected.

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

Not built yet: see issue #13.

### Checking Firefox and Safari

Not built yet: see issue #12.

## Licence

MIT. Bundled third-party code keeps its own licence: see [LICENSE](LICENSE).
