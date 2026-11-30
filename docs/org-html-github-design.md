# org-html-github: design

This repo ships a **theme** that makes Emacs Org mode's HTML export look like
a markdown file rendered on GitHub. An Org file switches the theme on with one
line:

```org
#+SETUPFILE: https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1/github.setup
```

The setup file sets the export options and links one CSS file and one JS
file. jsDelivr serves both from this repo's latest `v1.x.y` release. The CSS
is sindresorhus/github-markdown-css (the **upstream CSS**) plus this repo's
**Org layer**: styles for what ox-html emits that markdown never does. The
upstream CSS is a pinned pnpm dependency, and Dependabot proposes each new
upstream release behind a screenshot gate. The JS adds four things:

- a sidebar table of contents that highlights the section on screen;
- sortable tables, plus a search box and column filters on long tables;
- a copy button and a language label on code blocks;
- GitHub-style task-list checkboxes.

The theme ships no Emacs Lisp. A user needs one setting in their own Emacs
config so that code blocks get GitHub's syntax colours.

This document records the decisions from a design interview held on
2026-11-29. Anyone with this file alone should be able to build the repo.
There is no visual for it.

## Terms

| Term | Definition | Avoid |
|:--|:--|:--|
| **theme** | Everything this repo ships to make an Org HTML export look like GitHub: CSS, JS and the Org export settings. | skin, template, GitHub theme |
| **upstream CSS** | sindresorhus/github-markdown-css, the CSS that GitHub uses to render markdown, which the theme tracks. | GitHub theme, base theme |
| **setup file** | An Org file pulled into an export with a `#+SETUPFILE:` line, holding export keywords such as `#+HTML_HEAD`. This repo's is `github.setup`. | config file, header file |
| **baseline styling** | Styles for every class that ox-html emits: the Org manual's CSS-support list and what gongzhitaao's orgcss covers. | base theme, defaults |
| **extras** | Features beyond baseline styling that need extra CSS, JS or settings: alerts, labels, code-block chrome. | plugins, add-ons |
| **Org layer** | The theme's own CSS and JS on top of the upstream CSS. It styles what ox-html emits that markdown never does: TODO labels, alerts from special blocks, the ToC, captions. | overrides, custom CSS, patches |
| **release** | A git tag `vX.Y.Z` on this repo. jsDelivr serves the theme's files from it, so pages and the setup file link to a release, never to a branch. | deploy, publish, build |
| **sample pages** | Org files in the repo that use every styled feature, with invented content. The pinned Emacs image exports them, and the tests open the HTML. | fixtures, demo, kitchen sink |
| **sidebar ToC** | The table of contents fixed in the left column on a wide screen, with the section on screen highlighted. | nav, menu, outline |
| **inline ToC** | The table of contents between the title and the content on a narrow screen, where ox-html already puts it. | mobile menu |
| **search box** | The text field above a long table that hides every row whose cells do not match what is typed. | filter bar, search bar |
| **column filter** | A per-column control on a table that has a search box: a dropdown of the column's values when it has few distinct values, a text box otherwise. A row shows only when the search box and every active filter match it. | facet, column search |
| **row group** | The rows between two horizontal rules in an Org table, which ox-html exports as one `<tbody>` element. | section, block |

## Why

In the user's words: *"I would like to setup a repo that is used to output
org mode files in emacs as html with the github theme and styling. I am open
to whatever tooling and work flow is best."*

The detailed requirements were these:

- **Upstream as the source.** Take the GitHub look from
  sindresorhus/github-markdown-css, and track that repo so that its changes
  reach the theme.
- **Prior art.** fniessen/org-html-themes is a starting point, but it was to
  be reviewed, not copied.
- **Org features.** Support and style the Org features that the Org manual's
  CSS-support section, gongzhitaao's orgcss and org-html-themes cover.
- **Table of contents.** On mobile, place it between the title and the
  content. On desktop, place it on the left, and show where the reader is as
  they scroll. Research whether to use a package or write it, and prefer
  packages that are lightweight and continuously maintained.
- **Tables.** Sort columns and search or filter rows, with the same
  preference for packages.
- **README.** Give an overview, how to use the theme, the additional
  features, and how to develop it.

The repo is **public**. Nothing in it (docs, sample pages, tests) may refer
to anyone's private files, notes or servers. Sample pages use invented
content.

## Locked decisions

Ratings use four axes. **UX** is how the result feels to the person using
it. **Correct** is technical correctness: it works as intended, fits the
system and is not a burden to maintain. **Risk** is what can go wrong and how
badly, including lock-in. **Cost** is the recurring cost each time it runs
(page weight, latency, money), never the effort to build it. The chosen
option is in bold.

### 1. Pages link the theme's CSS and JS from jsDelivr

An exported page carries `<link>` and `<script>` tags that point at
versioned files on jsDelivr, as org-html-themes does with GitHub Pages. The
files are not inlined into the page.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. Linked from jsDelivr** | **mixed** | **good** | **mixed** | **good** |
| B. Inlined into each page, self-contained | good | good | good | mixed |
| C. Both from one build, inlined by default | good | mixed | good | good |
| D. Local files copied next to each page | poor | mixed | mixed | good |

