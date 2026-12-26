// What the file manager knows without asking anyone: the starter folders, what a file most likely is
// from its name, how folders nest, what sorts before what and when a paper runs out. No screen and no
// network in here, so it is tested on its own (test/files.test.mjs).
import type { Doc, Folder } from '@/data/documents';
import type { DocKind } from '@/data/more';

/** Levels of folders, the same as LIMITS.folderDepth in the app API. */
export const MAX_DEPTH = 5;

// ---- Starter folders: shown as placeholders until they are used ----

export type Starter = { name: string; kind: DocKind; icon: DocKind | 'education' | 'tax'; holds: string; tip: string };
export const STARTERS: Starter[] = [
  { name: 'Offers and contracts', kind: 'offer', icon: 'offer', holds: 'Offer letters, signed contracts', tip: 'Keep the offer letter and the contract you signed for each job. The next one will ask what was agreed.' },
  { name: 'Payslips', kind: 'payslip', icon: 'payslip', holds: 'One for each month', tip: 'Add each payslip when it arrives. A new employer or a bank often asks for the last three to six.' },
  { name: 'Certificates', kind: 'certificate', icon: 'certificate', holds: 'Courses and exams you passed', tip: 'Add certificates from courses and exams. If one runs out, set the day and we mark it in time.' },
  { name: 'Identity', kind: 'id', icon: 'id', holds: 'Passport, visa, work permit', tip: 'Add your passport, visa or work permit, and set the day each runs out. Only you can open them.' },
  { name: 'Resumes', kind: 'resume', icon: 'resume', holds: 'Every version you sent', tip: 'Keep the versions you sent out, so you know what each company read.' },
  { name: 'Education', kind: 'certificate', icon: 'education', holds: 'Degrees and mark sheets', tip: 'Add degrees, transcripts and mark sheets. Background checks ask for these first.' },
  { name: 'Tax', kind: 'other', icon: 'tax', holds: 'Yearly tax forms', tip: 'Add the yearly tax form from each employer and what you filed. Loans and visas ask for them.' },
  { name: 'Reviews', kind: 'review', icon: 'review', holds: 'Reviews and kind words', tip: 'Add performance reviews and messages of thanks. They help when you ask for a raise or write a resume.' },
];
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export const starterOf = (name: string) => STARTERS.find((s) => same(s.name, name));
/** The placeholders to show: the starters a person does not have yet, while they have only a few folders of their own. */
export const missingStarters = (folders: Folder[]) => (tops(folders).length >= STARTERS.length ? [] : STARTERS.filter((s) => !folders.some((f) => same(f.name, s.name))));

// ---- Where a person is: '' is the top, an id is a folder, and these three are not folders ----

export const ALL = '*all', SOON = '*soon';
export const starterPlace = (name: string) => `*new:${name}`;
export const starterIn = (place: string) => (place.startsWith('*new:') ? starterOf(place.slice(5)) : undefined);

// ---- Folders in folders. A loop can only come from two moves at once; it is read as "at the top". ----

export function pathOf(folders: Folder[], id: string): Folder[] {
  const out: Folder[] = [];
  for (let f = folders.find((x) => x.id === id); f && !out.includes(f); f = folders.find((x) => x.id === f!.parentId)) out.unshift(f);
  return out;
}
/** True when a folder's way up ends at the top. */
const rooted = (folders: Folder[], f: Folder) => { const first = pathOf(folders, f.id)[0]; return !first.parentId || !folders.some((x) => x.id === first.parentId); };
export const tops = (folders: Folder[]) => folders.filter((f) => !f.parentId || !folders.some((x) => x.id === f.parentId) || !rooted(folders, f));
export const childrenOf = (folders: Folder[], id: string) => (id ? folders.filter((f) => f.parentId === id && rooted(folders, f)) : tops(folders));
/** The folder and everything under it. */
export function under(folders: Folder[], id: string): string[] {
  const out = [id];
  for (let i = 0; i < out.length; i++) for (const f of folders) if (f.parentId === out[i] && !out.includes(f.id)) out.push(f.id);
  return out;
}
const levels = (folders: Folder[], id: string): number => 1 + Math.max(0, ...under(folders, id).slice(1).map((x) => { const p = pathOf(folders, x); return p.length - 1 - p.findIndex((f) => f.id === id); }));
/** Null when these may go there, or a plain line that says why not. */
export function moveProblem(folders: Folder[], moving: string[], to: string): string | null {
  for (const id of moving) {
    if (to && under(folders, id).includes(to)) return 'A folder cannot go inside itself.';
    if ((to ? pathOf(folders, to).length : 0) + levels(folders, id) > MAX_DEPTH) return `Folders can go ${MAX_DEPTH} levels deep, not more.`;
  }
  return null;
}

