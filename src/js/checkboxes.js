// Checkboxes (Routine choices, Q7).
//
// ox-html exports an Org checkbox item, `- [X] item`, as
// <li class="on"><code>[X]</code> item</li>, with class off and [&nbsp;] for
// an unchecked item, and class trans and [-] for a partly checked one. This
// module swaps each such <code> for the disabled checkbox of a GitHub
// task-list item: checked for on, indeterminate for trans. It adds
// task-list-item to the <li> and contains-task-list to its list, so that the
// upstream CSS styles the list as it ships. Without JS, the [X] text stays.
//
// Only a <code> that opens the item and holds its own mark is swapped, so a
// statistics cookie such as [2/3] stays as code.

// Each box is named as GitHub names its own, so that a screen reader says
// what the box means. GitHub has no partly checked box, so that name is the
// theme's own.
const states = {
  on: { mark: '[X]', label: 'Completed task' },
  off: { mark: '[ ]', label: 'Incomplete task' },
  trans: { mark: '[-]', label: 'Partly completed task' },
};

for (const item of document.querySelectorAll('.markdown-body li:is(.on, .off, .trans)')) {
  const state = Object.keys(states).find((name) => item.classList.contains(name));
  const code = item.firstChild;
  if (code?.nodeName !== 'CODE' || code.textContent.replace(/\u00a0/g, ' ') !== states[state].mark) continue;

  const box = document.createElement('input');
  box.type = 'checkbox';
  box.className = 'task-list-item-checkbox';
  box.disabled = true;
  box.defaultChecked = state === 'on';
  box.indeterminate = state === 'trans';
  box.setAttribute('aria-label', states[state].label);

  // An item of several paragraphs opens with a <p>. GitHub puts the checkbox
  // inside it, on the same line as the text.
  const rest = code.nextSibling;
  const paragraph = rest?.nodeType === Node.TEXT_NODE && !rest.data.trim() ? rest.nextSibling : rest;
  code.remove();
  if (paragraph?.nodeName === 'P') paragraph.prepend(box);
  else item.prepend(box);

  item.classList.add('task-list-item');
  item.parentElement.classList.add('contains-task-list');
}