The recommendation was B. The user chose A, the only option in which pages
that are already exported pick up theme and upstream fixes without being
exported again. That fits the goal of tracking the upstream CSS. What A gives
up:

- A page needs the network to look right.
- jsDelivr is a third party that every reader's browser contacts.
- A bad release can reach every page at once (see decision 4).

The rejected options lost for these reasons:

- **B** froze each page at export time and put 40 to 80 KB into every file.
- **C** doubled what must be tested.
- **D** forces an assets folder to travel with every HTML file.

### 2. A setup file only: the theme ships no Emacs Lisp

Each Org file opts in with a `#+SETUPFILE:` line that names `github.setup` by
URL. The repo contains no Elisp package and no export backend.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. Setup file only** | **mixed** | **mixed** | **good** | **good** |
| B. Small Emacs package with a derived export backend | good | good | mixed | good |
| C. Global settings in the user's Emacs config | good | mixed | mixed | good |

The recommendation was B. The user chose A, which keeps the repo free of
Elisp to maintain against Org changes and works in any Emacs that can export
HTML. What A gives up:

- **A line in every file.** Each Org file needs its own `#+SETUPFILE:` line.
- **Settings with no in-buffer keyword.** A setup file can reach those only
  through `#+BIND`, which the theme does not use, because a remote setup file
  could then set any variable. The design works around the two such settings
  it needs:
  - Checkboxes are swapped in by JS (Routine choices, Q7).
  - The syntax-colour setting goes in the user's own config (decision 7).
- **A prompt on remote fetch.** Org asks before it fetches a remote setup
  file unless the URL matches `org-safe-remote-resources`, so the README tells
  users to add the theme's prefix:

  ```elisp
  (add-to-list 'org-safe-remote-resources
               "\\`https://cdn\\.jsdelivr\\.net/gh/chrisleaman/org-html-github@")
  ```

B lost on the decision to avoid Elisp. C lost because it themes every HTML
export with no way to opt out, and it cannot be shared.

**What `github.setup` contains.** First, what the theme needs to work:

```org
#+HTML_DOCTYPE: html5
#+OPTIONS: html5-fancy:t html-style:nil html-scripts:nil
#+HTML_CONTENT_CLASS: markdown-body
#+HTML_HEAD: <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1/dist/github.css">
#+HTML_HEAD: <script defer src="https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1/dist/github.js"></script>
```

Second, the content defaults (Routine choices, Q9, and decision 5):

```org
#+OPTIONS: num:nil ^:{} H:6 toc:3
```

Notes on these lines:

- **`markdown-body`.** `#+HTML_CONTENT_CLASS` puts GitHub's `markdown-body`
  class on Org's `<div id="content">`, so the upstream CSS applies as it
  ships.
- **The HTML5 doctype.** It stops the `border` and `rules` attributes that
  ox-html writes on tables from fighting the CSS.
- **A file's own options win.** A file's own `#+OPTIONS` line placed after
  the `#+SETUPFILE` line overrides these defaults, option by option.
- **Extra head lines.** A file's own `#+HTML_HEAD` lines are added to the
  theme's lines.

### 3. Upstream updates arrive pinned and gated

The upstream CSS is a pnpm dependency (`github-markdown-css`), pinned in the
lockfile and bundled into the theme's CSS. Dependabot opens a pull request
for each upstream release. CI builds the theme and compares screenshots of
the sample pages. The user merges the pull request, and the merge cuts a
release (decision 10).

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. Pinned and gated, merged by hand** | **mixed** | **good** | **good** | **good** |
| B. Live link to upstream on jsDelivr's npm mirror | good | mixed | poor | mixed |
| C. Gated, with auto-merge when the checks pass | good | good | mixed | good |
| D. A vendored copy, refreshed by hand | poor | good | mixed | good |

A tracks every upstream release and puts a check between that release and
every page. Its weakest axis is UX: each upstream release needs a merge,
though upstream releases are rare (see Verified facts). The Org layer uses
the upstream CSS variables for its colours, so it follows light and dark mode
for free. That is also where an upstream change can break it without an
error, which is why the gate exists.

The rejected options lost for these reasons:

- **B** ships upstream changes to every page untested. Its risk is poor in
  the could-break sense: one renamed variable breaks the Org layer
  everywhere at once.
- **C** can be switched on later, once the screenshot comparison has proved
  itself.
- **D** depends on someone remembering to refresh it.

Dependabot configuration:

- **Ecosystems.** Dependabot covers the `npm` and `github-actions`
  ecosystems.
- **Commit messages.** Runtime dependencies (`github-markdown-css`,
  `sortable-tablesort`) commit as `fix(deps): …`, so they cut a patch
  release. Dev dependencies commit as `chore(deps-dev): …`, using
  `commit-message.prefix-development`, so they do not.

### 4. Pages link the `@1` major range

