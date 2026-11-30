# org-html-github: timestamp styles

This document changes how the theme draws **timestamps** and **planning
lines**. Today every timestamp is Org's own text, only muted:
`<2026-04-03 Fri>`, brackets and all. A planning line is a plain paragraph
under its heading, with `DEADLINE:` and `SCHEDULED:` in the body colour.
After this change, JS writes each date in the reader's own locale, such as
`Fri, 3 Apr 2026`, in the body colour, with Org's text as its hover title.
A planning line becomes GitHub's muted meta line under the heading, with an
Octicon and a word for each keyword: `Due`, `Scheduled` and `Closed`. CSS
alone stays a readable fallback, and nothing on the page depends on the day
it is read. The prototype at
[timestamp-styles-visual.html](timestamp-styles-visual.html) shows the
decided design on the labels sample and on a future timestamps sample, with
a switch back to today's look, a JS-off switch, a locale switch (en-AU,
en-US, de-DE), light and dark mode, and a 390px width.

This document records the decisions from a design interview held on
2026-11-30. It builds on [the theme's design](org-html-github-design.md) and
[the label styles design](label-styles-design.md), and changes the theme
design's routine choice Q3, which says timestamps are muted. Anyone with
these files should be able to build the change.

## Terms

| Term | Definition | Avoid |
|:--|:--|:--|
| **timestamp** | An Org date, or date and time, exported as a `<time class="timestamp" datetime="…">` inside a `span.timestamp-wrapper`, with Org's own text inside it. | date stamp, time element |
| **active timestamp** | A timestamp in angle brackets, `<2026-04-03 Fri>`: a date that shows in Org's agenda, such as an appointment or a plan. | live date, agenda date |
| **inactive timestamp** | A timestamp in square brackets, `[2026-03-02 Mon]`: a record of when something happened, kept out of the agenda. | passive date, log date |
| **range** | Two timestamps joined by `--`, or one with a time span such as `09:00-11:00`. It exports as one `<time>` whose `datetime` is the start only. The end is only in the text. | span, period |
| **repeater** | The `+1w`, `++1w` or `.+1w` after a date: repeat every week, counted three ways. | recurrence |
| **warning period** | The `-3d` or `--3d` after a date: start warning in the agenda three days before. | lead time |
| **planning line** | The line under a headline that holds `DEADLINE:`, `SCHEDULED:` or `CLOSED:`. It exports only with `p:t`, as a bare `<p>` that holds one `span.timestamp-wrapper`. | metadata line, properties |
| **planning keyword** | `DEADLINE:`, `SCHEDULED:` or `CLOSED:` in a planning line, and `CLOCK:` in a clock line, exported as `span.timestamp-kwd` with no class of its own. | label, tag |
| **meta line** | A planning line as this design draws it: GitHub's muted line under an issue's title. | subtitle, byline |
| **clock line** | A `CLOCK: [start]--[end] =>  2:15` line. It exports only with `c:t`, and only when its drawer is exported too. | time log |

## Why

The user asked for the same treatment that the label styles gave TODO
keywords, priorities and tags: "Today the theme only mutes them, so they
still read as raw Org: `<2026-04-03 Fri>` with its brackets, and `DEADLINE:`
and `SCHEDULED:` as plain text in a paragraph under the heading."

Today's timestamps have these problems:

- **Brackets.** Every date shows Org's `<…>` or `[…]`. A screen reader can
  read them out as "less than" and "greater than".
- **ISO dates.** GitHub never shows `2026-04-03`. Its issues, milestones and
  Projects show a date in words.
- **Planning lines look like prose.** `DEADLINE:` is a paragraph in the body
  colour, with nothing to tie it to its heading.
- **Muted mid-sentence.** A date in prose is grey for no reason a reader can
  see.

## Locked decisions

Ratings use the label styles' four axes: **GitHub look**, **Readability**,
**Accessibility** and **Robustness**. The chosen option is in bold.

### 1. Nothing on the page depends on the day it is read (Q2)

The page says what it said at export, whenever it is read. There is no
relative time ("3 days ago"), no overdue or due-soon flag, and no tooltip
relative to today.

| Option | GitHub look | Readability | Accessibility | Robustness |
|:--|:--|:--|:--|:--|
| **A. Nothing depends on today** | mixed | good | good | good |
| B. Relative time in a hover title only | mixed | good | mixed | mixed |
| C. Overdue and due-soon flags on DEADLINE and SCHEDULED of open headings | good | mixed | mixed | poor |
| D. Relative time as the visible text, the full date on hover | good | poor | poor | poor |

An exported page is a snapshot. The export freezes each TODO state, but the
reader's clock keeps moving, so any comparison with today mixes a frozen
state with a live date. A task finished after the export would read "Past
due" for ever. GitHub can flag a milestone because its pages are live. A
also keeps every screenshot independent of the clock, with no
`page.clock` in the tests, and spends no JS on it. Its weakest axis is the
GitHub look: GitHub shows relative time nearly everywhere, and this page
will not.

The rejected options lost for these reasons:

- **B** puts the only new information behind a hover that keyboard and touch
  readers cannot reach, and still makes the page change over time.
- **C** gives false alarms on any page read after its tasks moved on.
- **D** hides the exact date behind a hover, and plans in an old page read
  "Due 8 months ago".

### 2. JS writes each date in the reader's locale, and CSS keeps Org's text as the fallback (Q3)

The theme's JS rewrites the text of each `<time class="timestamp">` and
keeps its `datetime`. It formats the date with `Intl.DateTimeFormat` in the
reader's browser locale, so an Australian reader sees `Fri, 3 Apr 2026` and
a US reader `Fri, Apr 3, 2026`. Without JS, the text stays as Org wrote it,
muted, as the priorities keep `[A]`.

| Option | GitHub look | Readability | Accessibility | Robustness |
|:--|:--|:--|:--|:--|
| A. Org's text as written, CSS only | poor | mixed | mixed | good |
| B. Org's text without brackets, `2026-04-03 Fri` | mixed | good | good | good |
| C. GitHub's date in the page's language (`<html lang>`) | good | good | good | mixed |
| **D. The date in the reader's browser locale** | good | mixed | good | mixed |

The recommendation was C. The user chose D, and allowed the JS size budget
to rise if the build needs it (Q15). D shows each reader dates in the form
that their own browser uses. What D gives up:

- **Readability.** A date can follow other conventions than the prose
  around it: on an English page, a German reader sees `Fr., 3. Apr. 2026`.
  The theme's own words (`Due`, `Scheduled`, `Closed`, `repeats every`) stay
  English (Q7, Q12).
- **Robustness.** Every screenshot depends on the browser's locale, so the
  tests pin one (Q14). Like C, D also has to parse Org's text, because the
  `datetime` holds only the start:
  - the end of a range, and an end time (`09:00-10:30`);
  - a repeater and a warning period (Q8);
  - a diary timestamp (`<%%(…)>`), whose `datetime` is `-001-11-30`, which
    must stay as Org wrote it. So must anything else the parser does not
    know.

How the JS must handle dates:

- **No time zones.** Org times have no zone, so a date is shown as written,
  never converted. `new Date('2026-04-03')` parses as midnight UTC and shows
  as 2 Apr to a reader west of UTC. Build each date with `Date.UTC` from the
  parsed parts, and format with `timeZone: 'UTC'`.
- **The filters run after the rewrite.** `filters.js` reads each cell's text
  once, when it builds a column's dropdown. If the rewrite ran later, the
  dropdown would hold `<2026-01-20 Tue>` while the cell says
  `Tue, 20 Jan 2026`, and that value would match no row. `filters.js`
  imports the timestamp module, and an ES module runs its imports first,
  once, so the order does not depend on the lines in `github.js` (Q10).
- **Sorting is unchanged.** `sort.js` sets each cell's `data-sort` from
  `time.dateTime`, which the rewrite keeps.

The rejected options lost for these reasons:

- **A** keeps the brackets and the ISO date, the look the user started with.
- **B** fixes the brackets but still reads as Org.
- **C** matches the page's language, but shows every reader en-US style
  dates on an English page, wherever they are. That GitHub formats in the
  page's language was believed, not checked.

### 3. A planning line becomes GitHub's meta line (Q4)

A planning line becomes a muted 14px line under its heading, as the meta
line sits under an issue's title on GitHub. Each keyword has an Octicon and
a word, and a middot separates the items:

> ✓ Closed Fri, 27 Feb 2026, 4:30 pm · 📅 Due Sat, 28 Feb 2026 · 🕓 Scheduled Fri, 20 Feb 2026

- **Found by its shape.** The `<p>` has no class, so CSS finds it as
  `p:has(> .timestamp-wrapper > .timestamp-kwd)`. That also matches a clock
  line, which shares the style (Q1).
- **The CSS fallback.** CSS alone gives the muted 14px line, the gap under
  the heading (Q11) and the middots, with the keywords as Org writes them
  and no icons.
- **Icons and words need JS.** CSS cannot tell `DEADLINE:` from
  `SCHEDULED:` or `CLOSED:`: the keyword span has no class of its own, and
  Org writes them in the order CLOSED, DEADLINE, SCHEDULED, any of them
  missing. JS reads each keyword's text, adds a class for it, and sets its
  word (Q7). The icons are CSS masks in `currentColor`, as the state badges'
  are:
  - `DEADLINE:` becomes `Due`, with the calendar Octicon;
  - `SCHEDULED:` becomes `Scheduled`, with the clock Octicon;
  - `CLOSED:` becomes `Closed`, with the check Octicon;
  - `CLOCK:`, or any other keyword, stays as Org writes it, with no icon.
- **Spacing.** Every `<time>` before the last one in a planning line has a
  trailing space inside it, which the rewrite drops. The space between the
  items must come from CSS, not from the text.
- **Beside the state badge.** The badge stays in the heading. The meta line
  sits under it, and does not touch the heading.

| Option | GitHub look | Readability | Accessibility | Robustness |
|:--|:--|:--|:--|:--|
| A. A restyled line of text, keywords in small grey caps | mixed | good | good | good |
| **B. GitHub's issue meta line, with an icon and a word per keyword** | good | good | good | mixed |
| C. Tinted pills beside the state badge, moved into the heading by JS | mixed | mixed | poor | poor |
| D. A small key-value box under the heading | mixed | mixed | good | mixed |

B is the GitHub pattern that fits: the state badge leads the heading, and
the planning line becomes the meta line under it. Its weakest axis is
robustness: the icons and words need JS to read each keyword's text, and the
line is found by its shape, not by a class.

The rejected options lost for these reasons:

- **A** is sturdy, but grey caps on every line still look like Org.
- **C** puts dates inside the heading, so a screen reader reads them as part
  of every heading's name, and an h6 line overflows. Without JS it differs
  most from the decided look.
- **D** is a box for two or three words, and crowds a 390px screen.

## Routine choices

- **Q1, scope: prose, planning lines and tables.** The change covers
  timestamps in prose (ranges too), planning lines and table cells. Clock
  lines get no design, sample or test of their own: `c:t` is off by default,
  Org's default drawer setting leaves out LOGBOOK, and a running clock
  prints a literal `nil` (see Verified facts). A clock line still matches
  the meta line's shape, so it is muted and 14px, and its range is formatted
  like any other. Property drawers are out: they export as plain
  `<pre class="example">` text with no `<time>`.
- **Q5, active and inactive: one look, with Org's text on hover.** Both
  kinds look the same. Every rewritten `<time>` gets a `title` that holds
  Org's original text, brackets, 24-hour time and repeater included, as
  GitHub keeps the full date in the title of its relative times. In a
  planning line, the keyword already says which kind it is: `CLOSED` is
  inactive, `DEADLINE` and `SCHEDULED` are active. The other options were
  rejected: no hover title, inactive dates muted, and a calendar icon on
  active dates, because a shade or an icon that means "in the author's
  agenda" needs a legend.
- **Q6, the parts of a date: weekday, day, short month and year.** The
  format is `{ weekday: 'short', day: 'numeric', month: 'short', year:
  'numeric' }`, plus `hour` and `minute` when the timestamp has a time, in
  the reader's clock (`9:00 am` in Australia, `9:00 AM` in the US). A range,
  and a time span on one day, use `formatRange`, which writes the shared
  parts once: `Wed, 25 – Thu, 26 Mar 2026`. GitHub's own `Apr 3, 2026` was
  rejected because it drops the weekday the author wrote; a numeric date
  because `4/3` is April in one country and March in the next; a long date
  because it wraps in a table cell at 390px.
- **Q7, the meta line's words: `Due`, `Scheduled`, `Closed`.** They are
  short and read as labels, and `Due` is GitHub's milestone word. They are
  English on every page, as Org's keywords are. GitHub's phrases (`Due by`,
  `Scheduled for`, `Closed on`) were rejected as longer, Org's words in
  sentence case as not GitHub's, and Org's keywords as written as not
  changing enough.
- **Q8, repeaters: an icon and a unit, and no warning period.** A repeater
  shows as GitHub's sync Octicon and the interval in the locale's short unit,
  from `Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay:
  'short' })`: `⟳ 1 wk`, or `⟳ 1 Wo.` in German. The units are hour, day,
  week, month and year. The three repeater kinds look the same. The warning
  period is dropped, because it only changes when Org's agenda starts
  warning. Both stay in the hover title (Q5). Keeping Org's `+1w -3d`, or
  `+1w` alone, was rejected as Org syntax most readers cannot read, and
  dropping both as losing the one part a reader needs.
- **Q9, a date's colour: the body colour once formatted.** A date that JS
  has formatted, in prose or a table, is in `--fgColor-default`, like the
  words around it. Org's raw text, with JS off or when the parser skips it,
  stays muted (`--fgColor-muted`). JS marks each `<time>` it rewrites, so
  CSS can tell them apart. The meta line is muted as a whole. Muted
  everywhere, the body colour everywhere, and a grey pill per date were
  rejected.
- **Q10, where it lives: its own feature.** It follows the per-feature
  pattern:
  - `src/css/org-timestamps.css`, with an `@import` line in `github.css`;
  - `src/js/timestamps.js`, with an import line in `github.js`;
  - `samples/timestamps.org`, added to the pages list in `scripts/demo.mjs`;
  - `tests/timestamps.spec.ts`, and a README section with its screenshot
    from `tests/features.spec.ts`.

  The `.timestamp` rule and the words "muted timestamps" leave
  `org-labels.css`. `filters.js` imports `timestamps.js`, with a comment
  that says why (Decision 2). The labels sample keeps its planning lines.
  Putting dates in the labels feature was rejected, because dates appear on
  pages with no TODO headings. Skipping table cells was rejected, because a
  table would show `<2026-01-20 Tue>` under prose that says
  `Tue, 20 Jan 2026`.
- **Q11, the meta line's place: 8px under its heading.** The line is pulled
  up to sit 8px under its heading, and the next paragraph keeps its 16px
  gap. Each item (icon, word and date) stays whole, and the line wraps
  between items. Without JS a line may also break between a keyword and its
  date. A paragraph's 16px gap, and wrapping anywhere, were rejected.
- **Q12, the repeat icon for a screen reader: hidden words.** JS adds
  visually hidden English text, so a screen reader hears
  `repeats every 1 week` (the long unit) where the eye sees `⟳ 1 wk`. The
  hidden text uses the clip pattern that the ToC keywords use. No hidden
  text, and visible words, were rejected.
- **Q13, line breaks: never inside one date.** A date has
  `white-space: nowrap`. A range may break only after its dash, so JS writes
  its two halves as two unbreakable parts. Upstream tables are
  `width: max-content` and scroll sideways, so cells do not wrap anyway.
  Wrapping anywhere, and never breaking a range, were rejected.
- **Q14, the test locale: en-AU.** `playwright.config.ts` pins `locale:
  'en-AU'`, so the screenshots and the README pictures show
  `Fri, 3 Apr 2026, 9:00 am`. One behaviour test switches to another locale,
  such as en-US, to check that dates follow it. Another runs in a time zone
  west of UTC, such as `America/Los_Angeles`, to check that no date moves.
  The recommendation was en-US, as github.com shows dates.
- **Q15, the JS size budget: up to 7 KB, only if needed.** If the build
  fails the 6 KB budget, it rises to 7 KB, and no further without a new
  decision. Raising it to 8 KB now, or cutting features to stay at 6 KB,
  were rejected.

## Verified facts

- **ox-html's markup** (from `out/samples/labels.html` and
  `out/samples/sort.html`, exported on 2026-11-30 in the pinned image):

  ```html
  <p><span class="timestamp-wrapper"><span class="timestamp-kwd">DEADLINE:</span> <time class="timestamp" datetime="2026-04-03">&lt;2026-04-03 Fri&gt; </time> <span class="timestamp-kwd">SCHEDULED:</span> <time class="timestamp" datetime="2026-03-23">&lt;2026-03-23 Mon&gt;</time></span></p>
  The order went in on <span class="timestamp-wrapper"><time class="timestamp" datetime="2026-03-02">[2026-03-02 Mon]</time></span>
  <span class="timestamp-wrapper"><time class="timestamp" datetime="2026-03-25">&lt;2026-03-25 Wed&gt;&ndash;&lt;2026-03-26 Thu&gt;</time></span>
  <p><span class="timestamp-wrapper"><span class="timestamp-kwd">CLOSED:</span> <time class="timestamp" datetime="2026-02-27T16:30:00">[2026-02-27 Fri 16:30]</time></span></p>
  ```

  Active and inactive timestamps have the same markup. Only the brackets in
  the text differ. The planning `<p>` is the first child of the section's
  `div.outline-text-N`, right after the heading.
