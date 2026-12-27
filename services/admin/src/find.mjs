// Find anything: one box over users, cases, chats, posts, newsletters, templates, journeys, the roadmap, leads,
// the library and the console's own pages. The token and group are checked in handler.mjs. It reads through the
// same functions the pages use and gives back a short line each. What was read is kept for half a minute, so
// typing does not read the tables once per letter. A case is not found by its address, and shows none.
import { bad, line, ok, soft } from "./kit.mjs";
import { PLANS } from "./plan.mjs";

const PER_KIND = 8, MAX = 40, KEEP_MS = 30000;
const cut = (v, n = 140) => { const s = line(v, 4000); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const plain = (s) => String(s ?? "").toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

// things to do, by the words a person may type
const HELP = [
  ["email", "Stop or start all email", "email", "switch pause off on sending"], ["journeys", "Make an email journey", "journeys", "automation automatic follow up drip"], ["templates", "Change the welcome email", "templates", "words signup"], ["templates", "Change the sign-in code email", "templates", "login otp"],
  ["newsletter", "Write a newsletter", "newsletter", "send campaign"], ["users", "Invite someone", "users", "account add person beta"], ["users", "Export the list as a file", "users", "csv download"], ["blog", "Write a post", "blog", "article publish"], ["blog", "When does a post go live?", "blog", "rebuild site publish wait"],
  ["roadmap", "Mark a card as done", "roadmap", "ship changelog finish"], ["costs", "See this month's bill", "costs", "aws money price budget"], ["usage", "See how much is used", "usage", "limits tables"], ["health", "Is everything working?", "health", "errors slow down status"], ["activity", "See what was done here", "activity", "log history"],
  ["analytics", "See where visitors come from", "analytics", "traffic country source"], ["outreach", "Add someone to reach", "outreach", "lead contact"], ["pictures", "Upload a picture", "pictures", "image gif video library"], ["cases", "Save an answer to use again", "cases", "canned reply snippet"],
];
// kind: [where from, section, the words it goes by, other words, how it reads]
const KINDS = {
  user: ["users", "users", (p) => [p.name, p.email], (p) => [...p.tags, ...p.segments, p.country], (p) => ({ title: p.name || p.email, detail: [p.name && p.email, p.plan !== "free" && PLANS[p.plan], p.stageName].filter(Boolean).join(" · "), id: p.email })],
  case: ["cases", "cases", (c) => [c.ref, c.name], (c) => [c.message, c.category], (c) => ({ title: `${c.ref} ${cut(c.name, 80) || "No name"}`, detail: cut(`${c.status === "new" ? "Open" : "Closed"} · ${c.message}`), id: c.id })],
  chat: ["chats", "support", (t) => [t.email], () => [], (t) => ({ title: t.email || "A person in the app", detail: `Chat in the app · ${t.status}`, id: t.id })],
  post: ["posts", "blog", (p) => [p.title], (p) => [p.description, p.tag], (p) => ({ title: cut(p.title), detail: p.status === "published" ? "Published post" : "Draft post", id: p.slug })],
  newsletter: ["campaigns", "newsletter", (c) => [c.subject], () => [], (c) => ({ title: cut(c.subject), detail: c.state === "sent" ? "Sent newsletter" : c.state === "sending" ? "Newsletter, still sending" : "Draft newsletter", id: c.id })],
  template: ["templates", "templates", (t) => [t.name, t.subject], (t) => [t.kind], (t) => ({ title: cut(t.name), detail: cut(`Template · ${t.subject}`), id: t.id })],
  journey: ["journeys", "journeys", (j) => [j.name], () => [], (j) => ({ title: cut(j.name), detail: `Journey · ${j.on ? "on" : "off"}`, id: j.id })],
  roadmap: ["roadmap", "roadmap", (c) => [c.title], (c) => [c.note, c.details, ...(c.tags || [])], (c) => ({ title: cut(c.title), detail: cut(c.note), id: c.id })],
  changelog: ["changelog", "changelog", (s) => [s.title], (s) => [...(s.points || []), ...(s.items || []).flatMap((i) => [i.title, i.note])], (s) => ({ title: cut(s.title), detail: cut(s.date, 10), id: s.id })],
  lead: ["leads", "outreach", (l) => [l.name, l.email], (l) => [l.found, l.why, l.notes], (l) => ({ title: cut(l.name), detail: cut(`Lead · ${l.stageName}${l.found ? ` · ${l.found}` : ""}`), id: l.id })],
  media: ["media", "pictures", (m) => [m.name, m.alt], (m) => [m.folder, ...m.tags], (m) => ({ title: cut(m.alt || m.name), detail: cut(`${m.kind}${m.folder ? ` · ${m.folder}` : ""}`), id: m.id })],
  note: ["notes", "guestbook", (n) => [n.message], () => [], (n) => ({ title: cut(n.message), detail: "Guestbook note", id: n.id })],
  help: ["help", "", (h) => [h[1]], (h) => [h[3]], (h) => ({ title: h[1], detail: "Go there", id: h[0], section: h[2] })],
};
// filter: value => { kind: test }. A kind that is not named cannot match it.
const STAGE_WORDS = ["active", "quiet", "away", "never", "invited", "newsletter", "left"];
const FILTERS = {
  is: (v) => (v === "paid" ? { user: (p) => p.plan !== "free" } : ["premium", "pro", "plus", "free"].includes(v) ? { user: (p) => p.plan === (v === "pro" ? "premium" : v) } : v === "power" ? { user: (p) => p.power } : STAGE_WORDS.includes(v) ? { user: (p) => p.stage === v }
    : v === "draft" ? { post: (p) => p.status === "draft", newsletter: (c) => !c.state || c.state === "draft", changelog: (s) => s.status === "draft" } : v === "published" ? { post: (p) => p.status === "published", changelog: (s) => s.status === "published" }
    : ["on", "off"].includes(v) ? { journey: (j) => j.on === (v === "on") } : null),
  country: (v) => (/^[a-z]{2}$/.test(v) ? { user: (p) => p.country.toLowerCase() === v } : null),
  case: (v) => (v === "open" ? { case: (c) => c.status === "new" } : v === "closed" ? { case: (c) => c.status === "closed" } : v === "high" ? { case: (c) => c.priority === "high" && c.status === "new" } : null),
  tag: (v) => (v ? { user: (p) => p.tags.some((t) => plain(t) === v), roadmap: (c) => (c.tags || []).some((t) => plain(t) === v), media: (m) => m.tags.some((t) => plain(t) === v) } : null),
  label: (v) => (v ? { user: (p) => p.segments.includes(v) } : null), source: (v) => (v ? { user: (p) => p.source === v } : null), lead: (v) => (v ? { lead: (l) => l.stage === v } : null),
  in: (v) => (Object.hasOwn(KINDS, v) ? { [v]: () => true } : null),
};

/** Is `a` one wrong, missing, extra or swapped letter away from `b`? */
export function near(a, b) {
  if (a === b) return true;
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x.length > 1 && x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
// how well one word fits one text: the whole of it, its start, the start of a word, anywhere, or one letter off
function fit(word, text) {
  if (!text) return 0;
  if (text === word) return 100;
  if (text.startsWith(word)) return 80;
  const at = text.indexOf(word);
  if (at > 0) return /[a-z0-9]/.test(text[at - 1]) ? 35 : 60;
  if (word.length < 4) return 0;
  // the start of a longer word counts too, so a slip shows results while the word is still being typed
  return text.split(/[^a-z0-9]+/).some((t) => near(word, t) || (t.length > word.length && near(word, t.slice(0, word.length)))) ? 20 : 0;
}
const score = (words, main, more) => {
  let sum = 0;
  for (const w of words) { const best = Math.max(...main.map((t) => fit(w, t)), ...more.map((t) => fit(w, t) * 0.5), 0); if (!best) return 0; sum += best; }
  const whole = words.join(" ");
  return sum / words.length + (words.length > 1 && main.some((t) => t.includes(whole)) ? 20 : 0);
};
/** `sources`: a function for each of the lists named in KINDS, but help. `roadmap` gives { roadmap, changelog }. */
export function makeFind(sources) {
  let kept = { at: 0, data: null };
  const read = async () => {
    if (kept.data && Date.now() - kept.at < KEEP_MS) return kept.data;
    const names = Object.keys(sources), lists = await Promise.all(names.map((k) => soft(`find ${k}`, sources[k])));
    const data = { help: HELP, ...Object.fromEntries(names.map((k, i) => [k, lists[i] || []])) };
    data.changelog = data.roadmap?.changelog || []; data.roadmap = data.roadmap?.roadmap || [];
    kept = { at: Date.now(), data };
    return data;
  };
  const find = async (body) => {
    const q = typeof body.q === "string" ? body.q.trim().slice(0, 120) : "", filters = [], tests = [], unknown = [], words = [];
    for (const part of q.match(/[a-z]+:"[^"]*"|\S+/gi) || []) {
      const m = part.match(/^([a-z]+):"?([^"]*)"?$/i), key = m?.[1].toLowerCase(), value = m && plain(m[2]);
      if (!m || !Object.hasOwn(FILTERS, key)) { words.push(plain(part)); continue; }
      const test = FILTERS[key](value);
      if (test) { filters.push({ key, value: m[2] }); tests.push(test); } else unknown.push(part);
    }
    if (!tests.length && words.join("").length < 2) return unknown.length ? ok({ results: [], filters, unknown }) : bad("Type at least two letters.");
    const data = await read(), found = [];
    for (const [kind, [from, section, main, more, shape]] of Object.entries(KINDS)) {
      if (!tests.every((t) => t[kind])) continue;
      const hits = [];
      for (const r of data[from] || []) {
        if (!tests.every((t) => t[kind](r))) continue;
        const points = words.length ? score(words, main(r).map(plain), more(r).map(plain)) : 50;
        if (points) hits.push({ points, r });
      }
      hits.sort((a, b) => b.points - a.points);
      for (const { points, r } of hits.slice(0, PER_KIND)) { const s = shape(r); if (s.id) found.push({ points: points - (kind === "help" ? 5 : 0), kind, title: s.title, detail: s.detail || "", section: s.section || section, id: s.id }); }
    }
    return ok({ results: found.sort((a, b) => b.points - a.points).slice(0, MAX).map(({ points, ...r }) => r), filters, unknown });
  };
  find.forget = () => { kept = { at: 0, data: null }; };
  return find;
}
