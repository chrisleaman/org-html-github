// The section highlight in the sidebar ToC (decisions 5 and 8).
//
// The script marks the ToC link of the section on screen with
// aria-current="location", and org-toc.css highlights that link and its
// parents' links in the sidebar. When the marked link is outside the part of
// the sidebar on screen, the sidebar scrolls to bring it to the middle.
// Without JS, the ToC is plain links.
//
// It drives ox-html's own ToC, found by its place as org-toc.css finds it:
// the first <nav role="doc-toc"> directly in the content. Org can give that
// ToC an id other than table-of-contents.
//
// Which section is on screen:
//
// - It is the section of the first heading in the upper quarter of the
//   screen, or else of the last heading above the screen. Every heading on
//   the page counts, and it marks the link of its nearest section that the
//   ToC lists: a heading deeper than toc:3 marks its listed ancestor's link,
//   and the footnotes, in no listed section, mark no link.
// - The last sections of a page never reach the top of the screen. Over the
//   last stretch of the page, the line that counts as the top of the screen
//   moves down it, so that each of them, and then the footnotes, gets its
//   turn before the page reaches its bottom.
// - A click on a link to a place in the page, Back or Forward to a #hash,
//   and a #hash in the URL when the page loads, mark the section of that
//   place at once. The mark holds still while the page scrolls there,
//   smoothly or not, until scrollend fires. It then stays until the page
//   scrolls away from that place, so a place that never reaches the top
//   keeps its mark, and content that changes height does not move it. A
//   reload, or a return to the page from another page, puts back the old
//   scroll position instead, so there the #hash does not count.
// - Images that load and tables that filter move the sections without a
//   scroll, so a change in the height of the content counts as a scroll.

const toc = document.querySelector('.markdown-body > nav[role="doc-toc"]:first-of-type');