The setup file is named at
`https://cdn.jsdelivr.net/gh/chrisleaman/org-html-github@1/github.setup`, and
it links its assets at `@1` too. jsDelivr resolves `@1` to the newest
`v1.x.y` tag.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. Major range `@1`** | **good** | **good** | **mixed** | **good** |
| B. Exact release, such as `@1.4.2` | mixed | good | good | good |
| C. Branch `@main` | good | poor | poor | good |
| D. A GitHub Pages site with no versions | good | mixed | poor | good |

A is the reason to link at all. Pages get fixes without being exported
again, and a breaking change ships as v2, which `@1` pages never load. Its
weakest axis is risk: a bad v1 release reaches every page at once. The gate
in decision 3 makes that less likely, and the fix is the next release.
jsDelivr caches range lookups, so the release job purges the `@1` URLs after
each release.

The rejected options lost for these reasons:

- **B** freezes pages, which defeats the point of linking.
- **C and D** ship every commit to every page.

### 5. The sidebar ToC is a fixed tree three levels deep

On a wide screen the ToC shows every item down to level 3 (`toc:3` in the
setup file), always expanded. The section on screen and its parents are
highlighted, and the sidebar scrolls itself to keep the active item in view.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. Fixed tree to level 3** | **good** | **good** | **good** | **good** |
| B. Collapsing tree, all levels (as Read the Docs) | mixed | good | mixed | good |
| C. Fixed tree, all six levels | mixed | good | good | good |
| D. Top level only | mixed | good | good | good |

A keeps the sidebar still. Items never open or close under the pointer, so a
reader can jump anywhere from anywhere, close to the outline GitHub shows for
a README. What it gives up: headings at levels 4 to 6 are not listed. A file
that needs them sets `toc:6` in its own `#+OPTIONS`.

The rejected options lost for these reasons:

- **B** changes shape as the reader scrolls, and the expand and collapse is
  the part most likely to break.
- **C** is taller than the screen on long pages. This matters because
  decision 2's `H:6` would otherwise make the ToC six levels deep.
- **D** hides too much.

### 6. Long tables get value pickers as well as the search box

A table that gets a search box (see Routine choices, Q13) also gets a column
filter for each column, behind a Filters button (Routine choices, Q22). The
rules for each filter:

- **Dropdown.** A column whose distinct non-empty values number 10 or fewer,
  and cover no more than half its rows, gets a dropdown of those values.
- **Text box.** Every other column gets a text box.
- **Matching.** Text boxes match a case-insensitive substring. Number
  columns also take comparisons (Routine choices, Q26).
- **Combining.** A row shows only when the search box and every active
  filter match it.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| A. One search box only | good | good | good | good |
| B. Search box plus a text filter per column | mixed | good | mixed | mixed |
| **C. Search box plus value pickers and text filters** | **good** | **mixed** | **mixed** | **mixed** |
| D. One box that understands `column:term` | mixed | mixed | mixed | good |

The recommendation was A. The user wanted filtering beyond the search box
and chose C, which gives status-like and category-like columns a dropdown and
every other column a text box. What C gives up:

- **Correct.** The dropdown rule is a heuristic, and it can pick the wrong
  control for an unusual column.
- **Risk.** It is the most JS of the options to test.
- **Cost.** It adds about 30 to 50 lines over A (see Verified facts).

The rejected options lost for these reasons:

- **A** gave no per-column filtering.
- **B** gave no dropdowns.
- **D** hid its power behind a syntax nobody would find.

### 7. Syntax colours come from htmlize classes

htmlize writes CSS classes (`org-keyword`, `org-string`, `org-comment` and so
on) instead of inline colours. The Org layer maps them to the upstream CSS's
syntax colour variables, the `--color-prettylights-syntax-*` family. Confirm
the exact names against the pinned upstream version. That way code colours
follow light and dark mode.

`org-html-htmlize-output-type` has no in-buffer keyword, so the README tells
users to set it in their Emacs config:

```elisp
(with-eval-after-load 'ox-html
  (setq org-html-htmlize-output-type 'css))
```

A user without this setting gets inline colours from their own Emacs theme,
which can clash with the page. So when a code block holds spans with inline
`style` colours, the theme's JS removes those colours, and the block shows as
plain code.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. htmlize classes mapped to GitHub's syntax variables** | **good** | **good** | **mixed** | **good** |
| B. highlight.js in the browser | mixed | mixed | good | mixed |
| C. Shiki in the browser | good | good | mixed | poor |
| D. No colours | poor | good | good | good |

A costs no JS, colours every language Emacs has a mode for (Org and Emacs
Lisp included), and uses GitHub's own colour tokens. Its weakest axis is
risk: it depends on a setting in the exporting Emacs. It also tokenises more
coarsely than GitHub's grammars, so the result is close to GitHub but not
identical.

The rejected options lost for these reasons:

- **B** has no Org grammar, treats Emacs Lisp as generic Lisp and adds 12 KB
  or more.
- **C** is about 600 KB once Org and Emacs Lisp grammars load.
- **D** gives up colour entirely.

### 8. The scrollspy is hand-written

