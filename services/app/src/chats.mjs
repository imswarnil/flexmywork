// Saved chats with the log. In the person's own rows:
//   CHAT#<id>               title, how many questions, when it was last used, and the day it goes
//   CHATMSG#<chat>#<id>     one question and what was answered: the line above it and WHICH entries it showed,
//                           never a copy of them. An entry that is changed shows as it now is, and one that is
//                           removed is gone from every chat too.
// What finds the entries and what is said about them is recall.mjs. This file only keeps chats.
//
// Chats go by themselves, and they are the only thing of a person's that does. DynamoDB deletes a row some time after
// its `expiresAt`, so nothing here runs on a timer, and a row past that time is treated as gone already.
//   - A chat goes when it was not used for as many days as the plan keeps one.
//   - A new chat past the plan's number lets the oldest one go at once. The app says which before it is asked.
//   - On a smaller plan than before, the oldest ones past its number get a date, 30 days on. A larger plan, or
//     removing others, takes the date off again.
// When the plan cannot be read, nothing is given a date and nothing is let go.
//
// The chat's own row says when it goes. Its questions may stay a little longer (`rowsUntil`, plan-limits.mjs `chatSpare`),
// so that asking one more thing does not write all of them again; without the chat no route can read them.
import { LIMITS } from "./limits.mjs";
import { Refused, chatFields, chatTitle, kindNow } from "./check.mjs";
import { ID, all, del, get, newId, page, patch, patchAtRev, put, sure } from "./store.mjs";
import { chatLimits, needsMore } from "./plan-gate.mjs";
import { chatSpare } from "./plan-limits.mjs";
import { wire as entryWire, work } from "./log.mjs";
import { answer, retrieve } from "./recall.mjs";
import { write } from "./writer.mjs";
import { writerOn } from "./model.mjs";

const GONE = "That chat is no longer here.", DAY = 86400;
const now = () => Math.floor(Date.now() / 1000), rowsOf = (id) => `CHATMSG#${id}#`;
const alive = (c) => !!c && c.expiresAt > now();
const idOf = (body) => { if (typeof body?.id !== "string" || !ID.test(body.id)) throw new Refused(GONE, 400); return body.id; };
const chatWire = (c) => ({ id: c.id, title: c.title, count: c.count, createdAt: c.createdAt, updatedAt: c.updatedAt, goesAt: new Date(c.expiresAt * 1000).toISOString(), over: c.over === true });
const messageWire = (m) => ({ id: m.id, q: m.q, at: m.at, filter: m.filter || {}, text: m.text, mode: m.mode, total: m.total, sources: m.sources || [], ...(m.lines?.length ? { lines: m.lines } : {}) });
const limitsWire = (lim) => ({ chats: lim.chats, messages: lim.messages, days: lim.days });
async function inBatches(list, run) { for (let i = 0; i < list.length; i += LIMITS.chatRowsAtOnce) await Promise.all(list.slice(i, i + LIMITS.chatRowsAtOnce).map(run)); }

/** Gives every question of a chat a new last day. */
const retime = async ({ db, sub }, id, until) => inBatches(await all(db, sub, rowsOf(id)), (m) => patch(db, sub, m.sk, { expiresAt: until }, { mustExist: true, touch: false }));
/** Removes chats with all their questions. Answers false when time ran out. */
async function drop({ db, sub }, ids, until = Date.now() + LIMITS.removeMs) {
  for (const id of ids) {
    for (;;) {
      const { items } = await page(db, sub, rowsOf(id), { limit: 100 });
      if (!items.length) break;
      await inBatches(items, (m) => del(db, sub, m.sk));
      if (Date.now() > until) return false;
    }
    await del(db, sub, `CHAT#${id}`);
  }
  return true;
}

/**
 * The person's chats, last used first, with the dates the plan of today gives them. Dates are written only when the
 * plan or the order changed. A change that touches many rows is done a part at a time, and goes on at the next call.
 */