if (toc) {
  const content = toc.parentElement;
  const sectionSelector = '[id^="outline-container-"]';
  // A heading that a link scrolled to the top of the screen, or one a few
  // pixels past it, still counts as on screen.
  const slack = 8;

  // The id that a #hash names. A link's hash is percent-encoded.
  const idOf = (hash) => {
    try {
      return decodeURIComponent(hash.slice(1));
    } catch {
      return hash.slice(1);
    }
  };

  const links = new Map([...toc.querySelectorAll('a[href^="#"]')].map((link) => [idOf(link.hash), link]));

  // The ToC link for an element: that of its section, or of the section's
  // nearest ancestor that the ToC lists. Null outside every listed section.
  // ox-html gives a section's container the id outline-container-<heading id>.
  const linkFor = (element) => {
    for (let section = element.closest(sectionSelector); section; section = section.parentElement.closest(sectionSelector)) {
      const link = links.get(section.id.slice('outline-container-'.length));
      if (link) return link;
    }
    return null;
  };

  // Each section's heading, and the footnotes' heading, with the link it marks.
  const headings = [...content.querySelectorAll(`${sectionSelector}, #footnotes`)].map((section) => [
    section.firstElementChild,
    linkFor(section),
  ]);

  let marked = null;
  // 2 while the mark holds through the scroll to a link or #hash, 1 from that
  // scroll's end until the page scrolls away from the place, 0 otherwise.
  let held = 0;
  // The place that a link or #hash went to.
  let target = null;
  // True while the mark holds the #hash that the page loaded with, until the
  // page's load event.
  let loading = false;

  // Whether the place is where the scroll to it put it: at the top of the
  // screen, or below the top with the page at its bottom.
  const landed = () => {
    const { top } = target.getBoundingClientRect();
    return Math.abs(top) <= slack || (top > 0 && scrollY >= document.documentElement.scrollHeight - innerHeight - 1);
  };

  // Scrolls the sidebar to bring the link to its middle, when the link is
  // outside the part of the sidebar on screen. Only the sidebar scrolls: the
  // inline ToC is not a scroll container, so a change to its scrollTop does
  // nothing, and the page never moves.
  const reveal = (link) => {
    if (!link) return;
    const sidebar = toc.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    const top = Math.max(sidebar.top, 0);
    const bottom = Math.min(sidebar.bottom, innerHeight);
    if (item.top < top || item.bottom > bottom) toc.scrollTop += item.top - (top + bottom - item.height) / 2;
  };

  const mark = (link) => {
    if (link === marked) return;
    marked?.removeAttribute('aria-current');
    marked = link;
    link?.setAttribute('aria-current', 'location');
    reveal(link);
  };

  // Runs on a scroll, on a resize, and when the content changes height. Once
  // the scroll to a place has ended, only a scroll that takes the place away
  // from where it landed lets go of the mark. A browser can send the scroll
  // event of its own scroll to a #hash after that scroll has ended.
  const update = (event) => {
    if (held === 2 || (held === 1 && (event?.type !== 'scroll' || landed())) || headings.length === 0) return;
    held = 0;
    const height = innerHeight;
    const max = document.documentElement.scrollHeight - height;
    // A heading above the line has been scrolled past. Once the page is at
    // its bottom, the line must sit just below the last heading, so over the
    // last `travel` pixels of scroll it moves that far down the screen, or
    // over the whole page when the page is shorter. A page no taller than
    // the window (max is 0) never scrolls, so the line stays at the top and
    // its last sections are never marked, as expected.
    const travel = headings.at(-1)[0].getBoundingClientRect().top + scrollY - max + 2 * slack;
    const stretch = Math.min(travel, max);
    const line = (stretch > 0 ? travel * Math.max(0, 1 - (max - scrollY) / stretch) : 0) - slack;
    const quarter = Math.min(height, line + height / 4);
    let current = null;
    for (const [heading, link] of headings) {
      const { top } = heading.getBoundingClientRect();
      if (top >= quarter) break;
      current = link;
      if (top >= line) break;
    }
    mark(current);
  };

  const hold = (id) => {
    const place = document.getElementById(id);
    if (!place) return;
    target = place;
    held = 2;
    mark(linkFor(place));
  };

  // The id that the last click held, until its hashchange.
  let clicked = null;

  // A link in inline SVG is an SVGAElement, which has no hash: leave it be.
  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link instanceof HTMLAnchorElement && !event.defaultPrevented && !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) {
      loading = false;
      clicked = idOf(link.hash);
      hold(clicked);
    }
  });

  // Back or Forward to a #hash in the page. A click's own hashchange can come
  // after its scroll has ended, so it must not hold the mark again.
  addEventListener('hashchange', () => {
    const id = idOf(location.hash);
    if (id !== clicked) {
      loading = false;
      hold(id);
    }
    clicked = null;
  });

  // On a reload, or Back or Forward to the page from another one, the browser
  // puts back the scroll position the page had, not the #hash's, so only the
  // scroll position counts.
  const navigation = performance.getEntriesByType('navigation')[0];
  if (location.hash && !['reload', 'back_forward'].includes(navigation?.type)) {
    hold(idOf(location.hash));
    loading = document.readyState !== 'complete';
  }
  // Chrome can scroll to the #hash that a page loads with again as the page
  // loads, so a scrollend before the load event is not the end of that
  // scroll. If the place has landed by the load event, its scroll has ended,
  // even when its scrollend came too early to count. A browser without
  // scrollend lets go of the mark when the reader turns the wheel, touches
  // the screen, presses a key or a pointer button.
  addEventListener('load', () => {
    if (loading && held === 2 && landed()) held = 1;
    loading = false;
  });
  addEventListener('scrollend', () => {
    if (!loading) held = Math.min(held, 1);
  });
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    addEventListener(type, () => (held = 0), { passive: true });
  }

  addEventListener('scroll', update, { passive: true });
  // A resize can turn the inline ToC into the sidebar with the same link
  // marked, so the sidebar shows that link again.
  addEventListener('resize', (event) => {
    update(event);
    reveal(marked);
  });
  new ResizeObserver(update).observe(content);
  update();
}