- **A probe export** (an uncommitted `out/scratch/ts.org`, with `p:t c:t
  prop:t d:t`) showed:
  - `<2026-04-03 Fri +1w -3d>` exports with the `datetime` `2026-04-03`;
    the repeater and warning period are only in the text.
  - `<2026-03-25 Wed 09:00-11:00>` exports with the `datetime`
    `2026-03-25T09:00:00`, and a timed range
    `<2026-03-25 Wed 22:00>--<2026-03-26 Thu 02:00>` with
    `2026-03-25T22:00:00`.
  - A diary timestamp, `<%%(diary-float t 4 2)>`, exports with the
    `datetime` `-001-11-30`.
  - A planning line with all three keywords writes them as CLOSED,
    DEADLINE, SCHEDULED, in one `<p>`. Every `<time>` but the last has a
    trailing space inside it.
  - A clock line exports as
    `<p><span class="timestamp-wrapper"><span class="timestamp-kwd">CLOCK:</span> <time …>[2026-03-02 Mon 09:00]&ndash;[2026-03-02 Mon 11:15] </time> <span class="timestamp">(2:15)</span></span></p>`,
    with newlines inside. A running clock prints a literal `nil` after its
    `</time>`.
  - A property drawer exports as `<pre class="example">` with its
    timestamps as plain text.