About 70 to 100 lines of the theme's own JS, around 1 KB, drive ox-html's
own ToC (`#table-of-contents`). No library is used.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. Hand-written** | **good** | **good** | **mixed** | **good** |
| B. @fsegurai/scrollspy | good | good | mixed | good |
| C. Gumshoe | good | mixed | poor | good |
| D. tocbot, building its own ToC | mixed | mixed | good | mixed |

No library both drives an existing nested ToC and looks safe to depend on
for years. A fits ox-html's markup exactly, and without JS the ToC still
works as plain links. Its weakest axis is risk: this repo owns every edge
case. The edge cases it must handle:

- **Headings deeper than the ToC.** A heading deeper than `toc:3` highlights
  its nearest listed ancestor.
- **The last sections.** Sections, and `#footnotes`, that can never scroll to
  the top of the screen still become active when the page reaches its
  bottom.
- **Clicked links.** The highlight holds still during a smooth scroll to a
  clicked link, until `scrollend` fires.
- **Very short sections.** Several can be on screen at once.
- **Layout shifts.** Images loading and table filters changing heights move
  the sections.
- **Links on page load.** A `#hash` in the URL sets the highlight when the
  page loads.

The rejected options lost for these reasons:

- **B** is the fallback if the hand-written version proves fiddly, but it has
  one maintainer and 6 stars.
- **C** is unmaintained since 2019.
- **D** throws away Org's own ToC, and with it the no-JS ToC and `toc:3`.

### 9. Tables sort with `sortable`

tofsjonas's `sortable` sorts the tables: npm `sortable-tablesort`, 0.9 KB,
plus its 0.5 KB accessibility add-on, under the Unlicense. Search and column
filters are the theme's own code.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| **A. sortable plus the theme's own filters** | **good** | **good** | **good** | **good** |
| B. tablesort plus the theme's own filters | good | good | mixed | good |
| C. DataTables 3 | mixed | poor | mixed | poor |
| D. Hand-written sorting too | good | mixed | mixed | good |

How it fits the export:

- **It turns itself on.** The theme's JS adds the `sortable` class to every
  table that has a header row and is not marked `plain`. sortable then
  handles clicks on the header cells itself.
- **It keeps row groups.** It sorts within each row group (`<tbody>`), so
  the horizontal-rule groups of an Org table stay intact.
- **Numbers and accessibility.** It sorts numbers as numbers and sets
  `aria-sort`.

Its weak point is dates. They sort as text, so ISO dates and Org timestamps
sort correctly, but `3/11/2026` does not.

The rejected options lost for these reasons:

- **B** has 47 open issues and needs setup per table.
- **C** needs a single `<tbody>`, which breaks Org's row groups, and weighs
  about 46 KB.
- **D** would re-solve what sortable already does in 1 KB.

### 10. The ToC moves to a sidebar column from 1012px

At 1012px and wider, GitHub's own large breakpoint, the page becomes two
columns, centred together:

- a 260px ToC column, sticky, with its own scroll when it is taller than the
  screen;
- a content column of up to 980px.

Between 1012px and 1240px the content column narrows to fit. Below 1012px,
the inline ToC sits open between the title and the content, as ox-html
places it. Content padding follows the upstream CSS: 45px, and 15px below
768px.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| A. Sidebar only in a true margin, from about 1520px | mixed | good | good | good |
| **B. Two columns from 1012px** | **good** | **good** | **good** | **good** |
| C. Two columns from 1280px | mixed | good | good | good |

B gives most laptops the sidebar and keeps the text at a readable width,
still about 700px at 1012px. What it gives up: the text is no longer centred
on the screen. The pair of columns is centred, so the text sits about 130px
right of centre.

The rejected options lost for these reasons:

- **A** would hide the sidebar on most laptop screens.
- **C** loses it on 1024px to 1280px screens.

### 11. Built files are committed only in release commits

`main` never holds built files: `dist/` is in `.gitignore`. On each push to
`main`, the release job does this:

- **Decides.** It works out whether a release is due (decision 12).
- **Builds.** It builds `dist/`.
- **Commits off `main`.** It makes a release-only commit on top of `main`'s
  head, adding `dist/` with `git add -f`.
- **Tags.** It tags that commit `vX.Y.Z` and pushes the tag only.

jsDelivr's `/gh/` path serves the git tree at that tag, `dist/` included.

| Option | UX | Correct | Risk | Cost |
|:--|:--|:--|:--|:--|
| A. Commit `dist/` on `main`, with CI checking it is fresh | mixed | mixed | good | good |
| **B. Build at release time, in a release-only commit** | **good** | **mixed** | **good** | **good** |
| C. Publish to npm and link jsDelivr's `/npm/` path | mixed | good | mixed | good |

B lets a Dependabot pull request pass CI as it stands, keeps minified files
out of `main`, and keeps decision 4's `/gh/…@1` address. Its weakest axis is
correctness. The tag sits beside `main`, not on it, so `git describe` on
`main` cannot find the last release. The release job must find it as the
newest `v*` tag whose parent commit is an ancestor of `main`. Off-the-shelf
tagging actions assume tags on `main`, so this is a few lines of the repo's
own shell.

