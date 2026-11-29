// Column filters (decision 6, and Routine choices, Q22 and Q26): a filter for
// each column of every table that has a search box, in a row under the
// header row. A Filters button beside the search box opens and closes the
// row.
//
// Each column gets one of two controls, chosen from its body cells:
//
// - A dropdown of the column's values, when it has 10 distinct non-empty
//   values or fewer, and no more values than half its rows. A row passes
//   while its cell is the value picked. The first choice, All, passes every
//   row.
// - A text box otherwise. A row passes while its cell holds what the reader
//   typed, as a substring, in any case. In a column where most non-empty
//   cells hold a number, the box also takes `>n`, `>=n`, `<n`, `<=n` and a
//   range, `n..m`, which includes both ends, tested against the first number
//   in each cell. Any other text is a substring.
//
// Each control sets its own row filter (src/js/lib/rows.js), so the filters
// combine with one another and with the search box, they stay applied when
// the table sorts and while the row is closed, and the search box's count
// says how many rows they leave. While the row is closed, the button says
// how many filters are active, such as `Filters (2)`.
//
// The button goes in the filters slot of the table's toolbar. The row goes
// after the header rows, with <td> cells, so that sortable treats neither it
// nor its controls as headers (src/js/lib/tables.js). Each control is named
// "Filter" and its column's header text.

import { setRowFilter } from './lib/rows.js';
import { bodyRows, isFilterable, plainText, toolbarSlot } from './lib/tables.js';

/** A column gets a dropdown when it has this many values or fewer, and no more than half as many as rows. */
const maxChoices = 10;

/**
 * A number, as a cell or a filter writes it:
 *
 * - digits, with a decimal part when they have one, or a decimal part alone,
 *   so that .5 is 0.5, unless a letter or another point comes right before
 *   its point, so that No.5 and ...5 hold 5, and 10...20 is no range;
 * - commas only before groups of exactly three digits, where they separate
 *   thousands, so that 1,200 is 1200 but 1,2000 holds 1;
 * - a sign, -, + or the Unicode minus sign, when no letter comes right before
 *   it, so that the ring SR-204 holds 204, not minus 204.
 */
const number = /(?:(?<!\p{L})[-+\u2212])?(?:\d+(?:,\d{3}(?!\d))*(?:\.\d+)?|(?<![\p{L}.])\.\d+)/u;
// A filter's text has no runs of spaces (plainText), so one space at most
// can sit inside a comparison or a range.
const comparison = new RegExp(`^([<>]=?) ?(${number.source})$`, 'u');
const range = new RegExp(`^(${number.source}) ?\\.\\. ?(${number.source})$`, 'u');

function toNumber(text) {
  return Number(text.replaceAll(',', '').replace('\u2212', '-'));
}

/** The first number in a text, or NaN when it holds none. */
function firstNumber(text) {
  const match = number.exec(text);
  return match ? toNumber(match[0]) : NaN;
}

/** The test of a number that a comparison or a range sets, or null for any other text. */
function numberTest(query) {
  const compare = comparison.exec(query);
  if (compare) {
    const limit = toNumber(compare[2]);
    return {
      '<': (value) => value < limit,
      '<=': (value) => value <= limit,
      '>': (value) => value > limit,
      '>=': (value) => value >= limit,
    }[compare[1]];
  }
  const ends = range.exec(query);
  if (!ends) return null;
  const [low, high] = [toNumber(ends[1]), toNumber(ends[2])].sort((a, b) => a - b);
  return (value) => value >= low && value <= high;
}

/**
 * The control for a column whose cells hold `texts`, and `test`, which takes
 * the control's value and returns the test of a cell's text that it sets.
 */
function columnFilter(texts) {
  const filled = texts.filter(Boolean);
  const values = [...new Set(filled)];
  if (values.length && values.length <= maxChoices && values.length <= texts.length / 2) {
    const control = document.createElement('select');
    values.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    control.append(new Option('All', ''), ...values.map((value) => new Option(value)));
    return { control, test: (value) => (text) => text === value };
  }
  const numeric = filled.filter((text) => !Number.isNaN(firstNumber(text))).length > filled.length / 2;
  const control = document.createElement('input');
  control.type = 'text';
  control.placeholder = numeric ? 'e.g. >100' : 'Filter';
  control.spellcheck = false;
  // The box takes the width of its column, and adds none of its own.
  control.size = 1;
  return {
    control,
    test: (query) => {
      const passes = numeric && numberTest(query);
      if (passes) return (text) => passes(firstNumber(text));
      const lower = query.toLowerCase();
      return (text) => text.toLowerCase().includes(lower);
    },
  };
}

let rowsMade = 0;

function addFilters(table) {
  const rows = bodyRows(table);
  const row = document.createElement('tr');
  row.className = 'table-filters';
  row.id = `table-filters-${++rowsMade}`;
  row.hidden = true;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'table-filters-button';
  button.setAttribute('aria-controls', row.id);

  const controls = [...table.tHead.rows[0].cells].map((header, column) => {
    const cellText = (tr) => plainText(tr.cells[column]?.textContent ?? '');
    const { control, test } = columnFilter(rows.map(cellText));
    control.setAttribute('aria-label', `Filter ${plainText(header.textContent) || `column ${column + 1}`}`);
    // Firefox puts back a control's value after a reload without firing
    // input, so a filter would show that no row filter applies.
    control.autocomplete = 'off';
    control.addEventListener('input', () => {
      const value = plainText(control.value);
      const passes = value && test(value);
      setRowFilter(table, `column ${column}`, passes ? (tr) => passes(cellText(tr)) : null);
      showButton();
    });
    const cell = document.createElement('td');
    cell.append(control);
    row.append(cell);
    return control;
  });

  function showButton() {
    const active = controls.filter((control) => plainText(control.value)).length;
    button.textContent = row.hidden && active ? `Filters (${active})` : 'Filters';
    button.setAttribute('aria-expanded', !row.hidden);
  }
  showButton();
  button.addEventListener('click', () => {
    row.hidden = !row.hidden;
    showButton();
  });

  table.tHead.append(row);
  toolbarSlot(table, 'filters').append(button);
}

for (const table of document.querySelectorAll('table')) {
  if (isFilterable(table)) addFilters(table);
}
