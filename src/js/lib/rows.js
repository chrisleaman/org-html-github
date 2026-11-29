// Which body rows of a table show (Routine choices, Q13, and decision 6).
// This module does nothing when it is imported.
//
// Each feature that hides rows, such as the search box or a column filter,
// sets one named row filter on a table: a test that a row passes or fails. A
// row shows only when it passes every filter on its table, and a row group,
// one <tbody>, hides when none of its rows show. The features never hide rows
// themselves, so no feature undoes another's work, and none depends on
// running before or after another.
//
// After the rows change, the table fires `rows-filter`, so that a feature can
// show what changed, such as the search box's count.
//
// sortable replaces each <tbody> with a sorted copy (src/js/sort.js), so
// this module reads `table.tBodies` again each time, and applies the filters
// again after every sort.

import { bodyRows } from './tables.js';

const filtersByTable = new WeakMap();

/** How many body rows of a table show, and how many it has. */
export function rowCount(table) {
  const rows = bodyRows(table);
  return { shown: rows.filter((row) => !row.hidden).length, total: rows.length };
}

function applyFilters(table) {
  const tests = [...filtersByTable.get(table).values()];
  for (const body of table.tBodies) {
    for (const row of body.rows) row.hidden = !tests.every((test) => test(row));
    body.hidden = [...body.rows].every((row) => row.hidden);
  }
  table.dispatchEvent(new Event('rows-filter'));
}

/**
 * Sets the row filter called `name` on a table, replacing the one before, and
 * shows only the rows that pass every filter. `test` takes a <tr> and returns
 * whether it passes. Pass null to take the filter off.
 */
export function setRowFilter(table, name, test) {
  let filters = filtersByTable.get(table);
  if (!filters) {
    filters = new Map();
    filtersByTable.set(table, filters);
    table.addEventListener('sort-end', () => applyFilters(table));
  }
  if (test) filters.set(name, test);
  else filters.delete(name);
  applyFilters(table);
}