The rejected options lost for these reasons:

- **A** fails every Dependabot pull request, because Dependabot never
  rebuilds `dist/`.
- **C** needs an npm account, a publishing token and a free package name.

## Routine choices

- **Q3, extras.** Three extras, on top of baseline styling:
  - **Alerts.** `#+begin_note`, `tip`, `important`, `warning` and `caution`
    blocks look like GitHub's alert boxes, with an icon, a title and a
    coloured bar. With `html5-fancy`, ox-html exports these as `<div
    class="note">` and so on, and the Org layer styles them in CSS only,
    using the upstream `.markdown-alert` colours.
  - **Labels.** TODO keywords (`.todo`, `.done`) look like GitHub's state
    badges, and priorities (`.priority`) and tags (`.tag span`) like its
    issue labels. Timestamps (`.timestamp`) are muted. The theme's JS grades
    each priority by its level, and CSS alone stays a readable fallback.
    [The label styles design](label-styles-design.md) records these choices.
    It replaced this choice's first answer, rounded labels in CSS only, on
    2026-11-30.
  - **Code-block chrome.** Each source block gets a language label (from
    its `src-<lang>` class) and a copy button, top right, shown on hover and
    on focus, using the Clipboard API. Small JS.
  - **Not chosen.** Collapsible sections were left out: GitHub does not fold
    headings, and folding fights the scrollspy.
- **Q6, light and dark.** The page follows the reader's operating-system
  setting, through the upstream auto file (`github-markdown.css`) as it
  ships. Every Org-layer colour uses upstream CSS variables. There is no
  toggle. The one exception is the white text of a state badge,
  `--org-fgColor-onEmphasis: #ffffff`: upstream has no white, and GitHub's
  own `--fgColor-onEmphasis` is white in both modes ([label
  styles](label-styles-design.md)). `tests/colours.spec.ts` allows that
  declaration by name.
- **Q7, checkboxes.** The theme's JS turns each Org checkbox into a GitHub
  task-list item. ox-html exports `- [X] item` as `<li class="on"><code>[X]</code>
  item</li>`, with class `off` for an unchecked item and `trans` for a partly
  checked one. The JS changes it like this:
  - It replaces the `<code>` with a disabled checkbox,
    `<input type="checkbox" class="task-list-item-checkbox" disabled
    aria-label="Completed task">`.
  - The box is checked for `on`, and set to `indeterminate` for `trans`.
  - Its `aria-label` names its state, as GitHub's does: "Completed task" for
    `on` and "Incomplete task" for `off`. GitHub has no partly checked box,
    so `trans` gets "Partly completed task".
  - In an item of several paragraphs, the box goes inside the first `<p>`, as
    GitHub puts it.
  - It adds `task-list-item` to the `<li>` and `contains-task-list` to its
    list.

  Without JS, the `[X]` text stays readable.
- **Q8, the export environment.** A pinned Docker image runs Emacs with Org
  pinned from GNU ELPA (9.8.x) and htmlize from NonGNU ELPA. It runs `emacs
  --batch -Q` on the sample pages, with `org-html-htmlize-output-type` set to
  `css` in the export script. `just export` runs it locally, and GitHub
  Actions runs the same image. The sample pages name the setup file by
  relative path (`#+SETUPFILE: ../github.setup`), so a change to the setup
  file is tested before it is released. The URL form is exercised by the
  live demo.
- **Q9, content defaults** in the setup file:
  - `num:nil`: no section numbers, as on GitHub.
  - `^:{}`: subscripts and superscripts only with braces, so `snake_case`
    stays as typed.
  - `H:6`: headings down to level 6 stay headings.
  - The footer (postamble) is kept, and the Org layer styles it quietly.
    Its Validate link is hidden, because GitHub has nothing like it. Hiding
    it in CSS, not in the export, is the one way a theme can: Org reads the
    link from `org-html-validation-link`, which no keyword or option sets.
- **Q10, unreleased files in tests.** Tests open the exact HTML that the
  sample pages export to. Playwright answers every request to the theme's
  jsDelivr prefix from local `dist/`, and any other request that leaves the
  machine fails the test. The tests read the prefix from `github.setup`, so
  the two cannot drift apart.
- **Q11, CI checks** on every pull request:
  - **Screenshots.** Each sample page is compared at a desktop width (1280px)
    and a phone width (390px), in light and dark mode. The comparison is
    strict: Playwright's `threshold` is 0 and no pixel may differ. Its
    default, 0.2, passed a 15% tint of any colour, and the pinned image
    renders the same pixels on every machine, so no tolerance is needed.
    The copy button after a copy is the one exception, at 0.01, because
    Chromium draws its rounded corners two ways from run to run.
  - **Behaviour tests.** Playwright checks that the ToC highlight follows
    scrolling, that sorting works, that the search box, filters and number
    comparisons work, that the copy button copies, that coderef links
    light their lines, that checkboxes are swapped in, and that inline
    colours are stripped.
  - **Size budget.** The build fails if `dist/github.css` grows past 12 KB
    gzipped or `dist/github.js` past 6 KB gzipped. These are starting
    numbers, to adjust after the first build.
  - **Not chosen.** An axe-core scan was left out for now, because most of
    its findings would be about ox-html's own markup.
