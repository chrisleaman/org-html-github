# org-html-github

> [!WARNING]
> This repo was built with Claude, Anthropic's AI model, in Claude Code.
> Claude is a co-author of every commit: the code, the tests and these docs.
> If you would rather not use software made with AI, keep this in mind before
> you use the theme.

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
filters on long tables, GitHub's alerts, state badges and labels, a copy
button on code blocks, and task-list checkboxes. Pages follow the reader's
light or dark mode.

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
without being exported again. A browser keeps those files for up to a week,
so a page that you opened before a release can show the release before until
then. A hard reload (Ctrl+F5, or Cmd+Shift+R on a Mac) shows the new one.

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

### Footer

The theme keeps Org's footer, small and faded, but hides the Validate link
that Org puts in it, because GitHub has nothing like it. To show the link
again, add this line after the `#+SETUPFILE` line:

```org
#+HTML_HEAD: <style>#postamble .validation { display: block }</style>
```

To leave the link out of the HTML as well, set `org-html-validation-link` to
`nil` in your Emacs config.

## Features

### Alerts

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/alerts-dark.png">
  <img alt="The five alerts: Note, Tip, Important, Warning and Caution. Each has its icon and its title in its own colour, and a bar of that colour on its left." src="tests/__screenshots__/features.spec.ts/alerts-light.png">
</picture>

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/labels-dark.png">
  <img alt="Headings with TODO and NEXT in green badges, DONE in a purple badge and CANCELLED in a grey badge. After a badge, a priority shows as a red A, a yellow B or a grey C pill, and grey tag pills follow the title. The timestamps under the headings are muted." src="tests/__screenshots__/features.spec.ts/labels-light.png">
</picture>

A heading's TODO keyword looks like the Open and Closed badges on a GitHub
issue: white text and an icon on a solid colour. The priority and tags after it
are quieter pills, filled with a tint of their colour. Timestamps, such as
`<2026-03-14 Sat>`, are muted.

```org
#+TODO: TODO NEXT | DONE CANCELLED
#+OPTIONS: pri:t

* NEXT [#A] Replace the handrail :safety:steel:
```

| Org | Looks like |
|:--|:--|
| `TODO`, and a keyword before the `\|` in `#+TODO`, such as `NEXT` | A green badge with the open-issue icon |
| `DONE`, and a keyword after the `\|` | A purple badge with the closed-issue icon |
| `CANCELLED` or `CANCELED` | A grey badge with the skip icon, as GitHub marks an issue closed as not planned |
| A priority, such as `[#A]` | Its letter in a pill: red for `A` or `1`, yellow for `B` or `2`, grey for `C`, `3` or any other value |
| Each tag, such as `safety` | A grey pill |

Org exports priorities only when a file sets `pri:t` in its own `#+OPTIONS`
line, as in the example.

- **Badge size.** Under a heading of level 1 or 2 (`*` or `**`), the badge is
  GitHub's small state badge. Deeper headings get a compact badge, the size of
  a tag, so that no heading line grows taller because of its keyword.
- **Priorities.** The theme's JS colours each priority by its level and drops
  Org's brackets. Without JS, a priority shows as `[A]`, in yellow whatever its
  level. The export does not carry a file's `#+PRIORITIES:` line, so the theme
  assumes Org's default range, `A` to `C`. In a file with
  `#+PRIORITIES: A E C`, `D` and `E` are grey.
- **Table of contents.** An entry shows only its state icon before its title,
  with no priority or tags. A screen reader still reads the keyword.

To colour a tag, add one line of CSS through `#+HTML_HEAD`. ox-html gives each
tag a class named after it, and `--org-label` sets the colour of its pill:

```org
#+HTML_HEAD: <style>.tag .safety { --org-label: var(--fgColor-danger) }</style>
```

Use one of GitHub's colour variables, such as `--fgColor-danger`,
`--fgColor-attention`, `--fgColor-success`, `--fgColor-accent` or
`--fgColor-done`, so that the tag follows light and dark mode. Put the line
after the `#+SETUPFILE` line or before it: the theme's grey gives way to it
either way.

### Code blocks

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/code-dark.png">
  <img alt="An Emacs Lisp code block in GitHub's syntax colours. The pointer is over it, so its language, emacs-lisp, and a copy button show at its top right." src="tests/__screenshots__/features.spec.ts/code-light.png">
</picture>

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/toc-dark.png">
  <img alt="The top of a page on a wide screen. Its table of contents, three levels deep, is a sidebar on the left of the text." src="tests/__screenshots__/features.spec.ts/toc-light.png">
</picture>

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/section-highlight-dark.png">
  <img alt="A page scrolled to its Locomotives section. In the sidebar, the Locomotives link has a grey background and a blue bar on its left, and the links to Rolling stock and The line, the sections that hold it, are semibold." src="tests/__screenshots__/features.spec.ts/section-highlight-light.png">
</picture>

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/sort-dark.png">
  <img alt="A table sorted by its Records column, with an up arrow beside that header. Each of its two groups of rows sorts on its own: 9, 100 and 1200, then 12, 45 and 3000." src="tests/__screenshots__/features.spec.ts/sort-light.png">
</picture>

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/search-dark.png">
  <img alt="A table with north typed in the search box above it. Only the four rows with North Spit in their Station cell show, and the count beside the box says 4 of 11 rows." src="tests/__screenshots__/features.spec.ts/search-light.png">
</picture>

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/filters-dark.png">
  <img alt="A table with its row of filters open under the header row. The Kind dropdown is set to Rope and the Stock box holds >10, so the count says 2 of 12 rows." src="tests/__screenshots__/features.spec.ts/filters-light.png">
</picture>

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

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="tests/__screenshots__/features.spec.ts/checkboxes-dark.png">
  <img alt="Task lists with ticked, empty and part-done boxes. One list has items nested under a part-done item, and a numbered list has boxes in place of its numbers. The statistics cookies in the headings, such as [1/4], show as inline code." src="tests/__screenshots__/features.spec.ts/checkboxes-light.png">
</picture>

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

<img alt="A page on a phone in light mode, with its table of contents between the title and the text." src="tests/__screenshots__/features.spec.ts/phone-light.png" width="390">
<img alt="The same page on a phone in dark mode." src="tests/__screenshots__/features.spec.ts/phone-dark.png" width="390">

The page follows the light or dark setting of the reader's operating system,
as GitHub does. There is no toggle. Every colour in the theme comes from the
upstream CSS's own colour variables, so the parts that markdown never has,
such as captions, footnotes and line numbers, change with the rest of the
page. The footer and the up and home links sit outside the content, where
those variables do not reach, so they use the browser's own text colour,
faded, which follows the same setting.

## Development

You need [Node.js](https://nodejs.org/) and [pnpm](https://pnpm.io/),
[just](https://just.systems/), [Docker](https://www.docker.com/), and Git with
bash. You do not need Emacs or a local browser: the sample pages export in a
pinned Emacs image, and the tests run Chromium in a pinned Playwright image.

```sh
just setup   # once after you clone, and again after a dependency changes
just test    # build, export the sample pages, and run every test
```

`just --list` shows the other recipes. [docs/development.md](docs/development.md)
covers the recipes, the layout, the tests and screenshots, adding a feature,
CI, upstream updates, releases and the live demo.

## Licence

MIT. Bundled third-party code keeps its own licence: see [LICENSE](LICENSE).
