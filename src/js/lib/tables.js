// Rules that the table features share (Routine choices, Q13). This module
// does nothing when it is imported: feature modules import what they need, so
// that no feature depends on another one running first.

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
