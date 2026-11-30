// Code references (issue #15).
//
// A link to a labelled line of a source or example block, such as
// [[(read)]] for a line that ends in (ref:read), exports as
// <a class="coderef" href="#coderef-read"> with inline handlers that call
// Org's CodeHighlightOn and CodeHighlightOff. Those functions are in Org's
// own script, which github.setup leaves out (html-scripts:nil), so pointing
// at the link would throw a ReferenceError. This module removes the handlers
// and does their work itself: while the pointer is over a link, or the link
// has keyboard focus, the link and its line carry .code-highlighted, which
// src/css/org-coderefs.css colours. That CSS also lights the line that a
// followed link has made the page's target, with no JS.
//
// The line is found from the link's href attribute, as Org wrote it, so a
// label with a space in it, which Org allows, still names its line.

for (const link of document.querySelectorAll('.markdown-body a.coderef')) {
  link.removeAttribute('onmouseover');
  link.removeAttribute('onmouseout');
  const line = document.getElementById(link.getAttribute('href').slice('#'.length));
  if (!line) continue;

  let pointed = false;
  let focused = false;
  const show = () => {
    link.classList.toggle('code-highlighted', pointed || focused);
    line.classList.toggle('code-highlighted', pointed || focused);
  };
  link.addEventListener('mouseenter', () => { pointed = true; show(); });
  link.addEventListener('mouseleave', () => { pointed = false; show(); });
  // A click focuses a link too, but only keyboard focus lights it.
  link.addEventListener('focus', () => { focused = link.matches(':focus-visible'); show(); });
  link.addEventListener('blur', () => { focused = false; show(); });
}
