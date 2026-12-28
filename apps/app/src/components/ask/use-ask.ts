// What the chat page holds while it is open: the list of chats, the one being read, and the question on its way.
// Which chat is open is in the address (?chat=), so a link to it and a reload open the same one.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useChats, type Chat, type ChatLimits, type FollowUp, type Message, type Source } from '@/data/ask-chats';
import type { AskFilter } from '@/data/next';
import { lineOf, useLoad } from '@/data/use-load';
import { askWords, spent } from '@/data/writer';
import { track } from '@/lib/analytics';

type Open = { chat: Chat; messages: Message[]; entries: Map<string, Source>; next: string | null; followUps: FollowUp[] };
export type Asking = { q: string; filter: AskFilter };
const both = (a: Map<string, Source>, more: Source[]) => new Map([...a, ...more.map((e) => [e.id, e] as const)]);

export function useAsk() {
  const chats = useChats(), router = useRouter();
  const { chat: wanted } = useLocalSearchParams<{ chat?: string }>();
  const id = typeof wanted === 'string' ? wanted : '';
  const { data: list, error: listError, loading: listLoading, reload } = useLoad(() => chats.list());
  const [open, setOpen] = useState<Open | null>(null);
  const [limits, setLimits] = useState<ChatLimits | null>(null);
  const [asking, setAsking] = useState<Asking | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [said, setSaid] = useState('');
  const [tries, setTries] = useState(0);
  const now = useRef({ id, open: '' });   // what is on the page at this moment, for an answer that comes back later
  useEffect(() => { now.current = { id, open: open?.chat.id ?? '' }; });

  useEffect(() => {
    if (!id || now.current.open === id) return;   // a chat that was just made is already here
    let gone = false;
    chats.open(id).then(
      (p) => { if (!gone) { setOpen({ chat: p.chat, messages: p.messages, entries: both(new Map(), p.entries), next: p.next, followUps: [] }); setLimits(p.limits); setFailed(null); } },
      (e) => { if (!gone) setFailed(lineOf(e)); },
    );
    return () => { gone = true; };
  }, [id, chats, tries]);

  const go = useCallback((to: string) => { setProblem(null); setFailed(null); setSaid(''); setAsking(null); if (!to) setOpen(null); router.setParams({ chat: to || undefined }); }, [router]);
  const shown = id && open?.chat.id === id ? open : null;

  /** Answers true when it was asked and answered. The words stay in the box otherwise. */
  const ask = async (q: string, filter: AskFilter = {}): Promise<boolean> => {
    const clean = q.trim();
    if (!clean || asking) return false;
    const from = id;
    setAsking({ q: clean, filter }); setProblem(null); setSaid('');
    try {
      const out = await chats.ask(clean, { id: from || undefined, filter, write: askWords() || undefined });
      spent(out.writing?.left);
      track('ask_sent', { results: out.message.total, mode: out.message.mode, with_filter: Object.values(filter).some(Boolean) });
      reload();
      if (now.current.id !== from) return true;   // another chat was opened meanwhile: this one is in the list
      now.current.open = out.chat.id;
      setOpen((o) => { const was = from && o?.chat.id === from ? o : null; return { chat: out.chat, messages: [...(was?.messages ?? []), out.message], entries: both(was?.entries ?? new Map(), out.entries), next: was?.next ?? null, followUps: out.followUps }; });
      setLimits(out.limits);
      if (out.writing?.no) setSaid(`${out.writing.no} The entries are here all the same.`);
      if (out.gone.length) setSaid(`To make room, the oldest chat was deleted: ${out.gone.map((c) => c.title).join(', ')}.`);
      setAsking(null);
      if (!from) router.setParams({ chat: out.chat.id });
      return true;
    } catch (e) {
      if (now.current.id === from) { setProblem(lineOf(e)); setAsking(null); }
      return false;
    }
  };
  const earlier = async () => {
    if (!shown?.next) return;
    try {
      const p = await chats.open(shown.chat.id, shown.next);
      setOpen((o) => (o && o.chat.id === p.chat.id ? { ...o, messages: [...p.messages, ...o.messages], entries: both(o.entries, p.entries), next: p.next } : o));
    } catch (e) { setProblem(lineOf(e)); }
  };
  /** Each answers null, or a line that says why not. */
  const doing = async (work: () => Promise<void>) => { try { await work(); reload(); return null; } catch (e) { return lineOf(e); } };
  const rename = (one: string, title: string) => doing(async () => { const chat = await chats.rename(one, title); setOpen((o) => (o?.chat.id === one ? { ...o, chat } : o)); track('chat_renamed'); });
  const remove = (one: string) => doing(async () => { await chats.remove(one); track('chat_removed', { all: false }); if (now.current.id === one) go(''); });
  const removeAll = () => doing(async () => { await chats.removeAll(); track('chat_removed', { all: true }); go(''); });

  return { id, list, listError, listLoading, reloadList: reload, open: shown, limits: limits ?? list?.limits ?? null, asking, problem, failed, said, retry: () => { setFailed(null); setTries((n) => n + 1); }, go, ask, earlier, rename, remove, removeAll };
}
export type AskPage = ReturnType<typeof useAsk>;
