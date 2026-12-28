// What we can say about a resume by plain rules: a quiet word on one line, how strong the whole is with
// the exact things to put right, and how well it answers one job. Nothing here writes for the person and
// no model is asked: we point at a line and say why, they change it. No React and no network in here.
import { skillsIn } from '../../../../services/app/src/propose.mjs';

import type { Bullet, Doc, Item, Sec, Sel, SrcEntry } from './resume-doc';

/** The words without their marks. */
export const bare = (t: string | undefined) => (t ?? '').replace(/\[([^\]\n]+)\]\([^)\s]+\)/g, '$1').replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
const wordsOf = (t: string) => bare(t).split(' ').filter(Boolean);
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// ---- One line ----
export type Advice = { id: 'weak' | 'first' | 'verb' | 'ing' | 'tense' | 'long' | 'short' | 'result' | 'vague' | 'repeat'; say: string; how: string; /** The line with only a needless word taken out. Never new words. */ fix?: string };

const WEAK = /^(responsible for|worked on|helped (?:with|to|in)|assisted (?:with|in)|involved in|duties included|tasked with|in charge of|participated in|part of(?: a| the)? team|contributed to)\b/i;
const VAGUE = /\b(various|several|etc|successfully|effectively|efficiently|hard[- ]working|team player|results[- ]driven|go-getter|synergy|detail[- ]oriented|passionate|dynamic)\b/i;
const PAST = /^(?:\p{Lu}\p{Ll}+(?:ed|wn|pt)|Built|Led|Wrote|Ran|Made|Set|Cut|Won|Grew|Drove|Took|Taught|Brought|Gave|Held|Oversaw|Spoke|Sold|Found|Put|Began|Chose|Got|Sent|Met|Rebuilt|Rewrote|Split|Spent|Shipped|Hit|Beat|Dealt|Broke|Froze|Sped|Read|Paid|Bought|Caught|Fought|Laid|Lent|Sought|Told|Understood|Undertook)$/u;
const NOW = /^(?:Build|Lead|Write|Run|Make|Own|Manage|Design|Develop|Maintain|Support|Review|Mentor|Teach|Plan|Create|Handle|Coordinate|Oversee|Test|Deploy|Improve|Drive|Work|Help|Train|Sell|Research|Analyse|Analyze|Prepare|Report|Advise|Direct|Head|Organise|Organize|Keep)s?$/;
const RESULT = /\d|\b(so (?:that )?\p{L}+|which|from .+ to|cutting|saving|saved|faster|slower|fewer|less|more|without|no longer|reduc\w+|increas\w+|doubled|halved|tripled|grew|raised|lowered|used by|adopted|won|first|zero|no \p{L}+)\b/iu;

