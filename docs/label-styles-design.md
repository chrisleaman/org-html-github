# org-html-github: label styles

This document changes how the theme draws **labels**: the TODO keywords,
priorities and tags that ox-html puts in a headline. Today every label is
the same 12px tinted pill, and only its colour tells the kinds apart. After
this change the TODO keyword is a solid **state badge** with GitHub's icon,
like the Open and Closed badges on a GitHub issue page. The priority and
tags step back to quieter pills. JS grades the priority by level and drops
its brackets, and CSS alone stays a readable fallback. In the sidebar ToC,
an entry shows only a state icon before its title. The prototype at
[label-styles-visual.html](label-styles-visual.html) shows the decided
design, with a switch back to today's look, a JS-off switch, light and dark
mode, and a 390px width.

This document records the decisions from a design interview held on
2026-11-30. It builds on [the theme's design](org-html-github-design.md) and
changes that document's routine choice Q3, which made labels CSS only.
Anyone with these two files should be able to build the change.

## Terms

| Term | Definition | Avoid |
|:--|:--|:--|
| **label** | Any of the three markers ox-html puts in a headline: a TODO keyword, a priority or a tag. | badge, chip |
| **TODO keyword** | The state word at the start of a headline. An **open keyword** sits before the `\|` in `#+TODO` and has the class `todo`. A **done keyword** sits after it and has the class `done`. | status, state label |
| **priority** | The `[#A]` cookie, exported as `<span class="priority">[A]</span>`. | importance, rank |
| **tag** | A `:name:` at the end of a headline, exported as `<span class="tag"><span class="name">name</span></span>`. | topic, category |
| **state badge** | GitHub's solid Open or Closed badge on an issue or pull request page: white text and an icon on a solid colour. | status pill |

## Why

The user was "not entirely happy with how todo labels, tags, priorities
appear", and asked for alternative styles to consider.

Today's labels have these problems:

- **No hierarchy.** The keyword, the priority and each tag are the same pill
  at the same weight. They compete with the heading's title and with each
  other, and only their colour tells them apart.
- **Brackets.** The priority shows Org's brackets inside a pill: `[A]`.
- **Every priority looks the same.** CSS cannot read the letter, so A, B and
  C share one yellow.
- **A cluttered ToC.** The sidebar ToC is about 220px wide and repeats every
  label, so the first entry of the labels sample wraps over three lines.
- **A cancelled task looks completed.** `CANCELLED` is a done keyword, so it
  is the same purple as `DONE`.

## Locked decisions

### 1. JS enhances labels, and CSS stays the fallback (Q2)

The theme's JS reads each priority's level and adds a class for it, and it
removes the priority's brackets. With no JS, every label still looks as
CSS alone draws it: the priority shows `[A]` in one colour. This is the
pattern the checkboxes already use, which keep their `[X]` text without JS.

This reverses the theme design's routine choice Q3, which says labels are
"CSS only". Update that line when this change lands.

CSS cannot read a label's text, and ox-html gives a priority no class for
its level. So without JS the theme cannot colour A, B and C differently,
cannot reliably drop the brackets, and cannot give a tag a colour from its
name.

| Option | GitHub look | Readability | Accessibility | Robustness |
|:--|:--|:--|:--|:--|
| A. CSS only, as Q3 decided | mixed | mixed | good | good |
| **B. JS enhances, CSS is the fallback** | good | good | good | mixed |
| C. JS draws the labels | good | good | poor | poor |

B is the only option that can grade priorities by level, and it keeps the
page readable without JS. Its weakest axis is robustness:

- Labels get a second code path, so the tests must cover labels with JS on
  and with JS off.
- `github.js` loads with `defer`, so a heading can show `[A]` for a moment
  before the script runs.
- It spends part of the JS size budget. `dist/github.js` is 4,874 bytes
  gzipped against a 6 KB budget, which leaves about 1.2 KB.

The rejected options lost for these reasons:

- **A, CSS only,** keeps every priority the same colour and keeps the
  brackets. A monospace clipping trick can hide the brackets of a
  one-character priority, but not of a two-digit one such as `[10]`.
- **C, JS draws the labels,** leaves the labels as unstyled text when JS is
  off or fails. That breaks the rule that every page reads well without JS.

## Routine choices

- **Q1, overall direction: a state badge plus quiet labels.** The TODO
  keyword becomes GitHub's solid state badge. The priority and tags become
  quieter pills (Q9). The badge has white text and an icon on a solid fill.
  The fill uses the upstream `--borderColor-*-emphasis` variables, because
  upstream has no `--bgColor-*-emphasis`. The badge has three looks:
  - an **open keyword** (class `todo`): green fill
    (`--borderColor-success-emphasis`), GitHub's issue-opened octicon (a
    circle with a dot);
  - a **done keyword** (class `done`): purple fill
    (`--borderColor-done-emphasis`), GitHub's issue-closed octicon (a circle
    with a check);
  - a **cancelled keyword** (Q7): grey fill, GitHub's skip octicon (a
    circle with a slash).

  The icons are CSS only, as SVG masks or backgrounds in the stylesheet, so
  the badge needs no JS. Other directions were rejected for these reasons:
  refined pills (A) and outlined labels (D) keep every label at the same
  weight, and plain text (C) stops looking like GitHub.
