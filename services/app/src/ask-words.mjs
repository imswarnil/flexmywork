// What a question to the log means, by plain rules: the words it is about, the time it names, and whether it goes
// on from the question before it. No imports and nothing read or sent, so the app runs this same file for a guest.
// Asking the log is ask.mjs, the chat is chats.mjs, and the place for a model is recall.mjs (docs/ask.md).

export const words = (text) => [...new Set(String(text).toLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}+#.-]*/gu) || [])].map((w) => w.replace(/[.-]+$/, "")).filter((w) => w.length > 1);
/** A word without its ending, so "reports" and "reporting" find "report", and "shipped" finds "ship". */
function stem(raw) {
  let w = raw;
  if (w.length > 5 && w.endsWith("ies")) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(ss|x|ch|sh)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && /[^su]s$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith("ed")) w = w.slice(0, -2);
  if (w.length > 3 && w.at(-1) === w.at(-2) && !/[sl]$/.test(w)) w = w.slice(0, -1);
  return w.length > 4 && w.endsWith("e") ? w.slice(0, -1) : w;
}
// Words that ask a question and say nothing of what it is about. They count only when there is nothing else.
const ASKING = new Set("what when where which who whom why how did do does done was were is are am the an and or of to in on at for from with by about my me we our it that this these those have has had any all some show tell list find".split(" "));
/** How much of the question's words an entry holds, 0 to 1. The word as it is counts most, one of its other forms a little less, the whole phrase a little more. */
export function wordScore(q, hay) {
  const all = words(q), about = all.filter((w) => !ASKING.has(w)), asked = about.length ? about : all;
  if (!asked.length) return 0;
  const lower = hay.toLowerCase(), have = new Set(words(hay)), stems = new Set([...have].map(stem));
  const hit = asked.reduce((n, w) => n + (have.has(w) || (w.length > 3 && lower.includes(w)) ? 1 : stems.has(stem(w)) ? 0.9 : 0), 0) / asked.length;
  return Math.min(1, hit * 0.85 + (hit && lower.includes(q.toLowerCase().trim()) ? 0.15 : 0));
}

// ---- The time a question names ----
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MONTH = "jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?";
const iso = (y, m, d) => new Date(Date.UTC(y, m, d)).toISOString().slice(0, 10);
/** "since", "after" and "before" in front of a stretch of time turn it into an open one. */
const open = (how, from, to) => {
  const next = (day, by) => new Date(Date.parse(`${day}T00:00:00Z`) + by * 86400000).toISOString().slice(0, 10);
  if (how === "since" || how === "from") return { from };
  if (how === "after") return { from: next(to, 1) };
  if (how === "before" || how === "until") return { to: next(from, -1) };
  return { from, to };
};
const RULES = [
  [/\b(?:in |over |during |within )?(?:the )?(?:last|past|previous) (\d{1,3}) (day|week|month|year)s?\b/i, (m, y, mo, d, today) => {
    const n = +m[1], from = { day: [y, mo, d - n], week: [y, mo, d - 7 * n], month: [y, mo - n, d], year: [y - n, mo, d] }[m[2].toLowerCase()];
    return { from: iso(...from), to: today };
  }],
  [/\b(?:in |over |during |within )?(?:the )?past (week|month|year)\b/i, (m, y, mo, d, today) => ({ from: iso(...{ week: [y, mo, d - 7], month: [y, mo - 1, d], year: [y - 1, mo, d] }[m[1].toLowerCase()]), to: today })],
  [/\b(?:in |over |during )?(this|last|previous) (week|month|year)\b/i, (m, y, mo, d) => {
    const back = m[1].toLowerCase() === "this" ? 0 : 1, monday = d - ((new Date(Date.UTC(y, mo, d)).getUTCDay() + 6) % 7) - 7 * back;
    return { week: { from: iso(y, mo, monday), to: iso(y, mo, monday + 6) }, month: { from: iso(y, mo - back, 1), to: iso(y, mo - back + 1, 0) }, year: { from: iso(y - back, 0, 1), to: iso(y - back, 11, 31) } }[m[2].toLowerCase()];
  }],
  [/\byesterday\b/i, (_, y, mo, d) => ({ from: iso(y, mo, d - 1), to: iso(y, mo, d - 1) })],
  [/\btoday\b/i, (_, y, mo, d) => ({ from: iso(y, mo, d), to: iso(y, mo, d) })],
  [new RegExp(`\\b(?:(in|during|since|from|after|before|until) )?(${MONTH}),? ((?:19|20)\\d\\d)\\b`, "i"), (m) => { const k = MONTHS.findIndex((x) => x.startsWith(m[2].toLowerCase().slice(0, 3))); return open(m[1]?.toLowerCase(), iso(+m[3], k, 1), iso(+m[3], k + 1, 0)); }],
  // a month alone needs a word before it ("in May"), because "may" and "march" are also other words. It is the last one there was.
  [new RegExp(`\\b(in|during|since|from|after|before|until|last) (${MONTH})\\b`, "i"), (m, y, mo) => { const k = MONTHS.findIndex((x) => x.startsWith(m[2].toLowerCase().slice(0, 3))), yr = k > mo ? y - 1 : y; return open(m[1].toLowerCase(), iso(yr, k, 1), iso(yr, k + 1, 0)); }],
  [/\b(?:(in|during|since|from|after|before|until) )?((?:19|20)\d\d)\b/i, (m) => open(m[1]?.toLowerCase(), `${m[2]}-01-01`, `${m[2]}-12-31`)],
];
/** The time a question names, as days, and the question without it. `today` is a day like 2026-12-27. */
export function timeOf(q, today) {
  const [y, m, d] = today.split("-").map(Number);
  for (const [re, make] of RULES) {
    const hit = q.match(re);
    if (hit) return { rest: `${q.slice(0, hit.index)} ${q.slice(hit.index + hit[0].length)}`.replace(/\s+/g, " ").trim(), ...make(hit, y, m - 1, d, today) };
  }
  return { rest: q };
}