/** What could be better about one line of a job. `ended`: the job is over. `repeats`: how many lines of the resume begin with the same word. */
export function adviseLine(text: string, about: { ended?: boolean; repeats?: number } = {}): Advice[] {
  const t = bare(text), words = wordsOf(t), first = (words[0] ?? '').replace(/[^\p{L}-]/gu, ''), out: Advice[] = [];
  if (!t) return out;
  const weak = WEAK.exec(t);
  if (weak) out.push({ id: 'weak', say: `Starts with "${weak[1].toLowerCase()}"`, how: 'Say what you did yourself: built, ran, fixed, sold, taught.' });
  else if (/^(I|We|My|Our)\b/.test(t)) out.push({ id: 'first', say: `Starts with "${words[0]}"`, how: 'A resume leaves out who. Begin with what you did.', ...(/^I\s+\p{Ll}/u.test(t) ? { fix: text.replace(/^(\W*)I\s+(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase()) } : {}) });
  else if (/^\p{Lu}\p{Ll}+ing$/u.test(first) && first.length > 5) out.push({ id: 'ing', say: `Starts with "${first}"`, how: 'Say it as done: "Built", not "Building".' });
  else if (!PAST.test(first) && !NOW.test(first) && words.length > 3) out.push({ id: 'verb', say: 'Does not start with an action', how: 'Begin with what you did: built, led, cut, wrote.' });
  if (about.ended && NOW.test(first)) out.push({ id: 'tense', say: `"${first}" sounds like now`, how: 'This job has ended. Use the past: "Built", "Led".' });
  if (words.length > 32) out.push({ id: 'long', say: `Long: ${words.length} words`, how: 'Under 30 is read more often. Cut it in two, or drop a part.' });
  else if (words.length > 0 && words.length < 4) out.push({ id: 'short', say: 'Very short', how: 'Say what it was for, or what came of it.' });
  if (words.length >= 4 && !RESULT.test(t)) out.push({ id: 'result', say: 'No result yet', how: 'What changed because of it? A number helps if you have a true one.' });
  const vague = VAGUE.exec(t);
  if (vague) { const lead = /^(successfully|effectively|efficiently)\s+(\p{L})/iu.exec(t); out.push({ id: 'vague', say: `"${vague[1]}" says little`, how: 'Leave it out, or say which and how many.', ...(lead ? { fix: text.replace(/(successfully|effectively|efficiently)\s+(\p{L})/iu, (_, __, b: string) => b.toUpperCase()) } : {}) }); }
  if ((about.repeats ?? 0) > 2) out.push({ id: 'repeat', say: `"${first}" starts ${about.repeats} lines`, how: 'Use another word in some of them.' });
  return out;
}

const WORKED = new Set(['experience', 'projects', 'side', 'opensource', 'volunteering']);
type At = { s: Sec; i: Item; b: Bullet };
const seen = <T extends { hidden?: boolean }>(list: T[]) => list.filter((x) => !x.hidden);
const linesOf = (doc: Doc): At[] => seen(doc.sections).filter((s) => WORKED.has(s.kind)).flatMap((s) => seen(s.items).flatMap((i) => seen(i.bullets).filter((b) => bare(b.text)).map((b) => ({ s, i, b }))));
const firstWord = (t: string) => bare(t).split(' ')[0]?.toLowerCase().replace(/[^\p{L}]/gu, '') ?? '';
const over = (i: Item) => !!i.end && !/^(now|present|current)$/i.test(i.end);

/** Advice for every line of work on the resume, by the line's id. */
export function adviseAll(doc: Doc): Map<string, Advice[]> {
  const lines = linesOf(doc), starts = new Map<string, number>();
  for (const { b } of lines) starts.set(firstWord(b.text), (starts.get(firstWord(b.text)) ?? 0) + 1);
  return new Map(lines.map(({ s, i, b }) => [b.id, adviseLine(b.text, { ended: s.kind === 'experience' && over(i), repeats: starts.get(firstWord(b.text)) })]));
}

// ---- The whole ----
export type CheckItem = { id: string; ok: boolean; title: string; how: string; weight: number; at?: Sel[] };
export type Strength = { score: number; label: string; checks: CheckItem[] };
const sel = ({ s, i, b }: At): Sel => ({ sec: s.id, item: i.id, line: b.id });

/** `most` is how many pages the resume's template is meant for: 0 when it may be as long as it needs. */
export function strength(doc: Doc, pages = 1, most: 0 | 1 | 2 = 2): Strength {
  const shown = seen(doc.sections), exp = shown.filter((s) => s.kind === 'experience'), jobs = exp.flatMap((s) => seen(s.items).filter((i) => bare(i.title) || bare(i.org)).map((i) => ({ s, i })));
  const lines = linesOf(doc), advice = adviseAll(doc), all = (id: Advice['id']) => lines.filter((l) => advice.get(l.b.id)?.some((a) => a.id === id));
  const contact = seen(doc.header.contact).map((c) => bare(c.text)).filter(Boolean), reach = contact.some((c) => /@/.test(c) || /^[+()\d][\d\s()-]{6,}$/.test(c));
  const summary = shown.find((s) => s.kind === 'summary'), sum = wordsOf(summary?.text ?? '').length;
  const skills = shown.filter((s) => s.kind === 'skills').flatMap((s) => seen(s.bullets).flatMap((b) => bare(b.text).split(',')).filter((t) => t.trim()));
  const undated = jobs.filter(({ i }) => !i.start), thin = jobs.slice(0, 2).filter(({ i }) => seen(i.bullets).filter((b) => bare(b.text)).length < 3);
  const weak = [...all('weak'), ...all('verb'), ...all('ing'), ...all('first')], flat = all('result'), long = all('long'), tense = all('tense'), repeat = all('repeat');
  const checks: CheckItem[] = [
    { id: 'name', weight: 8, ok: !!bare(doc.header.name) && !!bare(doc.header.title), title: 'Your name and what you do', how: !bare(doc.header.name) ? 'Add your name at the top.' : 'Add one line under your name: the role you do, or the one you want.', at: [{ sec: 'header' }] },
    { id: 'reach', weight: 10, ok: reach, title: 'A way to reach you', how: 'Add an email address or a phone number at the top.', at: [{ sec: 'header' }] },
    { id: 'summary', weight: 8, ok: sum >= 12 && sum <= 75, title: 'A short summary', how: !sum ? 'Two or three lines on who you are and what you want next.' : sum < 12 ? `It is ${count(sum, 'word')}. Say a little more.` : `It is ${sum} words. Under 75 is read whole.`, at: summary ? [{ sec: summary.id }] : undefined },
    { id: 'jobs', weight: 14, ok: jobs.length > 0 && !undated.length, title: 'Jobs with dates', how: !jobs.length ? 'Add where you worked, even one place.' : `${bare(undated[0]?.i.org) || bare(undated[0]?.i.title)} has no start date.`, at: undated.length ? undated.map(({ s, i }) => ({ sec: s.id, item: i.id })) : exp.length ? [{ sec: exp[0].id }] : undefined },
    { id: 'thin', weight: 12, ok: jobs.length > 0 && !thin.length, title: 'Three lines or more for your latest jobs', how: thin.length ? `${bare(thin[0].i.org) || bare(thin[0].i.title)} has ${count(seen(thin[0].i.bullets).filter((b) => bare(b.text)).length, 'line')}. Your log may have more.` : 'Add a job first.', at: thin.map(({ s, i }) => ({ sec: s.id, item: i.id })) },
    { id: 'verbs', weight: 12, ok: lines.length > 0 && weak.length <= lines.length * 0.15, title: 'Lines that start with what you did', how: lines.length ? `${count(weak.length, 'line does', 'lines do')} not.` : 'No lines yet.', at: weak.map(sel) },
    { id: 'results', weight: 14, ok: lines.length > 0 && flat.length <= lines.length * 0.5, title: 'Results in at least half of your lines', how: lines.length ? `${lines.length - flat.length} of ${lines.length} say what came of it. Add it only where it is true.` : 'No lines yet.', at: flat.map(sel) },
    { id: 'long', weight: 5, ok: !long.length, title: 'No line longer than 32 words', how: `${count(long.length, 'line is', 'lines are')} longer.`, at: long.map(sel) },
    { id: 'tense', weight: 4, ok: !tense.length, title: 'Past jobs in the past tense', how: `${count(tense.length, 'line sounds', 'lines sound')} like now.`, at: tense.map(sel) },
    { id: 'repeat', weight: 3, ok: !repeat.length, title: 'Lines that begin differently', how: repeat.length ? `"${bare(repeat[0].b.text).split(' ')[0]}" starts ${repeat.filter((l) => firstWord(l.b.text) === firstWord(repeat[0].b.text)).length} of them.` : '', at: repeat.map(sel) },
    { id: 'skills', weight: 6, ok: skills.length >= 5 && skills.length <= 30, title: 'Between 5 and 30 skills', how: skills.length < 5 ? `There ${skills.length === 1 ? 'is' : 'are'} ${skills.length}.` : `There are ${skills.length}. Keep the ones this job asks for.`, at: shown.filter((s) => s.kind === 'skills').map((s) => ({ sec: s.id })) },
    { id: 'pages', weight: 4, ok: !most || pages <= 2, title: most ? 'Two pages at most' : 'As long as your record needs', how: `It is ${pages} pages. Hide older work, or make the text a little tighter in Design.` },
  ];
  const score = Math.round((checks.reduce((n, c) => n + (c.ok ? c.weight : 0), 0) / checks.reduce((n, c) => n + c.weight, 0)) * 100);
  return { score, label: score >= 90 ? 'Strong' : score >= 70 ? 'Good' : score >= 45 ? 'Getting there' : 'A start', checks };
}

// ---- One job ----
export type Term = { term: string; /** Asked for by name, or only a word the posting keeps using. */ asked: boolean };
export type Match = { covered: Term[]; support: (Term & { entries: SrcEntry[]; /** On the person's own list of skills. */ known: boolean })[]; missing: Term[]; percent: number };

const COMMON = new Set(('about above across after again also always among around because been before being best both business candidate candidates company could customers day days does doing done each environment equal etc every experience experienced field fields first from full good great have help high ideal including into join just know knowledge like looking love make many more most must need needs offer only open opportunity other over people person please plus preferred product products professional provide related required requirements responsibilities responsible right role roles salary section should skills some someone strong such support take team teams than that their them then there these they thing things this those through time together tools under understanding using very want well what when where which while who will with within without work working world would year years your you able based benefits build building develop developing design designing deliver excellent employee employees ensure highly hiring ability apply application applicants proven solid track record grow growth learn learning lead leading manage managing minimum degree bachelor location remote hybrid office').split(' '));
const PLAIN = new Set('improve review reviews during number people system systems service services change changes create better review small other start through answer whole matter customer second between reason simple quality process project projects engineer engineers engineering software section report point months weeks across result results'.split(' '));
const stem = (w: string) => w.toLowerCase().replace(/(?:ies)$/, 'y').replace(/(?:ing|ed|es|s)$/, '');
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whether a text speaks of a term: the term itself, or every one of its words in some form. */
export function speaksOf(text: string, term: string): boolean {
  if (new RegExp(`(?<![\\p{L}\\p{N}])${escape(term)}(?![\\p{L}\\p{N}])`, 'iu').test(text)) return true;
  const words = term.split(/[\s/-]+/).filter((w) => w.length > 3);
  if (!words.length || words.length < term.split(/\s+/).length) return false;
  const have = new Set(text.split(/[^\p{L}\p{N}+#.]+/u).map(stem));
  return words.every((w) => have.has(stem(w)));
}

/** What a posting asks for: the skills it names, its own short requirements, and words it keeps coming back to. */
export function termsOf(text: string, own: string[], asks: string[] = []): Term[] {
  const out: Term[] = [], has = (t: string) => out.some((x) => x.term.toLowerCase() === t.toLowerCase());
  const add = (term: string, asked: boolean) => { if (term && !has(term)) out.push({ term, asked }); };
  for (const a of asks) if (wordsOf(a).length <= 4) add(bare(a), true);
  for (const s of skillsIn(own)(`${text}\n${asks.join('\n')}`)) if (!out.some((x) => speaksOf(x.term, s))) add(s, true);
  const times = new Map<string, { n: number; word: string }>();
  for (const w of text.match(/[\p{L}][\p{L}-]{4,}/gu) ?? []) { const k = stem(w); if (COMMON.has(w.toLowerCase()) || COMMON.has(k)) continue; const x = times.get(k) ?? { n: 0, word: w.toLowerCase() }; x.n++; times.set(k, x); }
  for (const { n, word } of [...times.values()].filter((x) => x.n >= 3).sort((a, b) => b.n - a.n).slice(0, 8)) if (n && !out.some((x) => speaksOf(x.term, word))) add(word, false);
  return out.slice(0, 40);
}

/** All the words that will be on the page. */
export function docText(doc: Doc): string {
  return [doc.header.title, ...seen(doc.sections).flatMap((s) => [s.text, ...seen(s.items).flatMap((i) => [i.title, i.org, i.tech ?? '', ...seen(i.bullets).map((b) => b.text)]), ...seen(s.bullets).flatMap((b) => [b.text, b.label ?? ''])])].map(bare).join('\n');
}
export function matchJob(job: { text: string; asks?: string[] }, doc: Doc, entries: SrcEntry[], own: string[]): Match {
  const page = docText(doc), used = new Set(doc.sections.flatMap((s) => [...s.bullets, ...s.items.flatMap((i) => i.bullets)]).flatMap((b) => (b.from ? [b.from.id] : [])));
  const out: Match = { covered: [], support: [], missing: [], percent: 0 };
  // What the log calls things counts as a word to look for too: its tags, its skills, and each half of "On-call and incidents".
  const mine = [...new Set([...own, ...own.flatMap((s) => s.split(/\s+(?:and|&)\s+|,\s*/)), ...entries.flatMap((e) => [...e.skills, ...e.tags])].filter((s) => s.length > 2 && !COMMON.has(s.toLowerCase())))], asks = termsOf(job.text, own, job.asks);
  for (const t of mine) if (asks.length < 40 && speaksOf(job.text, t) && !asks.some((x) => speaksOf(x.term, t) || speaksOf(t, x.term))) asks.push({ term: t, asked: true });
  // A less common word of the posting that a few entries use too ("runbooks", "webhooks"): the entry may be worth adding.
  const said = entries.map((e) => new Set(e.text.split(/[^\p{L}\p{N}-]+/u).map(stem))), found: Term[] = [];
  for (const w of new Set((job.text.match(/(?<![\p{L}-])\p{Ll}[\p{Ll}-]{5,}/gu) ?? []))) {
    const k = stem(w), n = said.filter((x) => x.has(k)).length;
    if (!n || n > 3 || found.length >= 6 || /(?:ing|ed|ly|ive|ful)$/.test(w) || PLAIN.has(k) || COMMON.has(w) || COMMON.has(k) || [...asks, ...found].some((x) => speaksOf(x.term, w))) continue;
    found.push({ term: w, asked: false });
  }
  asks.push(...found);
  for (const t of asks) {
    if (speaksOf(page, t.term)) { out.covered.push(t); continue; }
    const from = entries.filter((e) => !used.has(e.id) && speaksOf(`${e.text}\n${e.tags.join(' ')}\n${e.skills.join(', ')}`, t.term)), known = own.some((s) => speaksOf(s, t.term) || speaksOf(t.term, s));
    if (from.length || known) out.support.push({ ...t, entries: from.slice(0, 4), known }); else out.missing.push(t);
  }
  const n = out.covered.length + out.support.length + out.missing.length;
  out.percent = n ? Math.round((out.covered.length / n) * 100) : 0;
  return out;
}

/** Where a word of the job stands on the page: once for each section or job, top to bottom. `shown` is a line, a job or the summary;
 *  a name in a list of skills only says it. */
export type Place = { at: Sel; name: string; shown: boolean };
export function placesOf(doc: Doc, term: string): Place[] {
  const out: Place[] = [], says = (...all: (string | undefined)[]) => speaksOf(all.map(bare).join('\n'), term);
  if (says(doc.header.title)) out.push({ at: { sec: 'header' }, name: 'the top', shown: true });
  for (const s of seen(doc.sections)) {
    const name = bare(s.title) || 'a section';
    if (says(s.text)) out.push({ at: { sec: s.id }, name, shown: true });
    for (const i of seen(s.items)) {
      const line = seen(i.bullets).find((b) => says(b.text));
      if (line || says(i.title, i.org, i.tech)) out.push({ at: { sec: s.id, item: i.id, ...(line && { line: line.id }) }, name: (s.kind === 'projects' || s.kind === 'side' || s.kind === 'opensource' ? bare(i.title) || bare(i.org) : bare(i.org) || bare(i.title)) || name, shown: true });
    }
    const row = seen(s.bullets).find((b) => says(b.text, b.label));
    if (row) out.push({ at: { sec: s.id, line: row.id }, name, shown: s.kind !== 'skills' && s.kind !== 'interests' });
  }
  return out;
}

// ---- What could go when it is too long ----
export type Spare = { at: Sel; what: string; why: string };
const EXTRA: Partial<Record<Sec['kind'], string>> = { references: 'People ask for these later', interests: 'Rarely read', quote: 'Nice to have' };
/** What is missed the least, first: sections few people read, then lines of the oldest jobs, those without a figure before those with one.
 *  Every job keeps a line, and the two latest keep three. Nothing is hidden here: the person picks. */
export function couldGo(doc: Doc, most = 8): Spare[] {
  const out: Spare[] = seen(doc.sections).flatMap((s) => (EXTRA[s.kind] && (bare(s.text) || seen(s.bullets).some((b) => bare(b.text))) ? [{ at: { sec: s.id }, what: bare(s.title) || 'A section', why: EXTRA[s.kind]! }] : []));
  const year = (i: Item) => (over(i) ? i.end : '9999');
  const jobs = seen(doc.sections).filter((s) => WORKED.has(s.kind)).flatMap((s) => seen(s.items).map((i) => ({ s, i, lines: seen(i.bullets).filter((b) => bare(b.text)) }))).sort((a, b) => (year(a.i) === year(b.i) ? (a.i.start < b.i.start ? -1 : 1) : year(a.i) < year(b.i) ? -1 : 1));
  jobs.forEach(({ s, i, lines }, n) => {
    const keep = n >= jobs.length - 2 ? 3 : 1, plainOnes = lines.filter((b) => !/\d/.test(b.text)).reverse(), rest = lines.filter((b) => /\d/.test(b.text)).reverse();
    for (const b of [...plainOnes, ...rest].slice(0, Math.max(0, lines.length - keep))) out.push({ at: { sec: s.id, item: i.id, line: b.id }, what: bare(b.text), why: `${bare(i.org) || bare(i.title) || 'An older job'}${/\d/.test(b.text) ? '' : ', no figure in it'}` });
  });
  return out.slice(0, most);
}

// ---- What an applicant system finds first ----
export type Found = { what: string; says: string; ok: boolean };
const USUAL = /^(?:(?:work |professional )?(?:experience|history)|employment(?: history)?|education(?: and training)?|(?:key |core |technical )?skills|summary|profile|projects|certificates|certifications|languages)$/i;
/** The few things every such program looks for, read from the resume the way it would: contact, jobs with dates, headings it knows. */
export function readBy(doc: Doc): Found[] {
  const contact = seen(doc.header.contact).map((c) => bare(c.text)).filter(Boolean), mail = contact.find((c) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c)), phone = contact.find((c) => /^[+()\d][\d\s()-]{6,}$/.test(c));
  const shown = seen(doc.sections).filter((s) => bare(s.text) || seen(s.items).some((i) => bare(i.title) || bare(i.org)) || seen(s.bullets).some((b) => bare(b.text)));
  const jobs = shown.filter((s) => s.kind === 'experience').flatMap((s) => seen(s.items).filter((i) => bare(i.title) || bare(i.org))), dated = jobs.filter((i) => /^\d{4}/.test(i.start)), skills = shown.filter((s) => s.kind === 'skills').flatMap((s) => seen(s.bullets).flatMap((b) => bare(b.text).split(','))).filter((t) => t.trim()).length;
  const odd = shown.filter((s) => ['experience', 'education', 'skills'].includes(s.kind) && (s.style?.title === 'none' || !USUAL.test(bare(s.title))));
  return [
    { what: 'Name', ok: !!bare(doc.header.name), says: bare(doc.header.name) || 'Not there. Add it at the top.' },
    { what: 'Email', ok: !!mail, says: mail ?? 'Not found. Most forms fill it in from here.' },
    { what: 'Phone', ok: !!phone, says: phone ?? 'Not found. Fine if you prefer email.' },
    { what: 'Jobs', ok: jobs.length > 0 && dated.length === jobs.length, says: !jobs.length ? 'None found.' : dated.length === jobs.length ? `${jobs.length}, all with dates` : `${jobs.length}, and ${jobs.length - dated.length} without a start date it can read` },
    { what: 'Skills', ok: skills > 0, says: skills ? count(skills, 'skill') : 'None found.' },
    { what: 'Headings', ok: !odd.length, says: odd.length ? `"${bare(odd[0].title) || 'No heading'}" may not be known. ${odd[0].kind === 'experience' ? '"Experience"' : odd[0].kind === 'education' ? '"Education"' : '"Skills"'} is.` : 'All of them are usual ones' },
  ];
}
