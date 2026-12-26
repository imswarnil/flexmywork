// The roadmap and the changelog, kept as one row, `#content` (services/DATA.md, section 4). The token and
// group are checked in handler.mjs.
//
//   board    what the public API hands to the site: open public cards and published entries, nothing else
//   cards    every card with all of it (place on the canvas, priority, private and finished ones). Console only
//   drafts   releases that are planned, not out yet. Console only
//
// The changelog is a list of RELEASES. A release is made first, with a name and a date; then roadmap cards and
// fixes are put in it, as `items`. A card is in one release at most, and the release's list is the one place that
// says so: the card's `logId` and `release` (the words people read on the roadmap) are worked out from it. An item
// follows its card until the owner writes over it (`own`). A video or a demo belongs to an item, never to a release.
// The site gets a release once it is published, and in it only what is done.
//
// So the public side cannot show something by mistake: what is not public is not in the field it reads.
// A missing board means: show what the site was built with.
import { fenced, youtube } from "../../api/src/emails/md.mjs";
import { bad, day, gone, isDate, line, no, ok, ourPicture, parse, row, save, words, DAY } from "./kit.mjs";

const STATES = ["later", "planned", "building"], CARD_TYPES = ["feature", "bug", "improvement", "idea"], TAGS = ["new", "improved", "fixed"], STATUSES = ["idea", "planned", "building", "testing", "done"], PRIORITIES = ["low", "normal", "high"];
const KIND_OF = { feature: "plan", improvement: "plan", bug: "fix", idea: "idea" }, TYPE_OF = { plan: "feature", fix: "bug", idea: "idea" };   // `kind` is what the site was first built with
const STATE_OF = { idea: "later", planned: "planned", building: "building", testing: "building" }, STATUS_OF = { later: "idea", planned: "planned", building: "building" };
const ID = /^[a-z0-9-]{1,40}$/, MAX_CARDS = 120, MAX_ENTRIES = 200, MAX_ITEMS = 60, MAX_ROW = 360 * 1024, PLACE = 20000;   // a row can hold 400 KB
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
const tagOf = (c) => (c.type === "bug" ? "fixed" : c.type === "improvement" ? "improved" : "new");
/** What a card says in its release. */
const itemOf = (c, id) => ({ id, card: c.id, title: c.title, note: c.note || "", tag: tagOf(c), ...trim({ cover: c.cover, video: c.video }) });
function cleanItem(i, id) {
  const card = ID.test(i.card || "") ? i.card : undefined;
  return { id, title: line(i.title, 100), note: line(i.note, 400), tag: TAGS.includes(i.tag) ? i.tag : "new", ...trim({ card, own: card && i.own === true ? true : undefined, cover: ourPicture(i.cover), video: video(i.video) }) };
}
function cleanEntry(s, old, id) {
  const has = (k) => s[k] !== undefined, take = (k, v) => (has(k) ? v : old?.[k]), text = words(s.body, 6000);
  const pictures = [...text.matchAll(LOG_PIC)].slice(0, 8).map((m) => ({ url: m[2], alt: line(m[1], 160) })).filter((p) => !p.url.includes(".."));
  const ids = new Set(), items = [];
  for (const i of (Array.isArray(s.items) ? s.items : old?.items || []).slice(0, MAX_ITEMS)) { if (!i || typeof i !== "object") continue; const made = cleanItem(i, freeId(ID.test(i.id || "") ? i.id : slug(i.title) || "item", ids)); if (made.title) { ids.add(made.id); items.push(made); } }
  return { id, date: isDate(s.date) ? s.date : day(), title: line(s.title, 100), points: text ? pointsOf(text) : (Array.isArray(s.points) ? s.points : []).map((p) => line(p, 240)).filter(Boolean).slice(0, 12), items,
    ...(text ? { body: text, pictures } : {}), status: s.status === "draft" ? "draft" : "published",
    ...trim({ version: take("version", line(s.version, 20)), cover: take("cover", ourPicture(s.cover)), publishedAt: old?.publishedAt }) };
}
const freeId = (base, taken) => { let id = base || "item", n = 2; while (taken.has(id)) id = `${(base || "item").slice(0, 36)}-${n++}`; return id; };
const holds = (e, cardId) => e.items?.some((i) => i.card === cardId);
/** Puts a card in a release, or in none (""), and out of the one it was in. False when there is no such release, or it is full. */
function attach(card, entries, to) {
  const next = to ? entries.find((e) => e.id === to) : null;
  if (to && !next) return false;
  if (next && holds(next, card.id)) return true;
  if (next && next.items.length >= MAX_ITEMS) return false;
  for (const e of entries) e.items = (e.items || []).filter((i) => i.card !== card.id);
  if (next) next.items.push(itemOf(card, freeId(card.id, new Set(next.items.map((i) => i.id)))));
  return true;
}
/**
 * Marks a card done. When it is `fresh` (it was not done before) and in no release, it goes into the planned one that comes
 * out first. Only then: a finished card the owner took out of a release stays out.
 */
