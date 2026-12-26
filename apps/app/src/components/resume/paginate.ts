// Pages: nothing on a resume is cut in half by a page end. After each draw, `paginate` pushes any heading,
// job or line that would cross the end of a page to the top of the next one, and makes the sheet a whole
// number of pages tall. The printed copy is laid out the same way, so the page on screen is what prints.

/** `over` is how far the words run past the end of the first page, in CSS pixels at full size: 0 when they fit. */
export type Measure = { pages: number; over: number };

const MM = 96 / 25.4;

/** Pushes whatever would cross a page end onto the next page. Answers how many pages the sheet now has. */
export function paginate(root: HTMLElement, pageMm: number, marginMm: number): Measure {
  const H = pageMm * MM, margin = marginMm * MM;
  root.style.height = '';
  root.querySelectorAll<HTMLElement>('[data-pushed]').forEach((el) => { el.style.marginTop = ''; el.removeAttribute('data-pushed'); });
  // Between two contact details stands a small line, but not at the end of a row of them.
  root.querySelectorAll<HTMLElement>('.rz-contact > li').forEach((li) => { const next = li.nextElementSibling as HTMLElement | null; li.classList.toggle('is-end', !!next && next.offsetTop > li.offsetTop + 2); });
  const box = root.getBoundingClientRect();
  const scale = root.offsetWidth ? box.width / root.offsetWidth || 1 : 1;
  const top = (el: Element) => (el.getBoundingClientRect().top - root.getBoundingClientRect().top) / scale;
  const bottom = (el: Element) => (el.getBoundingClientRect().bottom - root.getBoundingClientRect().top) / scale;
  const head = root.querySelector('[data-head]');
  let natural = head ? bottom(head) : 0;
  root.querySelectorAll<HTMLElement>('[data-keep]').forEach((el) => { natural = Math.max(natural, bottom(el)); });
  let lowest = 0;
  root.querySelectorAll<HTMLElement>('[data-flow]').forEach((flow) => {
    const blocks = Array.from(flow.querySelectorAll<HTMLElement>('[data-keep]'));
    for (let i = 0; i < blocks.length; i++) {
      const el = blocks[i], t = top(el), b = bottom(el);
      const page = Math.floor((t + 0.5) / H);
      const limit = (page + 1) * H - margin;
      if (b > limit + 0.5 && b - t < H - 2 * margin) {
        // A heading goes with what follows it: push the heading, not the line under it.
        let j = i;
        while (j > 0 && blocks[j - 1].dataset.keep === 'next' && !blocks[j - 1].hasAttribute('data-pushed') && !blocks[j - 1].closest('[data-pushed]') && Math.floor((top(blocks[j - 1]) + 0.5) / H) === page) j--;
        const first = blocks[j];
        // When it is the first thing in its section, the whole section goes: its box, and a heading that stands beside it.
        // When it is the first thing in a job, the whole job goes, with the line some templates draw above it.
        const box = [first.closest<HTMLElement>('.rz-sec'), first.closest<HTMLElement>('.rz-item')].find((x) => x && flow.contains(x) && x.querySelector('[data-keep]') === first);
        const moved = box ?? first;
        const own = parseFloat(getComputedStyle(moved).marginTop) || 0;
        // On paper the page is ended here for real, and a margin after that end is kept (see "Printing" in resume.css).
        moved.style.setProperty('--rz-from-top', `${margin - (top(first) - top(moved))}px`);
        moved.style.marginTop = `${own + (page + 1) * H + margin - top(first)}px`;
        moved.setAttribute('data-pushed', '');
      }
      lowest = Math.max(lowest, bottom(el));
    }
  });
  if (head) lowest = Math.max(lowest, bottom(head));
  const pages = Math.max(1, Math.ceil((lowest - 1) / H));
  root.style.height = `${pages * pageMm}mm`;
  return { pages, over: Math.max(0, Math.round(natural - (H - margin))) };
}
