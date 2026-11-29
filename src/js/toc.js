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
// - A click on a link to a place in the page, and a #hash in the URL when the
//   page loads, mark the section of that place at once. The mark holds still
//   while the page scrolls there, smoothly or not, until scrollend fires. It
//   then stays until the page scrolls again, so a target that never reaches
//   the top keeps its mark.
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
  // scroll's end until the page scrolls again, 0 otherwise.
  let held = 0;

  const mark = (link) => {
    if (link === marked) return;
    marked?.removeAttribute('aria-current');
    marked = link;
    if (!link) return;
    link.setAttribute('aria-current', 'location');
    // Only the sidebar scrolls. The inline ToC is not a scroll container, so
    // a change to its scrollTop does nothing, and the page never moves.
    const sidebar = toc.getBoundingClientRect();
    const item = link.getBoundingClientRect();
    const top = Math.max(sidebar.top, 0);
    const bottom = Math.min(sidebar.bottom, innerHeight);
    if (item.top < top || item.bottom > bottom) toc.scrollTop += item.top - (top + bottom - item.height) / 2;
  };

  // Runs on a scroll, on a resize, and when the content changes height.
  const update = (event) => {
    if (held > (event?.type === 'scroll' ? 1 : 0) || headings.length === 0) return;
    held = 0;
    const height = innerHeight;
    const max = document.documentElement.scrollHeight - height;
    // A heading above the line has been scrolled past. Once the page is at
    // its bottom, the line must sit just below the last heading, so over the
    // last `travel` pixels of scroll it moves that far down the screen, or
    // over the whole page when the page is shorter.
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
    const target = document.getElementById(id);
    if (!target) return;
    held = 2;
    mark(linkFor(target));
  };

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (link && !event.defaultPrevented && !(event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) {
      hold(idOf(link.hash));
    }
  });
  if (location.hash) hold(idOf(location.hash));

  // Chrome scrolls to a #hash only once the page has loaded, so a scrollend
  // before then is not the end of that scroll. A browser without scrollend
  // lets go of the mark when the reader turns the wheel, touches the screen,
  // presses a key or a pointer button.
  addEventListener('scrollend', () => {
    if (document.readyState === 'complete') held = Math.min(held, 1);
  });
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown']) {
    addEventListener(type, () => (held = 0), { passive: true });
  }

  addEventListener('scroll', update, { passive: true });
  addEventListener('resize', update);
  new ResizeObserver(update).observe(content);
  update();
}