- **Q3, tag position: inline after the title, as today.** This matches the
  labels after an issue's title in GitHub's issue list. A tag column at the
  right edge was rejected, because a long title wraps around floated tags
  and the 390px layout needs its own rule. Tags on a line of their own were
  rejected too.
- **Q4, priority display: the letter, graded by colour.** With JS on, the
  priority shows its letter without brackets, in a tinted pill whose colour
  says its level:
  - `A` or `1`: red (`--fgColor-danger`);
  - `B` or `2`: yellow (`--fgColor-attention`);
  - `C` or `3`: grey (`--fgColor-muted`);
  - any other value: neutral, with its letter shown and no grade.

  The export does not carry the file's `#+PRIORITIES:` range, so the script
  assumes Org's default range, A to C. JS adds a class for the level (for
  example `priority-A`) and sets the text to the letter. With JS off, the
  priority stays `[A]` in today's single colour. Words (High, Medium, Low)
  were rejected because they are wrong for any custom range. Signal bars
  were rejected because GitHub does not use them. Keeping the brackets with
  a graded colour was rejected too.
- **Q5, tag colours: one default colour, and a documented hook.** Every tag
  has the same default colour (grey, Q9). The README documents the one line
  of CSS that colours a tag by its class, put in through `#+HTML_HEAD`:

  ```org
  #+HTML_HEAD: <style>.tag .safety { --org-label: var(--fgColor-danger) }</style>
  ```

  ox-html already gives each tag's span a class named after the tag. The
  `--org-label` variable already drives the fill, the border and the text.
  For the author's line to win, the theme must set its default tag colour
  inside `:where()` (see Verified facts). A colour picked by JS from the
  tag's name was rejected for these reasons: six colours mean two tags often
  share one, a tag that hashes to red looks urgent for no reason, and each
  colour needs its contrast tested in both modes.
- **Q6, the sidebar ToC: a state icon only.** Each ToC entry shows only the
  state icon (open, done or cancelled) before its title. The priority and
  tags are hidden in the ToC. The keyword's text is hidden visually but
  stays for screen readers. It must use a visually hidden (clip) style, not
  `display: none`. The same rule applies to the inline ToC on a narrow
  screen. The other options were rejected: labels as in the headings (the
  cause of today's clutter), keyword and priority only, and no labels at all
  (this loses the state, which is the reason labels are in the ToC).
- **Q7, named keywords: GitHub's third state only.** `CANCELLED` and
  `CANCELED` show grey with the skip icon, as an issue closed as not
  planned. ox-html gives each keyword its own class, for example
  `<span class="done CANCELLED">`, so CSS selects these by name. Every other
  keyword is open or done by its side of the `|`, so `NEXT` looks like
  `TODO`. Two states only was rejected, because a cancelled task would look
  completed. A longer list (`WAITING`, `HOLD`, `NEXT`, `STARTED`, `DOING`)
  was rejected, because its extra states and colours are the theme's own
  invention and the list of spellings never ends.
- **Q8, badge size: two sizes.** In h1 to h3, the keyword uses GitHub's
  small state badge: 12px text, about 24px tall. In h4 to h6, it uses a
  compact badge: 12px text on an 18px line, the size of today's labels. With
  these sizes, no heading line gets taller because of its keyword. One size
  everywhere was rejected, because a 24px badge makes an h5 or h6 line
  (about 17px) about 7px taller. A size that scales with the heading in `em`
  was rejected, because GitHub never scales its badges with the text around
  them.
- **Q9, priority and tag weight: tinted pills, grey tags.** The priority and
  tags keep today's tinted pill (fill at 15%, border at 40%, text at 80% of
  the colour plus 20% of `--fgColor-default`). A tag's default colour
  changes from blue (`--fgColor-accent`) to grey (`--fgColor-muted`). The
  priority keeps its graded colour (Q4). The contrast tests that already
  exist for the pill still apply. The other options were rejected: blue
  tags as today, outlined pills (coloured text on the bare page needs a new
  contrast check for every grade, and yellow on white is close to 4.5:1),
  and plain text (this breaks the Q5 hook, which colours a pill).
- **Q10, keyword case: as typed.** The badge shows the keyword exactly as
  the author wrote it: `TODO`, `NEXT`, `DONE`, `CANCELLED`. Sentence case
  (`Todo`) looks more like GitHub, but it changes the author's text and gets
  acronyms wrong. Small capitals were rejected too.

