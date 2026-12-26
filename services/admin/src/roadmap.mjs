// The roadmap and the changelog, kept as one row, `#content` (services/DATA.md, section 4). The token and
// group are checked in handler.mjs.
//
//   board    what the public API hands to the site: open public cards and published entries, nothing else
//   cards    every card with all of it (place on the canvas, priority, private and finished ones). Console only
//   drafts   changelog entries still being written. Console only
//
// So the public side cannot show something by mistake: what is not public is not in the field it reads.
// A missing board means: show what the site was built with.
import { fenced, youtube } from "../../api/src/emails/md.mjs";
import { bad, day, gone, isDate, line, no, ok, ourPicture, parse, row, save, words, DAY } from "./kit.mjs";

const STATES = ["later", "planned", "building"], CARD_TYPES = ["feature", "bug", "improvement", "idea"], TAGS = ["new", "improved", "fixed"], STATUSES = ["idea", "planned", "building", "testing", "done"], PRIORITIES = ["low", "normal", "high"];
const KIND_OF = { feature: "plan", improvement: "plan", bug: "fix", idea: "idea" }, TYPE_OF = { plan: "feature", fix: "bug", idea: "idea" };   // `kind` is what the site was first built with
const STATE_OF = { idea: "later", planned: "planned", building: "building", testing: "building" }, STATUS_OF = { later: "idea", planned: "planned", building: "building" };
const ID = /^[a-z0-9-]{1,40}$/, MAX_CARDS = 120, MAX_ENTRIES = 200, MAX_ROW = 360 * 1024, PLACE = 20000;   // a row can hold 400 KB
const slug = (s) => line(s, 60).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40).replace(/-$/, "");
const LOG_PIC = /!\[([^\]]*)\]\((https:\/\/flexmywork\.com\/media\/[A-Za-z0-9][A-Za-z0-9/_.-]*)(?:#(?:wide|full))?\)/g;
// what the public page shows of an entry's words: plain lines, and the pictures on their own
function pointsOf(md) {
  const lines = md.split("\n"), out = [];
  for (let i = 0; i < lines.length; i++) { const f = lines[i].startsWith(":::") ? fenced(lines, i) : null; if (!f) { out.push(lines[i]); continue; } if (["title", "card", "cols"].includes(f.name)) out.push(...f.lines); i = f.next - 1; }
  return out.join("\n").replace(LOG_PIC, "").split("\n").map((l) => l.replace(/^\s*(#{1,4}|[-*]|\d+\.|>)\s+/, "").replace(/\[([^\]]+)\]\([^)\s]*\)/g, "$1").replace(/[*`]/g, "")).filter((l) => !/^\s*(-{3,}|\|.*)?\s*$/.test(l)).map((l) => line(l, 240)).filter(Boolean).slice(0, 12);
}
const video = (v) => { const id = youtube(v); return id ? `https://www.youtube.com/watch?v=${id}` : ""; };
const place = (v) => (Number.isFinite(v) ? Math.round(Math.max(-PLACE, Math.min(PLACE, v))) : undefined);
const trim = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== null && !(Array.isArray(v) && !v.length)));

/** One card as it is kept. What the sender left out keeps the value it had, so an older page cannot wipe a newer field. */
function cleanCard(c, old, id) {
  const has = (k) => c[k] !== undefined, take = (k, v) => (has(k) ? v : old?.[k]);
  const type = CARD_TYPES.includes(c.type) ? c.type : TYPE_OF[c.kind] || (has("kind") ? "feature" : old?.type || "feature");
  let status = STATUSES.includes(c.status) ? c.status : undefined, state = STATES.includes(c.state) ? c.state : undefined;
  if (!status) status = old?.status && (state === undefined || state === old.state || old.status === "done") ? old.status : STATUS_OF[state] || (has("state") ? "planned" : old?.status || "planned");
  if (!state) state = has("state") ? "planned" : (STATUSES.includes(c.status) && STATE_OF[c.status]) || old?.state || "planned";
  return { id, title: line(c.title ?? old?.title, 80), note: line(take("note", c.note), 240), kind: KIND_OF[type], type, state, release: line(take("release", c.release), 40), status, public: has("public") ? c.public !== false : old?.public !== false,
    ...trim({ priority: take("priority", PRIORITIES.includes(c.priority) ? c.priority : undefined), start: take("start", isDate(c.start) ? c.start : undefined), due: take("due", isDate(c.due) ? c.due : undefined),
      tags: take("tags", [...new Set((Array.isArray(c.tags) ? c.tags : []).map((t) => line(t, 24)).filter(Boolean))].slice(0, 8)), cover: take("cover", ourPicture(c.cover)), video: take("video", video(c.video)), details: take("details", words(c.details, 3000)),
      x: take("x", place(c.x)), y: take("y", place(c.y)), doneAt: old?.doneAt, logId: old?.logId, was: old?.was }) };
}
function cleanEntry(s, old, id) {
  const has = (k) => s[k] !== undefined, take = (k, v) => (has(k) ? v : old?.[k]), text = words(s.body, 6000);
  const pictures = [...text.matchAll(LOG_PIC)].slice(0, 8).map((m) => ({ url: m[2], alt: line(m[1], 160) })).filter((p) => !p.url.includes(".."));
  return { id, date: isDate(s.date) ? s.date : day(), title: line(s.title, 100), points: text ? pointsOf(text) : (Array.isArray(s.points) ? s.points : []).map((p) => line(p, 240)).filter(Boolean).slice(0, 12),
    tags: [...new Set((Array.isArray(s.tags) ? s.tags : []).filter((t) => TAGS.includes(t)))], ...(text ? { body: text, pictures } : {}), status: s.status === "draft" ? "draft" : "published",
    ...trim({ cover: take("cover", ourPicture(s.cover)), video: take("video", video(s.video)), fromCard: take("fromCard", ID.test(s.fromCard || "") ? s.fromCard : undefined) }) };
}
// what a finished card says in the changelog. The same card always gives the same words, so an edit can be told later.
const entryOf = (c, id, draft) => cleanEntry({ title: c.title, date: day(), body: c.details || c.note, tags: [c.type === "bug" ? "fixed" : c.type === "improvement" ? "improved" : "new"], cover: c.cover, video: c.video, fromCard: c.id, status: draft ? "draft" : "published" }, null, id);
const freeId = (base, taken) => { let id = base || "item", n = 2; while (taken.has(id)) id = `${(base || "item").slice(0, 36)}-${n++}`; return id; };
/** Marks a card done and gives it one changelog entry, once. Changes both lists in place. */
function finish(card, entries, draft) {
  if (card.status !== "done") { card.was = card.status; card.status = "done"; }
  card.doneAt ||= new Date().toISOString();
  const have = entries.find((e) => e.fromCard === card.id || (card.logId && e.id === card.logId));
  if (have || card.logId) { card.logId ||= have.id; return { entry: have || null, made: false }; }   // an entry the owner deleted is not made again
  const entry = entryOf(card, freeId(card.id, new Set(entries.map((e) => e.id))), draft);
  entries.push(entry); card.logId = entry.id;
  return { entry, made: true };
}

const byDate = (a, b) => String(b.date).localeCompare(String(a.date));
const older = (c) => ({ status: STATUS_OF[c.state] || "planned", public: true, ...c });   // a card saved before cards had more to them
function read(r) {
  const board = parse(r?.board, null);
  if (!board) return null;
  const entries = [...parse(r.drafts, []).map((e) => ({ ...e, status: "draft" })), ...(board.changelog || []).map((e) => ({ ...e, status: "published" }))].sort(byDate);
  return { cards: (r.cards ? parse(r.cards, board.roadmap) : board.roadmap || []).map(older), entries };
}
const publicCard = ({ x, y, priority, public: _p, doneAt, logId, was, ...c }) => c;
const publicEntry = ({ status, ...e }) => e;
async function write(r, cards, entries) {
  entries.sort(byDate);
  const at = new Date().toISOString(), fields = { board: JSON.stringify({ roadmap: cards.filter((c) => c.public && c.status !== "done").map(publicCard), changelog: entries.filter((e) => e.status === "published").map(publicEntry) }),
    drafts: JSON.stringify(entries.filter((e) => e.status === "draft")), cards: JSON.stringify(cards) };
  if (Object.values(fields).reduce((n, t) => n + Buffer.byteLength(t), 0) > MAX_ROW) return { out: no("The roadmap and changelog are too big to save. Shorten some details, or delete old cards.") };
  // read, changed and written back: if someone saved in between, say so rather than undo their work
  try { await save("#content", { ...fields, updatedAt: at }, r?.updatedAt ? { when: "updatedAt = :was", values: { ":was": r.updatedAt } } : {}); }
  catch (err) { if (gone(err)) return { out: no("Someone saved the roadmap a moment ago. Refresh and try again.") }; throw err; }
  return { board: { roadmap: cards, changelog: entries }, updatedAt: at };
}
/** The roadmap and every changelog entry, drafts too: what the console's search reads. */
export async function boardRows() { const b = read(await row("#content")); return b && { roadmap: b.cards, changelog: b.entries }; }
export async function contentRead() {
  const [r, votes] = await Promise.all([row("#content"), row("#votes")]), b = read(r);
  return ok({ board: b && { roadmap: b.cards, changelog: b.entries }, updatedAt: r?.updatedAt || null, votes: Object.fromEntries(Object.entries(votes || {}).filter(([k, v]) => k !== "email" && typeof v === "number")) });
}
export async function contentWrite(body) {
  if (!Array.isArray(body.roadmap) || !Array.isArray(body.changelog) || body.roadmap.length > MAX_CARDS || body.changelog.length > MAX_ENTRIES) return bad("That could not be saved.");
  const r = await row("#content"), b = read(r), find = (list, id) => list?.find((x) => x.id === id);
  const all = (list, had, make, base) => {
    const ids = new Set(), out = [];
    for (const x of list) { if (!x || typeof x !== "object") continue; const given = ID.test(x.id || ""), id = freeId(given ? x.id : slug(x.title) || base, ids), made = make(x, given && id === x.id ? find(had, id) : undefined, id); if (made.title) { ids.add(id); out.push(made); } }
    return out;
  };
  const cards = all(body.roadmap, b?.cards, cleanCard, "card"), entries = all(body.changelog, b?.entries, cleanEntry, "entry");
  for (const c of cards) if (c.status === "done") { if (!c.was) { const old = find(b?.cards, c.id); if (old && old.status !== "done") c.was = old.status; } finish(c, entries, false); } else { delete c.doneAt; delete c.logId; delete c.was; }
  const w = await write(r, cards, entries);
  return w.out || ok(w);
}

// ---- One card at a time ----
async function change(fn) {
  const r = await row("#content"), b = read(r);
  if (!b) return no("Save the roadmap once first. Until then the site shows the one it was built with.");
  const did = fn(b.cards, b.entries);
  if (did.statusCode) return did;
  const w = await write(r, did.cards || b.cards, did.entries || b.entries);
  return w.out || ok({ ...did.answer, board: w.board });
}
export const cardWrite = (body) => change((cards, entries) => {
  const i = body.id ? cards.findIndex((c) => c.id === body.id) : -1;
  if (body.id && i < 0) return bad("Unknown card.");
  if (i < 0 && cards.length >= MAX_CARDS) return no(`Keep ${MAX_CARDS} cards at most.`);
  const id = i < 0 ? freeId(slug(body.title) || "card", new Set(cards.map((c) => c.id))) : body.id, card = cleanCard(body, cards[i], id);
  if (!card.title) return bad("Give the card a title.");
  if (card.status === "done") { if (cards[i] && cards[i].status !== "done") card.was = cards[i].status; finish(card, entries, false); } else { delete card.doneAt; delete card.logId; delete card.was; }
  if (i < 0) cards.push(card); else cards[i] = card;
  return { answer: { card } };
});
export const cardRemove = (body) => change((cards) => { const left = cards.filter((c) => c.id !== body.id); return left.length === cards.length ? bad("Unknown card.") : { cards: left, answer: {} }; });
export const cardDone = (body) => change((cards, entries) => { const card = cards.find((c) => c.id === body.id); return card ? { answer: { card, ...finish(card, entries, body.draft === true) } } : bad("Unknown card."); });
export const cardUndo = (body) => change((cards, entries) => {
  const card = cards.find((c) => c.id === body.id);
  if (!card || card.status !== "done") return bad("That card is not done.");
  const entry = entries.find((e) => e.id === card.logId || e.fromCard === card.id), made = entry && entryOf(card, entry.id, false);
  const same = entry && ["title", "body", "cover", "video"].every((k) => (entry[k] || "") === (made[k] || "")) && String(entry.tags) === String(made.tags);
  if (entry && !same) { entry.status = "draft"; delete entry.fromCard; }   // edited since: the words are the owner's, so they stay, unpublished and on their own
  card.status = STATUSES.includes(card.was) && card.was !== "done" ? card.was : STATUS_OF[card.state] || "building";
  delete card.was; delete card.doneAt; delete card.logId;
  return { entries: same ? entries.filter((e) => e !== entry) : entries, answer: { card, entryIs: !entry ? "none" : same ? "removed" : "draft" } };
});
export async function cardsPlace(body) {
  if (!Array.isArray(body.places) || !body.places.length || body.places.length > MAX_CARDS) return bad("Nothing to place.");
  let placed = 0;
  const out = await change((cards) => { for (const p of body.places) { const c = cards.find((x) => x.id === p?.id), x = place(p?.x), y = place(p?.y); if (c && x !== undefined && y !== undefined) { c.x = x; c.y = y; placed += 1; } } return { answer: {} }; });
  return out.statusCode === 200 ? ok({ placed }) : out;
}

// ---- The calendar ----
/** `posts` and `campaigns` give the rows of those pages (handler.mjs). */
export async function calendar(q, { posts, campaigns }) {
  const now = Date.now(), from = isDate(q?.from) ? q.from : day(now - 15 * DAY), to = isDate(q?.to) ? q.to : day(Date.parse(from) + 45 * DAY);
  if (to < from || Date.parse(to) - Date.parse(from) > 370 * DAY) return bad("Choose a year at most.");
  const [b, p, c] = await Promise.all([boardRows(), posts(), campaigns()]), items = [];
  const put = (date, kind, id, title, section, status) => { const d = String(date || "").slice(0, 10); if (isDate(d) && d >= from && d <= to) items.push({ date: d, kind, id, title: line(title, 120), section, status }); };
  for (const x of b?.roadmap || []) { put(x.start, "start", x.id, x.title, "roadmap", x.status); put(x.due, "due", x.id, x.title, "roadmap", x.status); put(x.doneAt, "done", x.id, x.title, "roadmap", x.status); }
  for (const e of b?.changelog || []) put(e.date, "changelog", e.id, e.title, "changelog", e.status);
  for (const x of p || []) put(x.date, "post", x.slug, x.title, "blog", x.status);
  for (const x of c || []) if (x.state === "sent" || x.state === "sending") put(x.sentAt, "newsletter", x.id, x.subject, "newsletter", x.state);
  return ok({ from, to, items: items.sort((a, z) => a.date.localeCompare(z.date) || a.kind.localeCompare(z.kind)) });
}