- **What turns the lines on.** `github.setup` sets none of `p:t`, `c:t` or
  `prop:t`. `samples/labels.org` sets `p:t`. Timestamps appear on the labels
  and sort samples only.
- **The page's language.** ox-html writes `<html lang="en">`, from
  `#+LANGUAGE`.
- **How the table features read text.** `filters.js` builds each column's
  dropdown from the cells' text once, when it runs (`columnFilter(rows.map(cellText))`),
  and compares the chosen value with each cell's text when it filters.
  `search.js` reads the cells' text each time the query changes. `sort.js`
  reads `time.dateTime` into `data-sort`.
- **Intl output** (Node, and the prototype in Edge), for 3 Apr 2026 at 9:00:

  | Locale | Date | Date and time | Range, 25 to 26 Mar | 1 week |
  |:--|:--|:--|:--|:--|
  | en-AU | `Fri, 3 Apr 2026` | `Fri, 3 Apr 2026, 9:00 am` | `Wed, 25 – Thu, 26 Mar 2026` | `1 wk` |
  | en-US | `Fri, Apr 3, 2026` | `Fri, Apr 3, 2026, 9:00 AM` | `Wed, Mar 25 – Thu, Mar 26, 2026` | `1 wk` |
  | de-DE | `Fr., 3. Apr. 2026` | `Fr., 3. Apr. 2026, 9:00` | `Mi., 25. – Do., 26. März 2026` | `1 Wo.` |

  en-AU puts a comma after the weekday. The interview's examples left it
  out.