## Verified facts

- **ox-html's markup** (from the exported `out/local/labels.html`):

  ```html
  <h2 id="…"><span class="todo TODO">TODO</span> <span class="priority">[A]</span> Replace the handrail on the north span&nbsp;&nbsp;&nbsp<span class="tag"><span class="safety">safety</span>&nbsp;<span class="steel">steel</span></span></h2>
  <h2 id="…"><span class="done CANCELLED">CANCELLED</span> <span class="priority">[C]</span> Move the bench to the east landing</h2>
  ```

  The ToC entries repeat the same spans inside their `<a>`. A keyword's span
  has its own word as a second class. A priority's span has no class for
  its level.
- **The export does not carry `#+TODO` or `#+PRIORITIES`.** The theme cannot
  learn a page's own keywords or its priority range.
- **Upstream colour variables.** github-markdown-css 5.9.0 defines only
  these: `--fgColor-{default, muted, accent, success, attention, danger,
  done}`, `--bgColor-{default, muted, neutral-muted, attention-muted}` and
  `--borderColor-{default, muted, neutral-muted, accent-emphasis,
  success-emphasis, attention-emphasis, danger-emphasis, done-emphasis}`.
  The solid badge fills use the `--borderColor-*-emphasis` values.
- **Size budgets.** On 2026-11-30, `dist/github.css` is 8,872 bytes gzipped
  against 12 KB, and `dist/github.js` is 4,874 bytes gzipped against 6 KB.
- **`github.js` loads with `defer`**, from the setup file's `#+HTML_HEAD`.
- **The tag hook needs `:where()`.** An author's `.tag .safety { --org-label: … }`
  loses to the theme's `.markdown-body span.tag > span`, which is more
  specific, so the tag keeps the theme's colour. The prototype found this:
  its "Current" view leaves `safety` blue. The theme must set the default
  tag colour in a `:where()` selector, with no specificity, so that any
  author selector wins.
- **Heading lines.** An h2 has 24px text on a 30px line, and an h6 has
  13.6px text on a line of about 17px.
- **Today's tests.** `tests/labels.spec.ts` runs with JS off and checks each
  label's upstream colour and its text contrast (4.5:1) against its fill.

## Risks

- **A flash of `[A]`.** The deferred script grades the priorities after the
  first paint, so a slow page shows `[A]` in yellow for a moment.
- **The default range is an assumption.** A file with `#+PRIORITIES: A E C`
  shows D and E as neutral, and a numeric range above 3 is neutral
  everywhere above 3.
- **Two states plus one.** `NEXT`, `WAITING` and other custom keywords look
  like `TODO` or `DONE`. Only `CANCELLED` and `CANCELED` are named.
- **White on a solid fill in dark mode.** White text on each
  `--borderColor-*-emphasis` fill must pass 4.5:1 in light and dark mode.
  The tests must check this, as they check the pills today.
- **Tests change.** Every labels screenshot baseline changes, and so do the
  baselines of other pages with TODO headings. `tests/labels.spec.ts` needs
  new checks: the badge contrast; the graded priority with JS on and `[A]`
  with JS off; grey tags; the author hook winning; the ToC icon with its
  visually hidden text.
- **CSS size.** The three icons, inlined as SVG, add to `dist/github.css`.
  They should fit the 3 KB of headroom, but the build's budget check
  decides.
- **The theme design goes stale.** `docs/org-html-github-design.md` still
  says labels are CSS only and look like rounded issue labels. Update its
  Q3 when this change lands.

## Decided while building

The change was built on 2026-11-30. Two facts the interview did not cover
needed a choice:

- **Upstream has no white.** In dark mode the lightest upstream colour,
  `--fgColor-default` (`#f0f6fc`), is 4.26:1 on
  `--borderColor-success-emphasis` (`#238636`), under the 4.5:1 that the
  badge's 12px text needs. White is 4.64:1. GitHub's own
  `--fgColor-onEmphasis` is white in both modes, so the Org layer sets
  `--org-fgColor-onEmphasis: #ffffff` on the content, and
  `tests/colours.spec.ts` allows that one declaration by name. Darker dark
  fills with no literal colour were rejected, because the fills would drift
  from GitHub's.
- **Upstream has no neutral emphasis grey.** GitHub fills a badge for an
  issue closed as not planned with `--bgColor-neutral-emphasis`. In light
  mode `--fgColor-muted` is the same colour, `#59636e`. In dark mode
  `--fgColor-muted` is too light for white text, so the fill is an even mix
  of `--fgColor-muted` and `--borderColor-default`, which comes within a few
  levels of GitHub's `#656c76`.

The JS size fact above was stale by the time of the build: `dist/github.js`
was 5,011 bytes gzipped before the change and 5,068 after it.

## Deferred

None.

## Open threads

None.
