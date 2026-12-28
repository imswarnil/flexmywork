// A practice interview: which questions are asked, when one is asked again, and what can be said about an answer.
// Fixed rules, no model, and nothing is made up: every question stands on a line of the posting, of the resume that was
// sent, of the profile or of a project, or is one of the few that every interview has. What is said about an answer is
// only what can be counted in its words. No imports but the word list, so the app runs the same file for a guest.
//
//   ask({ job, themes, resume, profile, projects, recent, kind, count, seed })   the questions
//   again(question, answer)                                                       the one thing to ask further, or null
//   look(question, answer, backing)                                               what was in the answer, and what to work on
//
// A model goes behind `ask` and `again` (interview.mjs calls them in one place each, with what may leave us). `look`
// stays as it is: a count needs no model, and nobody has to believe it.
import { mainWords } from "./prepare-words.mjs";

export const KINDS = ["mixed", "technical", "about"];
export const LENGTHS = [5, 8, 12];

/** The same shuffle for the same seed, so that a session can be made again and another one is different. */
function shuffled(list, seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const next = () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) { const k = Math.floor(next() * (i + 1)); [out[i], out[k]] = [out[k], out[i]]; }
  return out;
}
const short = (text, max) => { const t = String(text || "").replace(/\s+/g, " ").trim(); if (t.length <= max) return t; const cut = t.slice(0, max - 1); return `${cut.slice(0, cut.lastIndexOf(" ") > max / 2 ? cut.lastIndexOf(" ") : max - 1)}…`; };
const bare = (text) => String(text || "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[*_]{1,2}(?=\S)|(?<=\S)[*_]{1,2}/g, "").replace(/\s+/g, " ").trim();

const WORK = ["experience", "projects", "side", "opensource"];
/** What a saved resume says, from the editor's own document: the jobs in it and its lines. Anything hidden, or not as expected, is left out. */
export function readResume(doc) {
  const jobs = [], lines = [];
  for (const s of Array.isArray(doc?.sections) ? doc.sections : []) {
    if (!s || s.hidden || !WORK.includes(s.kind)) continue;
    for (const i of Array.isArray(s.items) ? s.items : []) {
      if (!i || i.hidden) continue;
      const title = bare(i.title), org = bare(i.org);
      if (s.kind === "experience" && org) jobs.push({ title, org });
      for (const b of Array.isArray(i.bullets) ? i.bullets : []) { const text = bare(b?.text); if (!b?.hidden && text.length >= 20) lines.push({ text, at: org || title, entryId: typeof b.from?.id === "string" ? b.from.id : "" }); }
    }
  }
  return { jobs, lines };
}

// The few that nearly every interview has. `about`: they ask who you are. `story`: they ask what you did.
const COMMON = [
  ["story", "Tell me about a time something you did went wrong. What happened next?"],
  ["story", "Tell me about a time you disagreed with someone at work. How did it end?"],
  ["story", "Tell me about a time you had too little time. What did you leave out?"],
  ["story", "Tell me about a time you had to learn something fast."],
  ["story", "Tell me about a time you changed your mind about something at work."],
  ["story", "What piece of work would you like to do over, and why?"],
  ["about", "What are you better at than most people you have worked with?"],
  ["about", "What are you working on getting better at?"],
  ["about", "What do you need from the people you work with?"],
];
const ASK_SKILL = [(n) => `Tell me about a time you used ${n}.`, (n) => `What is the hardest thing you have done with ${n}?`, (n) => `Where did you use ${n} last, and what was your part?`];
const ASK_LINE = [(t) => `Your resume says: "${t}" What was your own part in that?`, (t) => `Your resume says: "${t}" How did you know that it worked?`, (t) => `Your resume says: "${t}" What would you do differently today?`];
const ASK_PROJECT = [(n) => `Walk me through ${n}. What was the problem, and what did you do about it?`, (n) => `What was the hardest decision in ${n}?`];

/**
 * `count` questions, in the order they are asked: { id, type: story | about | closing, q, from, themeId?, skill?, backing: [entry ids] }.
 * What the person cannot answer yet comes before what they marked as ready.
 */
export function ask({ job, written = [], themes = [], resume = { jobs: [], lines: [] }, profile = {}, projects = [], recent = [], kind = "mixed", count = 8, seed = "" }) {
  const mix = (list, salt) => shuffled(list, `${seed} ${salt}`), pick = (list, i) => list[i % list.length], turn = shuffled([0, 1, 2], seed)[0];
  const at = job.company ? ` at ${job.company}` : "", ids = (t) => t.evidence.map((e) => e.entry.id);
  const opening = [{ type: "about", q: "Tell me about yourself. Start with what you do now.", from: "Asked in nearly every interview" }];
  const closing = [{ type: "closing", q: `That is all from me. What would you like to ask${job.company ? ` about ${job.company}` : ""}?`, from: "Asked in nearly every interview" }];
  const asked = mix(themes, "themes").sort((a, b) => Number(a.ready) - Number(b.ready));
  const skills = asked.filter((t) => t.kind === "skill").map((t, i) => ({ type: "story", q: pick(ASK_SKILL, i + turn)(t.title), from: "From the posting", themeId: t.id, skill: t.title, backing: ids(t) }));
  const tailored = mix(written, "written").map((x) => ({ type: /^(why|what (?:draws|interests|attracts))\b/i.test(x.q) ? "about" : "story", q: x.q, from: "Written for this job", backing: x.from || [] }));
  const duties = asked.filter((t) => t.kind !== "skill").map((t) => ({ type: "story", q: `The posting says: "${short(t.title, 200)}" What have you done like that?`, from: "From the posting", themeId: t.id, backing: ids(t) }));
  const lines = mix(resume.lines, "lines").map((l, i) => ({ type: "story", q: pick(ASK_LINE, i + turn)(short(l.text, 220)), from: l.at ? `From your resume, ${short(l.at, 60)}` : "From your resume", backing: l.entryId ? [l.entryId] : [] }));
  const built = mix(projects, "projects").map((p, i) => ({ type: "story", q: pick(ASK_PROJECT, i + turn)(p.name), from: "From your projects", backing: p.entries || [] }));
  const lately = recent.length ? [{ type: "story", q: "What did you finish lately that you are proud of?", from: "From your log", backing: recent }] : [];
  const why = [{ type: "about", q: `Why do you want to be ${/^[aeiou]/i.test(job.title) ? "an" : "a"} ${job.title}${at}?`, from: "Asked in nearly every interview" }];
  if (resume.jobs.length > 1) why.push({ type: "about", q: `You went from ${short(resume.jobs[1].org, 60)} to ${short(resume.jobs[0].org, 60)}. Why did you make that move?`, from: "From your resume" });
  if (profile.targetRole && profile.targetRole.toLowerCase() !== job.title.toLowerCase()) why.push({ type: "about", q: `Your profile says you are going for ${short(profile.targetRole, 80)}. How does this job fit that?`, from: "From your profile" });
  const common = mix(COMMON, "common").map(([type, q]) => ({ type, q, from: "Asked in many interviews" }));

  // Which piles are drawn from, one each in turn until there are enough.
  const piles = kind === "technical" ? [tailored, skills, lines, duties, built] : kind === "about" ? [why, common.filter((c) => c.type === "about"), common.filter((c) => c.type === "story"), lately] : [tailored, lines, tailored.slice(1).length ? [] : skills, why, duties, common, built, lately];
  const first = kind === "technical" ? [] : opening, room = Math.max(0, count - first.length - 1), body = [];
  for (let i = 0; body.length < room && piles.some((p) => p[i]); i += 1) for (const p of piles) if (p[i] && body.length < room) body.push(p[i]);
  for (const c of common) if (body.length < room && !body.includes(c)) body.push(c);   // a posting with nothing in it
  for (const w of why) if (body.length < room && !body.includes(w)) body.push(w);
  return [...first, ...body, ...closing].map((q, i) => ({ id: `q${i + 1}`, ...q, backing: [...new Set(q.backing || [])].slice(0, 3) }));
}

// ---- What is in an answer. These read English. ----
const count = (text, re) => (text.match(re) || []).length;
const RESULT = /\b(as a result|which meant|in the end|ended up|so that|led to|went (?:from|down|up)|(?:cut|reduced|lowered|raised|increased|improved|doubled|halved|saved|sped|dropped|fixed|solved|shipped|launched|delivered|released|won|closed|removed|stopped)\b|it (?:works|worked)|no (?:downtime|errors|incidents)|(?:faster|cheaper|fewer|less|shorter|safer|nobody|no one)\b|so (?:that )?(?:now|people|everyone|everybody|they|customers|users|the team)\b|the result\b)/i;
const NUMBER = /\d|\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundreds?|thousands?|millions?|dozens?|half|twice|double[ds]?|halved|percent)\b/i;
const FILLERS = [["um", /\bu+m+\b/gi], ["uh", /\b(?:u+h+|e+r+m*)\b/gi], ["you know", /\byou know\b/gi], ["basically", /\bbasically\b/gi], ["actually", /\bactually\b/gi], ["sort of", /\bsort of\b/gi], ["kind of", /\bkind of\b/gi], ["I mean", /\bi mean\b/gi], ["literally", /\bliterally\b/gi]];
const SHORT = 40, LONG = 280, THIN = 20;   // words. Spoken at a normal pace, 40 is under twenty seconds and 280 is over two minutes