async function settled(ctx) {
  const { db, sub } = ctx, [rows, lim] = await Promise.all([all(db, sub, "CHAT#"), chatLimits(ctx)]);
  const list = rows.filter(alive).sort((a, b) => (a.updatedAt === b.updatedAt ? (a.id < b.id ? 1 : -1) : a.updatedAt < b.updatedAt ? 1 : -1));
  if (!lim.sure) return { list, lim };
  const soon = now() + LIMITS.chatGraceDays * DAY, spare = chatSpare(lim.days) * DAY, until = Date.now() + LIMITS.chatMs;
  const save = async (c, fields) => { await patch(db, sub, `CHAT#${c.id}`, fields, { mustExist: true, touch: false }); Object.assign(c, fields); };
  const late = [];
  await inBatches(list.map((c, i) => [c, i >= lim.chats]), async ([c, over]) => {
    if (over !== c.over || (!over && c.days !== lim.days)) {
      const kept = Math.floor(Date.parse(c.updatedAt) / 1000) + lim.days * DAY, least = Math.min(c.expiresAt, soon);
      const next = { over, days: lim.days, expiresAt: over ? least : Math.max(kept, least) };
      if (next.expiresAt > c.rowsUntil) { late.push([c, next]); return; }   // its questions first, so it never outlives them
      await save(c, next);
    }
    if (c.rowsUntil > c.expiresAt + spare) late.push([c, {}]);
  });
  for (const [c, next] of late) {
    if (Date.now() > until) break;
    const rowsUntil = (next.expiresAt || c.expiresAt) + spare;
    await retime(ctx, c.id, rowsUntil);
    await save(c, { ...next, rowsUntil });
  }
  return { list, lim };
}
/** Which chats a new one lets go: past the plan's number, the ones used longest ago. One that already has a date keeps it. */
const making = ({ list, lim }) => (lim.sure ? list.filter((c) => !c.over).slice(Math.max(0, lim.chats - 1)) : []);

export async function chatsRead(ctx) {
  const found = await settled(ctx), next = making(found).at(-1);
  return { chats: found.list.map(chatWire), limits: limitsWire(found.lim), next: next ? { id: next.id, title: next.title } : null };
}

/** The entries that some answers showed, as they are today. */
async function entriesOf(ctx, ids) {
  const { db, sub } = ctx, found = [], w = await work(ctx), projects = new Map(w.projects.map((p) => [p.id, p])), companies = new Map(w.companies.map((c) => [c.id, c.name]));
  await inBatches([...new Set(ids)], async (id) => { const row = await get(db, sub, `ENTRY#${id}`); if (row) found.push(entryWire(row)); });
  return found.map((e) => { const p = projects.get(e.projectId); return { id: e.id, date: e.date, dateFrom: e.dateFrom, dateTo: e.dateTo, text: e.text, kind: kindNow(e.kind), tags: e.tags, private: e.private,
    project: p?.name || e.project || "", company: companies.get(p?.companyId || e.companyId) || "" }; });
}

/** One chat, a page of its questions at a time, the newest page first and oldest first within it. */
export async function chatRead(ctx, { id, before }) {
  const { db, sub } = ctx, chat = await sure(db, sub, `CHAT#${idOf({ id })}`);
  if (!alive(chat)) throw new Refused(GONE, 400);
  if (before !== undefined && (typeof before !== "string" || !ID.test(before))) throw new Refused("Invalid request.", 400);
  const [{ items, more }, lim] = await Promise.all([page(db, sub, rowsOf(id), { limit: LIMITS.chatPage, before: before && `${rowsOf(id)}${before}` }), chatLimits(ctx)]);
  return { chat: chatWire(chat), messages: items.map(messageWire).reverse(), entries: await entriesOf(ctx, items.flatMap((m) => m.sources || [])), next: more && items.length ? items.at(-1).id : null, limits: limitsWire(lim) };
}

const full = (lim) => (lim.plan ? needsMore("chatMessages", lim.plan) : new Refused(`This chat has ${lim.messages} questions, which is as long as one gets. Start a new chat to go on.`));
/**
 * The answer in words, from the entries that were found and nothing else (writer-tasks.mjs, `answer`). It takes credits. A question is
 * never refused for it: without credits, or when nothing true came back, the entries are the answer, and `writing.no` says why.
 */
async function inWords(ctx, q, before, passages) {
  if (!writerOn() || !passages.some((p) => p.mayLeave) || q.trim().split(/\s+/).length < 3) return {};
  try { const out = await write(ctx, { task: "answer", q, before, entries: passages.map((p) => p.id) }); return { lines: out.lines, writing: { credits: out.credits, left: out.left } }; }
  catch (err) { if (err instanceof Refused) return { writing: { no: err.message } }; throw err; }
}

