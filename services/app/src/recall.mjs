// The two halves of an answer from the log, each a function that can be changed without touching the rest:
//
//   retrieve({ question, history, filter }, ctx)            which entries belong to a question
//   answer({ question, history, passages, ... }, ctx)       what is said about them
//
// Today retrieve is the same matching as search (words, and meaning when embeddings are on), and answer is one
// counted line above the entries themselves, word for word. No model writes anything. How to put one here,
// step by step, is in docs/ask.md. chats.mjs keeps what these two give and knows nothing of how they work.
import { LIMITS } from "./limits.mjs";
import { ask } from "./ask.mjs";
import { mayLeave, work } from "./log.mjs";
import { closest, lead, narrower, understand } from "./ask-words.mjs";
import { today } from "./store.mjs";

/**
 * `history` is the last few questions of the chat, oldest first: `{ q, at, text }`. `filter` is what the person chose
 * (`kind`, `projectId`, `from`, `to`, `includePrivate`) and wins over a time read from the question.
 * Each passage is a quote of ask.mjs with `mayLeave`: false for a private entry and for work at a confidential company.
 */
export async function retrieve({ question, history = [], filter = {} }, ctx) {
  const { q, fresh, ...said } = understand(question, history, today());
  const time = filter.from || filter.to ? { from: filter.from, to: filter.to } : said;
  const found = await ask(ctx, { ...filter, ...time, q: q.slice(0, LIMITS.searchQuery) }), w = await work(ctx);
  const good = closest(found.quotes, fresh, found.mode === "meaning");
  return {
    passages: good.slice(0, LIMITS.chatSources).map((x) => ({ ...x, mayLeave: mayLeave(x, w) })),
    total: good.length === found.quotes.length ? found.total : good.length,
    mode: found.mode, ...time, privateLeftOut: found.privateLeftOut, followUps: narrower(good, filter, found.privateLeftOut),
  };
}

/**
 * The words of the answer, the ids of the entries it stands on, and what it cost in credits.
 *
 * A model goes here. It gets `await outbound(input, ctx)` and never `input` itself, and must name the entry behind
 * each line: a line that names none of the ids it was given is dropped, not shown.
 */
export async function answer({ passages, ...found }) {
  return { text: lead({ ...found, shown: passages.length }), sources: passages.map((p) => p.id), credits: 0 };
}

/** What may be sent to a model: no private entry, nothing of a confidential company, and its name nowhere, not even in the person's own question. */
export async function outbound({ question, history = [], passages }, ctx) {
  const { hide } = await work(ctx);
  return {
    question: hide(question), history: history.map((h) => ({ question: hide(h.q), answer: hide(h.text || "") })),
    passages: passages.filter((p) => p.mayLeave === true).map((p) => ({ id: p.id, date: p.date, kind: p.kind, text: hide(p.text), project: hide(p.project) })),
  };
}
