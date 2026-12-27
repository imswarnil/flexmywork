// The details at the top of a resume: where somebody lives, how to reach them, where their work is. What kind
// each one is, so the right small picture stands beside it, and how an address is written: short, the way
// people read it ("github.com/asha"), with the link itself still whole. No React and no other file in here.

export const DETAILS = [
  { id: 'place', label: 'Place', ph: 'City, country', icon: 'map-pin' },
  { id: 'email', label: 'Email', ph: 'you@example.com', icon: 'mail' },
  { id: 'phone', label: 'Phone', ph: '+00 000 000 000', icon: 'phone' },
  { id: 'website', label: 'Website', ph: 'yoursite.example', icon: 'globe' },
  { id: 'github', label: 'GitHub', ph: 'github.com/you', icon: 'github' },
  { id: 'linkedin', label: 'LinkedIn', ph: 'linkedin.com/in/you', icon: 'linkedin' },
  { id: 'x', label: 'X', ph: 'x.com/you', icon: 'x' },
  { id: 'portfolio', label: 'Portfolio', ph: 'portfolio.example', icon: 'briefcase' },
  { id: 'link', label: 'Another link', ph: 'any-address.example', icon: 'link' },
] as const;
export type DetailKind = (typeof DETAILS)[number]['id'];
export const detailInfo = (kind: DetailKind) => DETAILS.find((d) => d.id === kind)!;
export const isDetail = (v: unknown): v is DetailKind => DETAILS.some((d) => d.id === v);

/** What a contact line is, by what is written in it. */
export function contactKind(text: string): 'mail' | 'phone' | 'link' | 'place' {
  if (/@/.test(text)) return 'mail';
  if (/^[+()\d][\d\s()-]{6,}$/.test(text.trim())) return 'phone';
  if (/^(https?:\/\/)?[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(text.trim())) return 'link';
  return 'place';
}
/** A link a resume may carry: a web address or an email address. Anything else answers "". */
export function safeUrl(url: string): string {
  const u = url.trim();
  if (/^(https?:\/\/|mailto:)\S+$/i.test(u)) return u;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) return `mailto:${u}`;
  if (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(u)) return `https://${u}`;
  return '';
}
/** The site of an address, without "www.": "https://www.github.com/a" is "github.com". */
export const siteOf = (url: string) => /^(?:https?:\/\/)?(?:www\.)?([\w-]+(?:\.[\w-]+)+)(?:[/?#:]|$)/i.exec(url.trim())?.[1].toLowerCase() ?? '';
const KNOWN: Record<string, DetailKind> = { 'github.com': 'github', 'linkedin.com': 'linkedin', 'x.com': 'x', 'twitter.com': 'x' };
const BY_SITE = (text: string): DetailKind => { const site = siteOf(text); return KNOWN[site] ?? (site.endsWith('.linkedin.com') ? 'linkedin' : 'website'); };
/** What a detail is: what the person said it is, else what it looks like. `text` is without its marks. */
export function detailOf(said: unknown, text: string): DetailKind {
  if (isDetail(said)) return said;
  const kind = contactKind(text);
  return kind === 'mail' ? 'email' : kind === 'link' ? BY_SITE(text) : kind;
}
/** Where a detail leads, or "" for a place and a phone number. */
export const detailHref = (kind: DetailKind, text: string) => (kind === 'place' || kind === 'phone' ? '' : safeUrl(text));

/** An address as people read it: no "https://", no "/" at the end, and no "www." where it is not needed. */
export function shortLink(text: string): string {
  const t = text.trim();
  if (/^http:/i.test(t) || !/^(?:https:\/\/|mailto:)?\S+\.\S+$/i.test(t)) return t;
  const bare = t.replace(/^(?:https:\/\/|mailto:)/i, '').replace(/\/+$/, '');
  return Object.hasOwn(KNOWN, siteOf(bare)) ? bare.replace(/^www\./i, '') : bare;
}
/** A detail as it is kept once it was typed: a bare name on GitHub, LinkedIn or X becomes its address. */
export function tidyDetail(kind: DetailKind, text: string): string {
  const t = shortLink(text), name = /^@?([\w.-]+)$/.exec(t)?.[1];
  if (!name || t.includes('.')) return t;
  return kind === 'github' ? `github.com/${name}` : kind === 'linkedin' ? `linkedin.com/in/${name}` : kind === 'x' ? `x.com/${name}` : t;
}
/** Changes the words of a detail. The icon of a site goes when it leads to another one. */
export function retype(b: { text: string; label?: string; mark?: string }, key: 'text' | 'label', typed: string) {
  if (key === 'text' && b.mark && siteOf(typed) !== siteOf(b.text)) delete b.mark;
  b[key] = typed;
}