// ---- A question that goes on from the one before ----
const ON = /^(?:and|also|or|but|what about|how about|only|just|then)\b/i;
const LINKING = new Set("also else only just same then anything more so but please".split(" "));
const topicOf = (text) => words(text).filter((w) => !ASKING.has(w) && !LINKING.has(w));
/**
 * What to look for. `history` is the questions before this one, oldest first: `{ q, at }`. A question that is only a
 * time or a word or two ("and last year?", "more?"), or that starts with "and" or "what about" and is short, keeps
 * the words of the one before it, and its time unless it names another. Answers `{ q, from?, to?, fresh }`:
 * `fresh` holds the words such a question adds, which an entry has to be about.
 */
export function understand(question, history, today) {
  let was = null;
  for (const turn of [...history, { q: question }]) {
    const { rest, from, to } = timeOf(turn.q.trim(), turn.at ? turn.at.slice(0, 10) : today), topic = topicOf(rest), timed = !!(from || to);
    if (was && ((!topic.length && (rest.match(/[\p{L}\p{N}]+/gu) || []).length <= 3) || (ON.test(turn.q.trim()) && topic.length <= 4))) {
      const all = [...new Set([...was.topic, ...topic])].slice(-12);
      was = { q: all.join(" "), topic: all, fresh: topic, ...(timed ? { from, to } : { from: was.from, to: was.to }) };
    } else was = { q: timed && !topic.length ? "" : rest, topic, fresh: [], from, to };
  }
  const { topic: _topic, ...out } = was;
  return out;
}

const near = 0.6;   // how close to the best one an entry has to be, to count as an answer
const hayOf = (x) => [x.text, x.tags.join(" "), x.project, x.company, (x.skills || []).join(" "), x.kind].join("\n");
/** Of everything that matched, best first: those close to the best, and about what a follow-up question adds. */
export function closest(quotes, fresh, meaning) {
  let list = quotes;
  if (fresh.length) {
    const about = quotes.filter((x) => wordScore(fresh.join(" "), hayOf(x)) > 0);
    if (about.length || !meaning) list = about;   // found by meaning, an entry may say it in other words
  }
  return list.filter((x) => x.score >= (list[0]?.score || 0) * near);
}

const KIND_LINE = { worked: "Only what you worked on", learned: "Only what you learned", challenge: "Only what was hard" };
/** Ways to narrow an answer, or to widen it to private entries: a line, and the filter to ask again with. Only those that would change it. */
export function narrower(quotes, filter, privateLeftOut) {
  const out = [], most = (key) => { const n = new Map(); for (const x of quotes) { const k = key(x); if (k) n.set(k, (n.get(k) || 0) + 1); } return [...n].filter(([, c]) => c < quotes.length).sort((a, b) => b[1] - a[1])[0]; };
  const project = !filter.projectId && most((x) => x.projectId), kind = !filter.kind && most((x) => x.kind);
  if (project) out.push({ label: `Only ${quotes.find((x) => x.projectId === project[0]).project}`, filter: { projectId: project[0] } });
  if (kind) out.push({ label: KIND_LINE[kind[0]], filter: { kind: kind[0] } });
  if (privateLeftOut > 0 && !filter.includePrivate) out.push({ label: "Look in private entries too", filter: { includePrivate: true } });
  return out;
}

const dayText = (day) => `${+day.slice(8)} ${MONTHS[+day.slice(5, 7) - 1].replace(/^./, (c) => c.toUpperCase())} ${day.slice(0, 4)}`;
const during = ({ from, to }) => (from && to ? (from === to ? ` on ${dayText(from)}` : ` from ${dayText(from)} to ${dayText(to)}`) : from ? ` since ${dayText(from)}` : to ? ` up to ${dayText(to)}` : "");
/** The one line above the entries. A count and a time, both worked out here: nothing about the work itself is ever said in our words. */
export function lead({ total, shown, privateLeftOut, ...time }) {
  const left = privateLeftOut > 0 ? " Entries you marked private were left out." : "";
  if (!shown) return `Nothing in your log${during(time)} matches that.${left}`;
  const found = total === 1 ? "One entry matches" : `${total} entries match`;
  return `${found}${during(time)}.${total > shown ? ` These are the ${shown} closest.` : ""}${left}`;
}