/** What one answer has in it. */
export function weigh(text) {
  const t = String(text || ""), i = count(t, /\bI(?:'(?:ve|m|d|ll))?\b/g) + count(t, /(?:^|[.!?]\s+|\band )i(?='|\s)/g), we = count(t, /\b(?:we|our|us)\b/gi);
  return { words: count(t, /[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu), own: i > 0, team: we > 0 && !i, result: RESULT.test(t), number: NUMBER.test(t), questions: count(t, /\?/g),
    fillers: FILLERS.map(([word, re]) => ({ word, times: count(t, re) })).filter((f) => f.times) };
}

/** One thing to ask further, the way a person across the table would. Only about a story, and only once. */
export function again(question, answer) {
  if (question.type !== "story" || !answer) return null;
  const w = weigh(answer);
  if (w.words < THIN) return "Can you say a little more? What was going on, and what did you do?";
  if (w.team) return "You said we. What was your own part in it?";
  if (!w.result) return "And what came of it?";
  if (!w.number) return "Can you put a number on that? How many, how much, or how long?";
  return null;
}

/**
 * `backing` is the entries of the log that stand behind the question: { id, date, text }. `unsaid` are those the answer
 * did not touch. `work` is what to do about it, in plain words, the most telling first; empty when there is nothing to say.
 */
export function look(question, answer, backing = []) {
  const w = weigh(answer), said = new Set(mainWords(answer)), work = [];
  const touched = (e) => { const k = mainWords(e.text), hit = k.filter((x) => said.has(x)).length; return hit >= Math.min(3, k.length) && hit / k.length >= 0.2; };
  const unsaid = answer ? backing.filter((e) => !touched(e)) : backing, story = question.type === "story";
  if (!answer) work.push(backing.length ? "You passed on this one. Your log has something for it." : "You passed on this one. Write down three lines you could say.");
  else if (question.type === "closing") { if (!w.questions) work.push("Bring two or three questions of your own. Having none reads as not caring."); }
  else {
    if (w.words < SHORT) work.push(`${w.words} ${w.words === 1 ? "word" : "words"} is over in a few seconds. ${story ? "Start with what was going on, so they can follow." : "Add one example."}`);
    if (story && !w.own) work.push(w.team ? "You only said we. Say what you did yourself." : "Say what you did yourself, starting with I.");
    if (story && !w.result) work.push("We did not find what came of it. End on that.");
    else if (story && !w.number) work.push("Put a number on it: how many, how much, or how long.");
    if (w.words > LONG) work.push(`${w.words} words takes over two minutes to say. Keep the one part they need.`);
    const n = w.fillers.reduce((a, f) => a + f.times, 0);
    if (n >= 3 && n / w.words > 0.02) work.push(`You said ${w.fillers.map((f) => `"${f.word}"`).join(", ")} ${n} times. A pause is better.`);
    if (story && backing.length && unsaid.length === backing.length) work.push("Your log has work that answers this, and you did not bring it up.");
  }
  return { ...w, story, unsaid: unsaid.map((e) => e.id), work };
}
