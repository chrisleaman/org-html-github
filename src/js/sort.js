// Sorting tables (decision 9): a click on a header cell sorts the table by
// that column, and a second click reverses the order.
//
// sortable (npm sortable-tablesort) does the sorting for every table with the
// `sortable` class. This module gives that class to each table that does not
// stay plain, with `asc`, so that the first click sorts in ascending order.
// sortable's accessibility add-on then puts each header cell in the tab order,
// labels it with what a click will do, and sorts on Enter. This module sorts
// on Space too.
//
// sortable sorts the rows of each <tbody> on their own, so the row groups of
// an Org table stay intact. It replaces each <tbody> with a sorted copy, and
// fires `sort-start` and `sort-end` on the table, so a feature that keeps
// state about the rows must read `table.tBodies` again after a sort.

import { enhanceSortableAccessibility } from 'sortable-tablesort/dist/esm/enhanceSortableAccessibility.js';
import { sortableEventListener } from 'sortable-tablesort/dist/esm/sortableEventListener.js';
import { isPlain } from './lib/tables.js';

/**
 * Sorts on Space, as Space presses a button, where the page would otherwise
 * scroll. A held key sorts once.
 */
function sortOnSpace(event) {
  if (event.key !== ' ' || event.target.tagName !== 'TH') return;
  event.preventDefault();
  if (!event.repeat) event.target.click();
}

const tables = [...document.querySelectorAll('table')].filter((table) => !isPlain(table));
for (const table of tables) {
  table.classList.add('sortable', 'asc');
  table.tHead.addEventListener('keydown', sortOnSpace);
  // ox-html exports an Org timestamp as a <time datetime="2026-03-11"> in a
  // wrapper <span>. sortable reads a cell's text, where every inactive [...]
  // timestamp sorts before every active <...> one, but it prefers a cell's
  // data-sort. A cell that holds a timestamp sorts by its first one's date.
  for (const time of table.querySelectorAll('tbody time')) {
    time.closest('td, th').dataset.sort ??= time.dateTime;
  }
}

// The add-on's own entry point waits for DOMContentLoaded. Calling it here
// instead does not depend on when the script loads.
enhanceSortableAccessibility(tables);
document.addEventListener('click', sortableEventListener);
