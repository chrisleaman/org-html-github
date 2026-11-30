// Priorities (docs/label-styles-design.md, Q2 and Q4).
//
// ox-html exports a priority cookie, [#A], as <span class="priority">[A]</span>,
// with no class for its level, so CSS alone cannot tell A from C. This module
// adds a class for the level, such as priority-A, and sets the text to the
// bare value, A. org-labels.css then colours A or 1 red, B or 2 yellow, and
// C or 3 grey, and any other value grey with no grade, because the export
// does not carry the file's #+PRIORITIES range. Without JS, the priority
// keeps Org's [A], in one colour.

for (const priority of document.querySelectorAll('.markdown-body span.priority')) {
  const value = /^\[(.+)\]$/.exec(priority.textContent.trim())?.[1];
  if (!value) continue;
  priority.classList.add(`priority-${value}`);
  priority.textContent = value;
}
