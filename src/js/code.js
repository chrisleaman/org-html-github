// Code blocks (decision 7 and Routine choices, Q3).
//
// Inline colours. An Emacs without the htmlize setting that the README asks
// for exports source blocks whose spans carry inline styles in the colours
// of its own theme, which can clash with the page. This module removes every
// inline style inside source blocks, so they show as plain code. With the
// setting, the spans carry classes instead, which src/css/org-syntax.css
// colours, and there is nothing to remove.
//
// Chrome. Each source block's <pre class="src src-LANG"> moves into a frame,
// <div class="code-frame">, with a toolbar: the language, from the src-LANG
// class, and a button that copies the block's code with the Clipboard API.
// The toolbar comes before the <pre>, so that a screen reader names the
// language before it reads the code. src/css/org-code.css places the toolbar
// at the frame's top right and shows it on hover and on focus.
//
// The Clipboard API exists only in a secure context, such as a page opened
// from a file or served over HTTPS. Elsewhere the button is left out.

const icon = (shapes) => '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor"'
  + ` stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${shapes}</svg>`;
const copyIcon = icon('<rect x="5.75" y="5.75" width="7.5" height="7.5" rx="1.5"/><path d="M2.75 10.25v-6a1.5 1.5 0 0 1 1.5-1.5h6"/>');
const copiedIcon = icon('<path d="M3 8.5l3.25 3.25L13 5"/>');

/** How long the button shows that it copied, in milliseconds. */
const copiedFor = 2000;

for (const element of document.querySelectorAll('.markdown-body .src [style]')) {
  element.removeAttribute('style');
}

/** The language that a block names after #+begin_src, or '' when it names none, for which ox-html writes src-nil. */
function language(pre) {
  const name = [...pre.classList].find((token) => token.startsWith('src-'))?.slice('src-'.length);
  return name && name !== 'nil' ? name : '';
}

/** The code that a block shows, without its line numbers or the newline that ends it. */
function code(pre) {
  const copy = pre.cloneNode(true);
  for (const number of copy.querySelectorAll('.linenr')) number.remove();
  return copy.textContent.replace(/\n$/, '');
}

function copyButton(pre) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'code-copy';
  let timer;
  const show = (copied) => {
    button.innerHTML = copied ? copiedIcon : copyIcon;
    button.classList.toggle('copied', copied);
    button.setAttribute('aria-label', copied ? 'Copied' : 'Copy code');
  };
  show(false);
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code(pre));
    } catch {
      return;
    }
    show(true);
    clearTimeout(timer);
    timer = setTimeout(() => show(false), copiedFor);
  });
  return button;
}

const canCopy = Boolean(navigator.clipboard?.writeText);

for (const pre of document.querySelectorAll('.markdown-body pre.src')) {
  const toolbar = document.createElement('div');
  toolbar.className = 'code-toolbar';
  const name = language(pre);
  if (name) {
    const label = document.createElement('span');
    label.className = 'code-language';
    label.textContent = name;
    toolbar.append(label);
  }
  if (canCopy) toolbar.append(copyButton(pre));
  if (toolbar.childElementCount === 0) continue;

  const frame = document.createElement('div');
  frame.className = 'code-frame';
  pre.replaceWith(frame);
  frame.append(toolbar, pre);
}
