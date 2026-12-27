// The small icons that may stand on a resume: a skill's logo (a file of ours in public/skills, named only by our own
// list) and the icon of a company or a site. That one is read by our server and arrives as text; here it is drawn
// again as a small PNG, so a resume with a few of them stays small, and only that copy is kept inside it.
import { plain, type Doc, type Item, type Source } from '@/data/resume-doc';
import { siteOf } from '@/data/resume-details';
import { MARKS_MOST, isMark } from '@/data/resume-layout';
import { hasLogo, logoOf } from '@/data/skill-list';

const SIZE = 64;
const made = new Map<string, Promise<string>>();
/** The icon as the small PNG a resume keeps, or "" when the browser cannot draw it. */
export function markFrom(icon: string): Promise<string> {
  if (!icon.startsWith('data:image/')) return Promise.resolve('');
  let one = made.get(icon);
  if (!one) {
    one = new Promise<string>((done) => {
      const pic = new Image();
      pic.onerror = () => done('');
      pic.onload = () => {
        const canvas = document.createElement('canvas'), pen = canvas.getContext('2d'), w = pic.naturalWidth || SIZE, h = pic.naturalHeight || SIZE, zoom = Math.min(SIZE / w, SIZE / h);
        if (!pen) { done(''); return; }
        canvas.width = SIZE; canvas.height = SIZE;
        pen.imageSmoothingQuality = 'high';
        pen.drawImage(pic, (SIZE - w * zoom) / 2, (SIZE - h * zoom) / 2, w * zoom, h * zoom);
        const data = canvas.toDataURL('image/png');
        done(isMark(data) ? data : '');
      };
      pic.src = icon;
    });
    made.set(icon, one);
  }
  return one;
}

const same = (a: string, b: string) => !!a.trim() && a.trim().toLowerCase() === b.trim().toLowerCase();
/** The icon we have for the company of a job, as the API sent it. */
export const iconForItem = (it: Item, source: Source): string => source.companies.find((c) => (it.ref?.kind === 'company' && c.id === it.ref.id) || same(plain(it.org), c.name))?.icon ?? '';
/** The icon we have for the site a detail leads to: only when it is the site of one of the person's companies. */
export const iconForLink = (text: string, source: Source): string => { const site = siteOf(text); return (site && source.companies.find((c) => c.website && siteOf(c.website) === site)?.icon) || ''; };

type Change = (fn: (doc: Doc) => void, key?: string) => void;
/** Shows or hides the icons beside the companies of a section. The ones we have are copied into the resume; the rest get a plain drawing. */
export async function showMarks(doc: Doc, id: string, on: boolean, source: Source, change: Change) {
  const s = doc.sections.find((x) => x.id === id);
  const found = on && s ? await Promise.all(s.items.map(async (i) => { const icon = i.mark ? '' : iconForItem(i, source); return [i.id, icon ? await markFrom(icon) : ''] as const; })) : [];
  change((d) => {
    const x = d.sections.find((y) => y.id === id);
    if (!x) return;
    x.style = { ...x.style, logos: on };
    let room = MARKS_MOST - [...d.header.contact, ...d.sections.flatMap((y) => y.items)].filter((y) => y.mark).length;
    for (const [item, mark] of found) { const i = x.items.find((y) => y.id === item); if (i && mark && room-- > 0) i.mark = mark; }
  });
}

/** The address of a skill's logo, or "" when there is none, or none is wanted. */
export function skillLogo(name: string, picked?: string): string {
  if (picked === '') return '';
  const slug = picked && hasLogo(picked) ? picked : logoOf(plain(name));
  return slug ? `/skills/${slug}.svg` : '';
}