// ---- What a file is, from its name ----

const LOOKS: [RegExp, DocKind][] = [
  [/pay ?slip|salary ?slip|pay ?stub|wage/, 'payslip'],
  [/offer/, 'offer'],
  [/contract|agreement|\bnda\b/, 'contract'],
  [/passport|visa\b|permit|driving|licen[cs]e|identity|\bid( card)?\b/, 'id'],
  [/certificat|degree|diploma|transcript|mark ?sheet/, 'certificate'],
  [/resume|résumé|\bcv\b/, 'resume'],
  [/review|appraisal|feedback/, 'review'],
  [/letter|reliev|reference/, 'letter'],
];
/** What the name says it is; otherwise what the folder is for. */
export function guessKind(name: string, folderName = ''): DocKind {
  const text = name.toLowerCase().replace(/[_\-.]+/g, ' ');
  return LOOKS.find(([r]) => r.test(text))?.[1] ?? starterOf(folderName)?.kind ?? 'other';
}
/** "offer-letter_2026.pdf" as "Offer letter 2026". */
export function cleanName(file: string): string {
  let s = file.replace(/\.[a-z0-9]{1,5}$/i, '');
  if (!/\s/.test(s.trim()) && !/^\d[\d-]*$/.test(s)) s = s.replace(/-+/g, ' ');   // a name with no spaces used dashes for them; a date keeps its own
  s = s.replace(/_+/g, ' ');
  s = s.replace(/\s+/g, ' ').trim();
  return (s ? s[0].toUpperCase() + s.slice(1) : 'Untitled').slice(0, 120);
}
/** The name to save a file under: the document's name with the file's own ending. */
export function fileNameFor(name: string, type: string, stored = ''): string {
  const end = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' }[type] ?? /\.([a-z0-9]{1,5})$/i.exec(stored)?.[1]?.toLowerCase() ?? (type.includes('wordprocessing') ? 'docx' : '');
  const clean = name.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() || 'document';
  return end && !clean.toLowerCase().endsWith(`.${end}`) ? `${clean}.${end}` : clean;
}
export const typeName = (type?: string) => (!type ? '' : type === 'application/pdf' ? 'PDF' : type.startsWith('image/') ? 'Picture' : type.includes('wordprocessing') ? 'Word' : 'File');

// ---- When it runs out ----

export type Expiry = { state: 'over' | 'soon' | 'later'; days: number; says: string };
export const SOON_DAYS = 90;
/** `today` and `expires` are days, like 2026-12-26. */
export function expiryOf(expires: string, today: string): Expiry | null {
  if (!expires) return null;
  const days = Math.round((Date.parse(`${expires}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  if (!Number.isFinite(days)) return null;
  if (days < 0) return { state: 'over', days, says: 'Ran out' };
  const says = days === 0 ? 'Runs out today' : days === 1 ? 'Runs out tomorrow' : days <= 45 ? `Runs out in ${days} days` : `Runs out in ${Math.round(days / 30)} months`;
  return { state: days <= SOON_DAYS ? 'soon' : 'later', days, says };
}

// ---- Order and search ----

export const SORTS = ['Newest', 'Name', 'Kind', 'Size'] as const;
export type Sort = (typeof SORTS)[number];
export function sortDocs<D extends Doc>(docs: D[], sort: Sort, flip: boolean, sizeOf: (d: D) => number): D[] {
  const name = (a: D, b: D) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
  const by = { Newest: (a: D, b: D) => b.createdAt.localeCompare(a.createdAt) || name(a, b), Name: name, Kind: (a: D, b: D) => a.kind.localeCompare(b.kind) || name(a, b), Size: (a: D, b: D) => sizeOf(b) - sizeOf(a) || name(a, b) }[sort];
  const out = [...docs].sort(by);
  return flip ? out.reverse() : out;
}
/** Every word has to be somewhere in the name, the note, the tags or the extra words given (its kind, company, folder). */
export function matches(d: Pick<Doc, 'name' | 'note' | 'tags'>, q: string, extra = ''): boolean {
  const hay = `${d.name} ${d.note} ${d.tags.join(' ')} ${extra}`.toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}
