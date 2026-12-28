// Saved chats with the log (services/app/API.md, "Chats with your log"). `live` is a signed-in person's own.
// `makeSample()` is the same thing on the made-up log, kept in this tab's memory: nothing is sent. What a question
// means is worked out by the same file in both (services/app/src/ask-words.mjs).
import pricing from '@flexmywork/shared/pricing.json';
import { useMemo } from 'react';

import { api, ApiError } from '@/lib/api';
import { useLive } from '@/lib/session';

import { closest, lead, narrower, understand } from '../../../../services/app/src/ask-words.mjs';

import { useNext, type AskFilter, type Next } from './next';
import { CHATS, type Kind } from './sample';

/** `goesAt` is the day it is deleted when nobody uses it. `over`: it is one too many for the plan, and that day is fixed. */
export type Chat = { id: string; title: string; count: number; createdAt: string; updatedAt: string; goesAt: string; over: boolean };
export type Message = { id: string; q: string; at: string; filter: AskFilter; text: string; mode: 'meaning' | 'words'; total: number; /** Entries, by id. One that is not in `entries` was removed since. */ sources: string[]; /** The answer in words, each line with the entries it stands on. Only when it was asked for. */ lines?: { text: string; from: string[] }[] };
export type Source = { id: string; date: string; dateFrom?: string; dateTo?: string; text: string; kind: Kind; tags: string[]; private: boolean; project: string; company: string };
export type ChatLimits = { chats: number; messages: number; days: number };
export type FollowUp = { label: string; filter: AskFilter };
/** `next`: the chat a new one would let go, when there are as many as the plan keeps. */
export type ChatList = { chats: Chat[]; limits: ChatLimits; next: { id: string; title: string } | null };
/** A page of a chat, oldest question first. `next` asks for the page before it. */
export type ChatPage = { chat: Chat; messages: Message[]; entries: Source[]; next: string | null; limits: ChatLimits };
export type Answered = { chat: Chat; message: Message; entries: Source[]; followUps: FollowUp[]; gone: { id: string; title: string }[]; limits: ChatLimits; /** What writing it took, or why there are no words. */ writing?: { credits?: number; left?: number; no?: string } };

export interface Chats {
  list(): Promise<ChatList>;
  open(id: string, before?: string): Promise<ChatPage>;
  /** Without `id` it is the first question of a new chat. */
  ask(q: string, how: { id?: string; filter?: AskFilter; /** Also answer in words, which takes credits. */ write?: boolean }): Promise<Answered>;
  rename(id: string, title: string): Promise<Chat>;
  remove(id: string): Promise<void>;
  removeAll(): Promise<void>;
}

/** A long removal comes back with `done: false`, to be asked again. */
async function finish(path: string, body: object) {
  for (let i = 0; i < 20; i += 1) if ((await api.post<{ done?: boolean }>(path, body)).done !== false) return;
  throw new ApiError('Not all of it is gone yet. Try again in a minute.');
}
const live: Chats = {
  list: () => api.get<ChatList>('/chats'),
  open: (id, before) => api.get<ChatPage>(`/chat?id=${encodeURIComponent(id)}${before ? `&before=${encodeURIComponent(before)}` : ''}`),
  ask: (q, { id, filter, write }) => api.post<Answered>('/chat-ask', { ...filter, q, id, write }),
  rename: async (id, title) => (await api.post<{ chat: Chat }>('/chat-rename', { id, title })).chat,
  remove: (id) => finish('/chat-remove', { id }),
  removeAll: () => finish('/chats-remove', { all: true }),
};

const DAY = 86400000, GONE = 'That chat is no longer here.', SOURCES = 6;
type Kept = { chat: Chat; messages: Message[]; entries: Map<string, Source> };
function makeSample(next: Next): Chats {
  const free = pricing.limits.free, limits: ChatLimits = { chats: free.chats, messages: free.chatMessages, days: free.chatDays };
  let kept: Kept[] | null = null, n = 0;
  const answer = async (q: string, at: string, before: Message[], filter: AskFilter) => {
    const { q: want, fresh, ...said } = understand(q, before, at.slice(0, 10)), time = filter.from || filter.to ? { from: filter.from, to: filter.to } : said;
    const found = await next.ask(want, { ...filter, ...time }), good = closest(found.quotes, fresh, false), some = good.slice(0, SOURCES);
    const message: Message = { id: `m${++n}`, q, at, filter, text: lead({ ...time, total: good.length, shown: some.length, privateLeftOut: found.privateLeftOut }), mode: 'words', total: good.length, sources: some.map((x) => x.id) };
    return { message, entries: some as Source[], followUps: narrower(good, filter, found.privateLeftOut) as FollowUp[] };
  };
  const add = async (one: Kept | null, q: string, at: string, filter: AskFilter = {}) => {
    const got = await answer(q, at, one?.messages.slice(-6) ?? [], filter);
    const into = one ?? { chat: { id: `chat-${++n}`, title: q.split('\n')[0].slice(0, 80), count: 0, createdAt: at, updatedAt: at, goesAt: '', over: false }, messages: [], entries: new Map() };
    into.messages = [...into.messages, got.message];
    for (const e of got.entries) into.entries.set(e.id, e);
    into.chat = { ...into.chat, count: into.messages.length, updatedAt: at, goesAt: new Date(Date.parse(at) + limits.days * DAY).toISOString() };
    return { into, got };
  };
  // Made at the first look, and only once, however many ask at the same time.
  let making: Promise<Kept[]> | null = null;
  const all = async () => kept ?? (making ??= (async () => {
    const made: Kept[] = [];
    for (const c of CHATS) {
      let one: Kept | null = null;
      for (const q of c.asked) one = (await add(one, q, new Date(Date.now() - c.daysAgo * DAY - 60000).toISOString())).into;
      if (one) made.push(one);
    }
    return (kept = made);
  })());
  const one = async (id: string) => { const c = (await all()).find((x) => x.chat.id === id); if (!c) throw new Error(GONE); return c; };
  return {
    list: async () => { const chats = (await all()).map((c) => c.chat).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), last = chats.length >= limits.chats ? chats[chats.length - 1] : null; return { chats, limits, next: last && { id: last.id, title: last.title } }; },
    open: async (id) => { const c = await one(id); return { chat: c.chat, messages: c.messages, entries: [...c.entries.values()], next: null, limits }; },
    ask: async (q, { id, filter }) => {
      const c = id ? await one(id) : null;
      if (c && c.chat.count >= limits.messages) throw new Error('This chat is full. Start a new chat to go on.');
      const { into, got } = await add(c, q, new Date().toISOString(), filter);
      const others = (await all()).filter((x) => x !== into).sort((a, b) => b.chat.updatedAt.localeCompare(a.chat.updatedAt)), gone = c ? [] : others.slice(limits.chats - 1);
      kept = [into, ...others.filter((x) => !gone.includes(x))];
      return { chat: into.chat, ...got, gone: gone.map((x) => ({ id: x.chat.id, title: x.chat.title })), limits };
    },
    rename: async (id, title) => { const c = await one(id); c.chat = { ...c.chat, title }; return c.chat; },
    remove: async (id) => { kept = (await all()).filter((x) => x.chat.id !== id); },
    removeAll: async () => { await all(); kept = []; },
  };
}

let sample: Chats | null = null;
export function useChats(): Chats {
  const isLive = useLive(), next = useNext();
  return useMemo(() => (isLive ? live : (sample ??= makeSample(next))), [isLive, next]);
}