- **Q12, release numbering.** The release job reads the Conventional Commits
  since the last release. `fix` gives a patch, `feat` a minor and `!` or
  `BREAKING CHANGE` a major. No `fix` or `feat` commit means no release.
  After tagging, the job does three things:
  - writes a GitHub release with notes;
  - purges jsDelivr's cache for the `@1` URLs of `github.setup`,
    `dist/github.css` and `dist/github.js`, through
    `https://purge.jsdelivr.net/gh/chrisleaman/org-html-github@1/<path>`;
  - deploys the demo (Q29).
- **Q13, which tables change.** It works by size:
  - Every table with a header row sorts.
  - A table with more than 10 body rows also gets a search box with a
    `n of m rows` count, plus the column filters from decision 6.
  - `#+ATTR_HTML: :class filterable` forces the search box and filters onto
    a shorter table.
  - `:class plain` turns sorting, search and filters off.
  - A table without a header rule has no `<thead>`, and stays plain.
  - Row groups that filtering empties are hidden.
- **Q14, the build tool.** esbuild alone bundles and minifies the CSS
  (following `@import` of the upstream CSS from `node_modules`) and the JS
  (one IIFE, `dist/github.js`). pnpm manages the packages, and `just` lists
  the commands: `setup`, `build`, `watch`, `export`, `test`,
  `test-update-screenshots`, `demo`.
- **Q15, outside this repo.** Changes to a maintainer's own Emacs config and
  Org files after v1.0.0 are tracked privately, outside this public repo. The
  README tells users which two lines to add to their Emacs config: the
  `org-safe-remote-resources` entry (decision 2) and the htmlize setting
  (decision 7).
- **Q17, the inline ToC on a narrow screen.** It is open, showing the full
  list to `toc:3` depth, not folded.
- **Q20, regeneration.** The build tracks upstream releases only. It does
  not run `generate-github-markdown-css` against github.com itself.
- **Q21, CI browsers.** Chromium only, for both screenshots and behaviour
  tests. Firefox and Safari are not checked, by hand or in CI (see Risks).
  The maintainer tests in Chrome only, so the hand check of both before
  each minor or major release was dropped on 2026-11-30.
- **Q22, where the filters sit.** A Filters button beside the search box
  opens and closes a filter row under the headers. While the row is closed,
  the button shows how many filters are active, for example `Filters (2)`.
- **Q26, number filters.** In a column where most cells hold a number, the
  text box also accepts `>100`, `>=`, `<`, `<=50` and `10..20`, tested
  against the first number in each cell. Anything else matches as a
  substring. The placeholder hints at the syntax (`e.g. >100`).
- **Q27, licence.** MIT, the same as the upstream CSS. Bundled third-party
  code keeps its own notice: the upstream CSS is MIT, sortable is Unlicense.
- **Q29, live demo.** The release job also exports the sample pages against
  the released `@1` files and deploys them to GitHub Pages, and the README
  links the demo. The deployed pages link the release's CSS and JS at its
  exact version, such as `@1.1.0`, not at `@1`, because jsDelivr lets
  browsers keep an `@1` file for a week, and a returning reader then saw the
  release before.
