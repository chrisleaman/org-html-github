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
//
// A feature that adds controls above a table, such as the search box or the
// Filters button, puts them in its own slot in the table's toolbar. The
// slots keep a fixed order, so the controls show, take focus and are read in
// the same order whichever feature runs first.

/** A table gets the search box and the column filters when it has more body rows than this. */
const longTable = 10;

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

/** Every body row of a table, in every row group. */
export function bodyRows(table) {
  return [...table.tBodies].flatMap((body) => [...body.rows]);
}

/**
 * Text as the table features read it, from a cell, a caption or what a
 * reader typed: runs of white space count as one space, and none at either
 * end.
 */
export function plainText(text) {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Whether a table gets the search box and the column filters: a table that
 * does not stay plain, with more than 10 body rows, or one marked
 * `#+ATTR_HTML: :class filterable`.
 */
export function isFilterable(table) {
  return !isPlain(table) && (table.classList.contains('filterable') || bodyRows(table).length > longTable);
}

/**
 * The slots of a table's toolbar, in the order that they show, take focus
 * and are read: the search box, the Filters button right beside it (Routine
 * choices, Q22), then the count of the rows that show.
 */
const toolbarSlots = ['search', 'filters', 'count'];

/**
 * The slot called `name` in the toolbar right before a table, made the first
 * time a feature asks for it, with the toolbar, <div class="table-tools">, if
 * that is new too. The toolbar sits outside the table, so sortable never sees
 * it. Each slot is a <div data-slot="name"> that takes no box of its own, so
 * the controls in every slot share the toolbar's one row.
 */
export function toolbarSlot(table, name) {
  const index = toolbarSlots.indexOf(name);
  if (index < 0) throw new Error(`A table's toolbar has no slot called ${name}`);
  let tools = table.previousElementSibling;
  if (!tools?.classList.contains('table-tools')) {
    tools = document.createElement('div');
    tools.className = 'table-tools';
    table.before(tools);
  }
  let slot = [...tools.children].find((child) => child.dataset.slot === name);
  if (!slot) {
    slot = document.createElement('div');
    slot.dataset.slot = name;
    // Before the first slot that comes later in the list, or last.
    tools.insertBefore(slot, [...tools.children].find((child) => toolbarSlots.indexOf(child.dataset.slot) > index) ?? null);
  }
  return slot;
}