/** One question, in a chat (`id`) or as the first of a new one. */
export async function chatAsk(ctx, body) {
  const { db, sub } = ctx, f = chatFields(body), found = await settled(ctx), { lim } = found;
  let chat = f.id ? await sure(db, sub, `CHAT#${f.id}`) : null;
  if (f.id && !alive(chat)) throw new Refused(GONE, 400);
  if (chat && chat.count >= lim.messages) throw full(lim);
  const history = chat ? (await all(db, sub, rowsOf(chat.id), LIMITS.chatHistory)).reverse().map((m) => ({ q: m.q, at: m.at, text: m.text })) : [];

  const got = await retrieve({ question: f.q, history, filter: f.filter }, ctx);
  const said = await answer({ question: f.q, history, ...got }, ctx);
  const written = body.write === true && got.passages.length ? await inWords(ctx, f.q, history.at(-1)?.q, got.passages) : {};

  const at = new Date().toISOString(), goes = now() + lim.days * DAY, rowsUntil = goes + chatSpare(lim.days) * DAY;
  const message = { id: newId(at), q: f.q, at, filter: Object.keys(f.filter).length ? f.filter : undefined, text: said.text, mode: got.mode, total: got.total, sources: said.sources, lines: written.lines };
  let gone = [];
  if (!chat) {
    chat = { id: newId(at), title: f.q.split("\n")[0].slice(0, LIMITS.chatTitle).trim(), count: 1, over: false, days: lim.days, expiresAt: goes, rowsUntil, rev: 1, createdAt: at, updatedAt: at };
    await put(db, sub, `${rowsOf(chat.id)}${message.id}`, { ...message, expiresAt: rowsUntil }, { fresh: true });
    await put(db, sub, `CHAT#${chat.id}`, chat, { fresh: true });
    gone = making(found);
    await drop(ctx, gone.map((c) => c.id));
  } else {
    const later = goes > chat.rowsUntil, sk = `${rowsOf(chat.id)}${message.id}`;
    if (later) await retime(ctx, chat.id, rowsUntil);
    await put(db, sub, sk, { ...message, expiresAt: later ? rowsUntil : chat.rowsUntil }, { fresh: true });
    // counted in the same write that moves the chat's day, and only if nobody asked here meanwhile; then once more
    let saved = null;
    for (let i = 0; i < 4 && !saved && alive(chat) && chat.count < lim.messages; i += 1) {
      saved = await patchAtRev(db, sub, `CHAT#${chat.id}`, { count: chat.count + 1, over: false, days: lim.days, expiresAt: goes, rowsUntil: Math.max(chat.rowsUntil, later ? rowsUntil : 0), updatedAt: at }, chat.rev);
      if (!saved) chat = await sure(db, sub, `CHAT#${chat.id}`);
    }
    if (!saved) { await del(db, sub, sk); throw alive(chat) && chat.count >= lim.messages ? full(lim) : new Refused(GONE, 400); }
    chat = saved;
  }
  return { chat: chatWire(chat), message: messageWire(message), entries: await entriesOf(ctx, message.sources), followUps: got.followUps, writing: written.writing, gone: gone.map((c) => ({ id: c.id, title: c.title })), limits: limitsWire(lim) };
}

export async function chatRename({ db, sub }, body) {
  const id = idOf(body), title = chatTitle(body.title);
  if (!alive(await sure(db, sub, `CHAT#${id}`))) throw new Refused(GONE, 400);
  const row = await patch(db, sub, `CHAT#${id}`, { title }, { mustExist: true, touch: false });
  if (!row) throw new Refused(GONE, 400);
  return { chat: chatWire(row) };
}
// Removing twice is fine: the chat is gone either way.
export async function chatRemove(ctx, body) { return { done: await drop(ctx, [idOf(body)]) }; }
/** All of them. `done: false` means there is more: make the call again. */
export async function chatsRemove(ctx, body) {
  if (body.all !== true) throw new Refused("Invalid request.", 400);
  const until = Date.now() + LIMITS.removeMs;
  if (!(await drop(ctx, (await all(ctx.db, ctx.sub, "CHAT#")).map((c) => c.id), until))) return { done: false };
  for (;;) {   // questions of chats that went by themselves and are waiting for their own day
    const { items } = await page(ctx.db, ctx.sub, "CHATMSG#", { limit: 100 });
    if (!items.length) return { done: true };
    await inBatches(items, (m) => del(ctx.db, ctx.sub, m.sk));
    if (Date.now() > until) return { done: false };
  }
}

/** For Plan and billing: how many there are, and the questions in the longest one. Opening that page also puts the dates right after a change of plan. */
export async function chatsUsed(ctx) {
  try { const { list } = await settled(ctx); return { chats: list.length, chatMessages: Math.max(0, ...list.map((c) => c.count)) }; }
  catch (err) { console.error("plan chats error", err?.name || "error"); return { chats: 0, chatMessages: 0 }; }
}

/** For the export: every chat, with its questions while there is room (else `messages: null`, to be read on its own). */
export async function chatsAll({ db, sub }, room) {
  const out = [];
  for (const c of (await all(db, sub, "CHAT#")).filter(alive)) {
    const messages = room > 0 ? (await all(db, sub, rowsOf(c.id))).map(messageWire).reverse() : null, size = messages ? Buffer.byteLength(JSON.stringify(messages)) : 0;
    room -= size;
    out.push({ ...chatWire(c), messages: room > 0 ? messages : null });
  }
  return out;
}