function finish(card, entries, fresh = card.status !== "done") {
  if (card.status !== "done") { card.was = card.status; card.status = "done"; }
  card.doneAt ||= new Date().toISOString();
  let entry = entries.find((e) => holds(e, card.id)), made = false;
  if (!entry && fresh) { entry = entries.filter((e) => e.status === "draft" && e.items.length < MAX_ITEMS).sort((a, b) => a.date.localeCompare(b.date))[0]; if (entry) made = attach(card, entries, entry.id); }
  return { entry: entry || null, made };
}
/** After any change: items follow their cards, and cards say which release they are in. Changes both lists in place. */
function settle(cards, entries) {
  const byId = new Map(cards.map((c) => [c.id, c])), home = new Map();
  for (const e of entries) {
    e.items = (e.items || []).flatMap((i) => {
      if (!i.card) return [i];
      const c = byId.get(i.card);
      if (home.has(i.card)) return [];                                    // in one release at most
      if (!c) { if (e.status !== "published") return []; const { card, own, ...words } = i; return [words]; }   // the card was deleted: what is out stays said
      home.set(c.id, e);
      return [i.own ? i : itemOf(c, i.id)];
    });
    if (e.status === "published") e.publishedAt ||= new Date().toISOString();
  }
  for (const c of cards) { const e = home.get(c.id); if (e) { c.logId = e.id; c.release = line(e.title, 40); } else if (c.logId) { delete c.logId; c.release = ""; } }
}

const byDate = (a, b) => String(b.date).localeCompare(String(a.date));
const older = (c) => ({ status: STATUS_OF[c.state] || "planned", public: true, ...c });   // a card saved before cards had more to them
// An entry from before there were releases was one card: it becomes a release with that card in it.
function listed({ fromCard, video: _v, ...e }) {
  if (e.items?.length || !ID.test(fromCard || "")) return { ...e, items: Array.isArray(e.items) ? e.items : [] };
  const { body, points, pictures, tags, ...rest } = e;
  return { ...rest, points: [], items: [cleanItem({ card: fromCard, title: e.title, note: (points || []).join(" "), tag: tags?.[0], cover: e.cover, video: _v }, fromCard)] };
}
function read(r) {
  const board = parse(r?.board, null);
  if (!board) return null;
  const out = r.releases ? parse(r.releases, []) : board.changelog || [];
  const entries = [...parse(r.drafts, []).map((e) => ({ ...listed(e), status: "draft" })), ...out.map((e) => ({ ...listed(e), status: "published" }))].sort(byDate);
  return { cards: (r.cards ? parse(r.cards, board.roadmap) : board.roadmap || []).map(older), entries };
}
const publicCard = ({ x, y, priority, public: _p, doneAt, logId, was, ...c }) => c;
const publicEntry = ({ status, publishedAt, items, ...e }, cards) => ({ ...e, tags: [...new Set(shippedIn(items, cards).map((i) => i.tag))], items: shippedIn(items, cards).map(({ card, own, ...i }) => i) });
const shippedIn = (items, cards) => items.filter((i) => !i.card || cards.find((c) => c.id === i.card)?.status === "done");
async function write(r, cards, entries) {
  settle(cards, entries); entries.sort(byDate);
  const at = new Date().toISOString(), fields = { board: JSON.stringify({ roadmap: cards.filter((c) => c.public && c.status !== "done").map(publicCard), changelog: entries.filter((e) => e.status === "published").map((e) => publicEntry(e, cards)) }),
    releases: JSON.stringify(entries.filter((e) => e.status === "published")),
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
  for (const c of cards) if (c.status === "done") { const old = find(b?.cards, c.id), fresh = !!old && old.status !== "done"; if (fresh) c.was = old.status; finish(c, entries, fresh); } else { delete c.doneAt; delete c.was; }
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
  if (body.releaseId !== undefined && !attach(card, entries, String(body.releaseId || ""))) return bad("That release is full, or not there any more.");
  if (body.releaseId === "" && body.release !== undefined) delete card.logId;   // its own words for "when" are kept
  if (card.status === "done") { const fresh = !!cards[i] && cards[i].status !== "done"; if (fresh) card.was = cards[i].status; finish(card, entries, fresh && body.releaseId === undefined); } else { delete card.doneAt; delete card.was; }
  if (i < 0) cards.push(card); else cards[i] = card;
  return { answer: { card } };
});
export const cardRemove = (body) => change((cards) => { const left = cards.filter((c) => c.id !== body.id); return left.length === cards.length ? bad("Unknown card.") : { cards: left, answer: {} }; });
export const cardDone = (body) => change((cards, entries) => { const card = cards.find((c) => c.id === body.id); return card ? { answer: { card, ...finish(card, entries) } } : bad("Unknown card."); });
export const cardUndo = (body) => change((cards, entries) => {
  const card = cards.find((c) => c.id === body.id);
  if (!card || card.status !== "done") return bad("That card is not done.");
  // it stays in its release: the site shows it there again when it is done again
  card.status = STATUSES.includes(card.was) && card.was !== "done" ? card.was : STATUS_OF[card.state] || "building";
  delete card.was; delete card.doneAt;
  return { answer: { card, entry: entries.find((e) => holds(e, card.id)) || null } };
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