- **Q30, setup file name.** `github.setup`, at the repo root.
- **Code references (issue #15).** A coderef link calls Org's
  `CodeHighlightOn` and `CodeHighlightOff` from inline handlers, and
  `html-scripts:nil` leaves those functions out, so a hover threw a
  `ReferenceError` (see Verified facts). Three ways were weighed:
  - **A. Define the two functions on `window`.** Org's exact behaviour, but
    mouse only, with global names from the bundled IIFE, and two functions
    of Org's GPL script reimplemented under their names.
  - **B. Remove the handlers, so coderefs are plain links.** The smallest
    change, but it drops a feature that Org users expect.
  - **C. Remove the handlers and attach the theme's own (chosen).**
    `coderefs.js` lights the link and its line with `.code-highlighted`
    while the pointer is over the link or it has keyboard focus
    (`:focus-visible`). It finds the line from the link's `href` attribute,
    so a label with a space still names its line.

  Following a link moves focus off it, so the hover or focus light goes out
  just as the reader lands on the line. `org-coderefs.css` therefore also
  lights `.coderef-off:target`, as GitHub lights a line after a `#L12`
  link, and that part works without JS. The colour is
  `--bgColor-attention-muted`, in place of the yellow of Org's default
  style.
- **The README's content**, as the user asked for it:
  - **Overview:** what the theme is, with a screenshot and a link to the
    demo.
  - **Usage:** the `#+SETUPFILE` line, the two Emacs config lines, and how a
    file overrides the content defaults.
  - **Features:** the extras, the ToC, tables (sorting, search, filters,
    number comparisons, `filterable` and `plain`), checkboxes, syntax colours,
    and light and dark mode. Each feature has one screenshot under its
    heading, in light and dark mode. The screenshots are baselines of
    `tests/features.spec.ts`, so they change with the look.
  - **Development:** only the basics: the tools needed (pnpm, just, Docker),
    `just setup` and `just test`, and a link to `docs/development.md`. That
    file holds the rest: the `just` recipes, how tests intercept the jsDelivr
    prefix, updating screenshots, and how releases are cut from commit
    messages.
  - **A warning alert at the top** says that the repo was built with Claude,
    because some readers would rather not use software made with AI.
- **The repository layout** that follows from these choices:

  ```
  github.setup              the setup file (decision 2)
  src/css/github.css        @import of the upstream CSS, then the Org layer
  src/css/org-*.css         Org-layer partials: toc, tables, alerts, labels, code, syntax
  src/js/github.js          entry: toc.js, tables.js, code.js, checkboxes.js
  samples/*.org             sample pages, invented content
  docker/Dockerfile         pinned Emacs + Org + htmlize for batch export
  scripts/export.el         batch export of samples/ to HTML
  tests/                    Playwright tests and screenshot baselines
  .github/dependabot.yml    decision 3
  .github/workflows/        ci.yml (checks), release.yml (decisions 11 and 12, Q29)
  justfile, package.json, LICENSE, README.md
  ```

## Verified facts

These were checked locally on 2026-11-29 against Org 9.8.12, and against
Org 9.8.7, the version bundled with Emacs 31.1:

- **Content class.** `#+HTML_CONTENT_CLASS` exists (`org-html-content-class`,
  default `content`), so `<div id="content">` can carry `markdown-body`.
- **No in-buffer keywords.** `org-html-checkbox-type` and
  `org-html-htmlize-output-type` cannot be set from a setup file except
  through `#+BIND`.
- **Checkbox markup.** With the default `ascii` checkbox type, a checkbox
  list item exports as `<li class="on|off|trans"><code>[X]</code>…`, with
  `[&nbsp;]` for off and `[-]` for trans.
- **Remote setup files.** `org-resource-download-policy` defaults to
  `prompt`, so Org asks before it fetches a remote `#+SETUPFILE` unless its
  URL matches `org-safe-remote-resources`.
- **Option order.** A file's own `#+OPTIONS` line after the `#+SETUPFILE`
  line overrides the setup file's options, option by option. A test showed
  `num:t` in the file beating `num:nil` from the setup file, while `toc:nil`
  from the setup file still applied.
- **Default headline level.** Org's `H:3` default turns level-4 and deeper
  headlines into list items in HTML.

This was checked on 2026-11-30 against Org 9.8.13 in the pinned image:

- **Coderef markup.** A line labelled `(ref:NAME)` in a source or example
  block exports as `<span id="coderef-NAME" class="coderef-off">`, and a
  link to it, `[[(NAME)]]`, as `<a href="#coderef-NAME" class="coderef"
  onmouseover="CodeHighlightOn(this, 'coderef-NAME');"
  onmouseout="CodeHighlightOff(this, 'coderef-NAME');">`. The two functions
  are in `org-html-scripts`, and the only style for `.code-highlighted` is
  in `org-html-style-default`. A label may hold spaces, which the id keeps.

These come from library research on 2026-11-29. Sizes are minified and
gzipped:

- **github-markdown-css** 5.9.0, released 2026-02-03. It is the only release
  in two years, after about four a year before.
  - **How it is built.** `generate-github-markdown-css` fetches github.com's
    live CSS and checks the result against a page GitHub rendered.
  - **What it ships.** The auto file (5.5 KB) and light, dark, dark-dimmed,
    dark-high-contrast and two colourblind files. They include
    `.markdown-alert`, footnotes, task lists, `.pl-*` syntax classes, `kbd`
    and `details`.
  - **Wrapper.** It recommends `max-width: 980px; margin: 0 auto; padding:
    45px`, with 15px padding below 767px.
  - **Defects.** Its `[data-theme]` rules sit inside media queries, so a
    manual toggle does not work. Its light file uses four undefined
    variables.
  - **Variables.** Only the auto file keeps CSS variables, so the Org layer
    must map against it.
- **Scrollspy libraries:**
  - **tocbot** 4.36.8 (2026-05-15, 4.3 KB) cannot drive an existing ToC:
    `skipRendering` also skips its scroll listeners.
  - **Gumshoe** 5.1.2 (2019-07-17, 1.3 KB) is unmaintained.
  - **@fsegurai/scrollspy** 2.2.0 (2026-11-20, 1.9 KB) is maintained, but by
    one person, with 6 stars.
  - **Native CSS scroll-spy** (`scroll-target-group`, `:target-current`) is
    in Chrome and Edge 140+ only.
- **Table libraries:**
  - **sortable** 4.1.7 (2025-10-26, 0.9 KB + 0.5 KB) sorts within each
    `<tbody>` and sets `aria-sort`. It has 0 open issues.
  - **tablesort** 5.7.1 (2026-04-15, 1.5 KB) has 47 open issues.
  - **DataTables** 3.1.6 (2026-11-24, about 46 KB) dropped jQuery in 3.0.0
    but needs a single `<tbody>`.
  - **simple-datatables** 10.4.0 (27.6 KB, LGPL-3.0) reads only the first
    `<tbody>`.
  - **Grid.js** has stalled since 2024.
  - **Hand-written filters.** A search box is about 35 lines and 0.5 KB, and
    per-column filters add about 30 lines.
- **Syntax highlighters:**
  - **htmlize** 1.59 (2025-07-22) covers every Emacs mode, with no runtime
    cost.
  - **highlight.js** 11.12.0 is 12.4 KB for six languages, with no Org
    grammar.
  - **Shiki** 4.6.0: core 54.5 KB, its Emacs Lisp grammar 199 KB, and about
    596 KB with Org.
- **org-html-themes:**
  - **Delivery.** It works through a `#+SETUPFILE:` URL that links GitHub
    Pages, with `-local` variants.
  - **Dependencies.** ReadTheOrg loads jQuery 2.1.3 and Bootstrap 3.3.4,
    and Bigblow loads jQuery 1.11, jQuery UI and zclip. All are end-of-life.
  - **Prior art.** ReadTheOrg spies ox-html's own ToC through Bootstrap 3
    ScrollSpy, and styles 151 htmlize `.org-*` classes. Both are useful
    references for decisions 7 and 8.
  - **State.** Its last commit was 2026-10-24, with 49 open issues and pull
    requests, under GPL-3.0. Its README admits ReadTheOrg is not fully usable
    on mobile.
  - **Licence.** This repo copies no code from it.
- **jsDelivr.** Its `/gh/user/repo@range/path` path serves files from the
  git tree at the newest tag that matches the semver range. It does not run a
  build. This is jsDelivr's documented behaviour and was not tested here.

## Risks

- **jsDelivr is a hard dependency.** If it is down or blocked, pages load
  unstyled. They stay readable, because the content and the inline ToC are
  plain HTML. Every reader's browser also contacts jsDelivr.
- **One release reaches every page.** A bad v1 release reaches every `@1`
  page at once. Three things limit the damage: the screenshot and behaviour
  gate, the jsDelivr purge after each release, and a fix release.
- **Firefox and Safari are not checked.** The hand-written scrollspy
  (decision 8) and the filters behave differently with scroll events and
  smooth scrolling in those engines. Nothing checks them, by hand or in CI,
  so a bug that shows only there can reach a release.
- **Silent upstream renames.** An upstream release can rename the CSS
  variables that the Org layer uses, or change their values, with no error.
  A test fails on a variable that the Org layer names and the upstream CSS
  no longer defines. A changed value is caught only by the screenshot gate,
  so its sample pages must use every Org-layer colour, and the comparison
  must stay strict (Q11).
- **Upstream releases are rare.** github.com's look can drift ahead of the
  upstream CSS for months.
- **Org can change its markup.** A future Org release can change ox-html's
  markup (ToC ids, checkbox output, special-block elements) and break the
  Org layer's selectors. The test image pins Org, so an Org bump is a
  deliberate change that runs through the gate.
- **The syntax setting.** Code colours depend on a setting in the exporting
  Emacs. Without it, code shows plain after the JS strips the inline colours.
- **Network at export time.** Org fetches the remote setup file when it
  exports, so exports need the network. Org also asks before each fetch
  unless the user adds the `org-safe-remote-resources` entry.
- **Tags beside `main`.** Release tags are not ancestors of `main`
  (decision 11), so the version logic is the repo's own code, and it must be
  tested.
- **Heuristics can surprise.** Dates sort as text, so only ISO dates and Org
  timestamps sort correctly. The dropdown rule can pick the wrong control
  (decision 6). A number filter tests only the first number in a cell
  (`2 x 300 mm` filters on 2).
- **The repo is public.** Sample pages, tests and docs must use invented
  content.

## Deferred

No question was deferred. These options were set aside, and each could
return when its trigger happens:

- **Inlined, self-contained pages** (decision 1, B), if pages must work
  offline or be archived frozen. The same build could add an inline setup
  file next to `github.setup`.
- **An Emacs package with a derived backend** (decision 2, B), if more
  settings with no in-buffer keyword become necessary.
- **Auto-merge of upstream updates** (decision 3, C), once the screenshot
  gate has caught a real change or two.
- **Regenerating from github.com** (Q20), if upstream goes many months
  without a release while GitHub's look changes.
- **Firefox and WebKit in CI** (Q21), if a browser-specific bug reaches a
  release.
- **A light and dark toggle** (Q6), if upstream fixes its `[data-theme]`
  rules, or the build rewrites them.
- **Collapsible sections** (Q3), if long pages need folding despite the
  sidebar ToC.
- **An axe-core accessibility scan** (Q11), with a curated rule list that
  ignores ox-html's own markup.

## Open threads

None. The note on Q13 that filtering is wanted too was settled by
decision 6 and Q22.
