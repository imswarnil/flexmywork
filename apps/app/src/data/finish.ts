// Finishing what somebody is writing, here in the browser: nothing is sent and nothing is asked of a model.
//   ghostFor    the rest of a word or a phrase, from what they wrote before and the names they use
//   endingsFor  what an entry still lacks, as an ending with blanks: we never say what happened, only they know that
//   joined      the text with an ending on it, and where its first blank is
// Plain code without the app around it, so it can be tested.
export type Ghost = { /** What is shown behind the last letter. */ rest: string; /** The whole text when it is taken. */ text: string };
type Said = { low: string[]; words: string[] };
export type Known = { said: Said[]; names: string[] };
const clean = (w: string) => w.toLowerCase().replace(/^[("'[]+|[)"'\],.;:!?]+$/g, '');
const SMALL = new Set('the and for with from that this new was were are but not all our out had has have into over then than when what who why how its one two can'.split(' '));

/** `texts`: entries newest first, without the personal ones. `names`: skills, projects and companies as they are written. */
export function knownFrom(texts: string[], names: string[]): Known {
  const said = texts.slice(0, 400).flatMap((t) => t.split(/(?<=[.!?])\s+|\n+/)).map((s) => s.trim().split(/\s+/).filter(Boolean)).filter((w) => w.length > 2).map((words) => ({ words, low: words.map(clean) }));
  return { said, names: [...new Set(names.map((n) => n.trim()).filter((n) => n.length > 2))] };
}

/** The next few words somebody used after the same ones, or the rest of a name. Null when there is nothing to offer. */
export function ghostFor({ said, names }: Known, text: string): Ghost | null {
  const line = text.slice(text.lastIndexOf('\n') + 1), sentence = line.split(/[.!?]\s+/).pop() ?? '';
  if (!sentence.trim()) return null;
  const open = !/\s$/.test(sentence), words = sentence.trim().split(/\s+/), part = open ? words.pop()! : '', low = words.map(clean), bit = part.toLowerCase();
  // the same two or three words before, and the same beginning of the next
  for (const k of [3, 2]) {
    if (low.length < k) continue;
    const before = low.slice(-k), found = new Map<string, { n: number; rest: string[] }>();
    for (const s of said) for (let i = k; i < s.low.length; i++) {
      if (!before.every((w, j) => w === s.low[i - k + j]) || (bit && (!s.words[i].toLowerCase().startsWith(bit) || s.words[i].length === part.length))) continue;
      const rest: string[] = [];
      // up to the next stop, and never a figure: one from another day would be wrong here
      for (const w of s.words.slice(i, i + 4)) { if (/\d/.test(w)) break; rest.push(w); if (/[.,;:!?]$/.test(w)) break; }
      if (!rest.length) continue;
      const key = clean(rest[0]), had = found.get(key);
      found.set(key, { n: (had?.n ?? 0) + 1, rest: had?.rest ?? rest });
    }
    const best = [...found.values()].sort((a, b) => b.n - a.n)[0];
    if (best) { const rest = best.rest.join(' ').replace(/[.,;:!?]+$/, '').slice(part.length); if (rest) return { rest, text: text + rest }; }
  }
  if (part.length < 3 || SMALL.has(bit)) return null;
  // a name of theirs, in its own spelling: "postg" becomes "PostgreSQL"
  const name = names.find((n) => n.toLowerCase().startsWith(bit) && n.length > part.length);
  return name ? { rest: name.slice(part.length), text: text.slice(0, text.length - part.length) + name } : null;
}

const HAS = { figure: /\d/, aim: /\b(so that|so the|because|for the|to let|to help)\b/i, people: /\b(with|together|team|helped)\b/i, place: /\b(from|course|book|docs|video)\b/i, use: /\b(use|apply|next time)\b/i, cure: /\b(solved|fixed|helped|turned out|worked around)\b/i };
/** What this entry does not say yet. Small letters go on with the sentence, a capital starts one. */
export function endingsFor(text: string, kind: string): string[] {
  if (text.trim().split(/\s+/).length < 4 || /\[[^\]]+\]/.test(text)) return [];
  const no = (k: keyof typeof HAS) => !HAS[k].test(text), all: (string | false)[] = kind === 'learned' ? [no('use') && 'I can use it for [what]', no('place') && 'I learned it from [where]', 'What surprised me: [what]']
    : kind === 'challenge' ? [no('cure') && 'What helped was [what]', 'The hard part was [what]', no('use') && 'Next time I would [what]']
    : [no('aim') && 'so that [who] can [do what]', no('figure') && 'It now takes [time] instead of [time]', no('people') && 'together with [who]'];
  return all.filter((x): x is string => !!x);
}

const BLANK = /\[[^\[\]]{2,30}\]/;
/** The first blank from `after` on: where it starts and ends. */
export const blankIn = (text: string, after = 0) => { const m = BLANK.exec(text.slice(after)); return m ? { from: after + m.index, to: after + m.index + m[0].length } : null; };
export function joined(text: string, ending: string) {
  const own = text.trimEnd(), goesOn = /^\p{Ll}/u.test(ending), base = goesOn ? own.replace(/[.,;:]+$/, '') : /[.!?:]$/.test(own) || !own ? own : `${own}.`, out = `${base} ${ending}`.trim();
  return { text: out, blank: blankIn(out, base.length) };
}