- **Upstream tables** are `display: block; width: max-content; max-width:
  100%; overflow: auto` (github-markdown-css 5.9.0).
- **Playwright** sets no `locale` and no `timezoneId` in
  `playwright.config.ts`.
- **Size budgets.** On 2026-11-30, `dist/github.css` is 9,349 bytes gzipped
  against 12,288, and `dist/github.js` 5,068 against 6,144, which leaves
  1,076 bytes.

## Risks

- **A flash and a shift.** The deferred script rewrites each date after the
  first paint, so a slow page shows `<2026-04-03 Fri>` for a moment, and
  lines and table columns change width when the text changes.
- **The parser owns Org's syntax.** Repeaters (`+`, `++`, `.+`), warning
  periods (`-`, `--`), time spans, ranges with times and diary timestamps
  all need cases. A form it does not know stays as Org wrote it, muted. A
  future Org release can change the text.
- **The browser's locale data can change.** A new Chromium can write a
  locale differently, as en-AU's comma shows. The pinned test image keeps
  the baselines stable until it is bumped.
- **English words on other pages.** `Due`, `Scheduled`, `Closed` and the
  hidden `repeats every` are English beside dates in the reader's locale.
- **A coupling between features.** `filters.js` imports `timestamps.js`. If
  that import goes, a dropdown of dates matches no row.
