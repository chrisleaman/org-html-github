// The search box (Routine choices, Q13): a text field above each table with
// more than 10 body rows, or marked `filterable`, with an `n of m rows` count
// beside it.
//
// A row shows while one of its cells holds what the reader typed, as a
// substring, in any case. Runs of spaces count as one, and spaces at either
// end do not count. The search is one row filter (src/js/lib/rows.js), so it
// combines with the column filters, it stays applied when the table sorts,
// and a row group that it empties hides. The count says how many rows every
// filter together leaves showing. It is a live region, so a screen reader
// says it as it changes.
//
// The box and the count go in the search slot of the table's toolbar
// (src/js/lib/tables.js). The box's name starts with the words that it shows,
// "Search rows", and adds the table's caption, when it has one, so that two
// search boxes on a page have different names.

import { rowCount, setRowFilter } from './lib/rows.js';
import { isFilterable, toolbarSlot } from './lib/tables.js';

/** Text as the search compares it: lower case, with runs of spaces as one and none at either end. */
function normalise(text) {
  return text.replace(/\s+/g, ' ').trim().toLowerCase();
}

function addSearch(table) {
  const box = document.createElement('input');
  box.type = 'search';
  box.className = 'table-search';
  box.placeholder = 'Search rows';
  box.autocomplete = 'off';
  box.spellcheck = false;
  const caption = table.caption?.textContent.replace(/\s+/g, ' ').trim();
  box.setAttribute('aria-label', caption ? `${box.placeholder} of ${caption}` : box.placeholder);

  const count = document.createElement('span');
  count.className = 'table-count';
  count.setAttribute('role', 'status');
  const showCount = () => {
    const { shown, total } = rowCount(table);
    const text = `${shown} of ${total} rows`;
    // Writing the same count again, as after a sort, would make a screen
    // reader say it again.
    if (count.textContent !== text) count.textContent = text;
  };
  showCount();
  table.addEventListener('rows-filter', showCount);

  box.addEventListener('input', () => {
    const query = normalise(box.value);
    setRowFilter(table, 'search', query
      ? (row) => [...row.cells].some((cell) => normalise(cell.textContent).includes(query))
      : null);
  });

  toolbarSlot(table, 'search').append(box, count);
}

for (const table of document.querySelectorAll('table')) {
  if (isFilterable(table)) addSearch(table);
}
