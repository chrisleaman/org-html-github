// Rules that the table features share (Routine choices, Q13). This module
// does nothing when it is imported: feature modules import what they need, so
// that no feature depends on another one running first.
//
// Every table that does not stay plain sorts (src/js/sort.js), and sortable
// treats each <th> in a <thead> as a sortable column header: a click on any
// of them sorts, and its accessibility add-on labels and focuses them all. A
// feature that adds cells to a <thead>, such as a filter row, must therefore:
//
// - make them <td> cells, never <th>;
// - add its rows after the header row, never before it, because sortable
//   reads the header row as tHead.children[0], and the sort indicator's CSS
//   styles only that row's cells.

/**
 * Whether a table stays plain, so that no table feature changes it: sorting,
 * the search box or the column filters. A table stays plain when it has no
 * header row, or when it is marked `#+ATTR_HTML: :class plain`. ox-html puts
 * the rows above a table's first horizontal rule in a <thead>, so a table
 * with no rule has none.
 */
export function isPlain(table) {
  return !table.tHead?.rows.length || table.classList.contains('plain');
}