- **Hover-only detail.** The brackets, the 24-hour time and the warning
  period are only in a `title`, which keyboard and touch readers cannot
  reach. Nothing they need is lost.
- **`:has()`.** The meta line's selector needs `:has()` (Chrome 105,
  Safari 15.4, Firefox 121). Only Chromium is tested.
- **Clock lines are half done.** They are muted and formatted, with no word
  or icon, and a running clock still shows Org's `nil`.
- **Tests change.** The labels and sort baselines change, and so does the
  labels feature screenshot. `tests/timestamps.spec.ts` needs checks for:
  the raw text, muted, with JS off; the formatted text in en-AU and one
  other locale; the hover title; an unchanged `datetime` and a date sort;
  a dropdown of formatted dates that still filters; no shifted day in a
  zone west of UTC; the meta line's words, icons, gap and wrapping; the
  hidden repeat text; a diary timestamp left alone; and no break inside a
  date.
- **The JS budget.** The change may need the budget raised to 7 KB (Q15).
- **Docs go stale.** Update these when the change lands: the theme design's
  Q3, which says timestamps are muted; the header of `org-labels.css`; the
  opening text of `samples/labels.org`, which says "timestamps are muted";
  and the README.

## Deferred

None. Two options were set aside, and each could return when its trigger
happens:

- **Relative time and overdue flags** (Decision 1, B to D), if pages are
  ever exported fresh each day, so that the TODO states stay current.
- **Clock lines in their own right** (Q1 D), if `github.setup` turns on
  `c:t`, or users ask for clock reports.

## Open threads

None.
