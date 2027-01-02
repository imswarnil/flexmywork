// What the top bar shows: notifications, and the conversation with the team. For a signed-in person
// both come from the API (`data/more`); notifications are asked for again every minute and a half
// while the page is in view, so a reply from the team turns up without a reload. A guest sees
// made-up ones and nothing is sent.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { track } from '@/lib/analytics';
import { messageOf } from '@/lib/api';
import { useLive, useSession } from '@/lib/session';

import { useAlerts } from './alerts';
import { useMore, type Message, type Notification } from './more';

/** One notification, as the panel shows it. `link` is the page it opens, when it has one. */
export type Note = { id: string; kind: string; title: string; text: string; at: string; read: boolean; link?: string };
type State = 'loading' | 'ready' | 'failed';
type Inbox = {
  notes: Note[]; unread: number; notesState: State; reloadNotes: () => void;
  /** With no ids, every one of them. */
  markRead: (ids?: string[]) => void;
  messages: Message[]; supportState: State; reloadSupport: () => void;
  /** Null when it was sent, or a plain line that says why not. */
  send: (text: string) => Promise<string | null>;
  helpOpen: boolean; setHelpOpen: (open: boolean) => void;
};
const Ctx = createContext<Inbox | null>(null);

const LINK: Record<string, string> = { jobs: '/dream', discover: '/discover', resume: '/import', plan: '/roadmap', documents: '/documents', inbox: '/inbox' };
const note = (n: Notification): Note => ({ id: n.id, kind: n.kind, title: n.title, text: n.body ?? '', at: n.createdAt, read: !!n.read, link: n.screen === 'jobs' && n.ref ? `/dream?company=${encodeURIComponent(n.ref)}` : n.screen === 'inbox' && n.ref ? `/inbox?talk=${encodeURIComponent(n.ref)}` : LINK[n.screen] });

export function InboxProvider({ children }: { children: ReactNode }) {
  const more = useMore();
  const isLive = useLive(), alerts = useAlerts();
  const session = useSession();
  const on = session.status === 'in';
  const [notes, setNotes] = useState<Note[]>([]);
  const [notesState, setNotesState] = useState<State>('loading');
  const [messages, setMessages] = useState<Message[]>([]);
  const [supportState, setSupportState] = useState<State>('loading');
  const [helpOpen, setHelp] = useState(false);
  const [tick, setTick] = useState(0);
  const [supportTick, setSupportTick] = useState(0);
  const open = useRef(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- forgetting one person's notifications when they sign out
    if (!on) { setNotes([]); setMessages([]); return; }
    let gone = false;
    more.notifications().then(
      (out) => { if (!gone) { setNotes(out.notifications.map(note)); setNotesState('ready'); } },
      () => { if (!gone) setNotesState((s) => (s === 'ready' ? s : 'failed')); },
    );
    return () => { gone = true; };
  }, [more, on, tick]);

  // The openings of the companies they follow, and their job alerts, are looked at again when they are old: once each time the app is opened.
  useEffect(() => {
    if (!on || !isLive) return;
    const told = (out: { fresh: number }) => { if (out.fresh) setTick((n) => n + 1); };
    more.refreshWatches().then(told, () => {});
    alerts.refresh().then(told, () => {});
  }, [more, alerts, on, isLive]);

  // Ask again now and then, and when the person comes back to the tab. Sample data never changes by itself.
  useEffect(() => {
    if (!on || !isLive || Platform.OS !== 'web' || typeof document === 'undefined') return;
    const again = () => { if (document.visibilityState === 'visible') setTick((n) => n + 1); };
    const timer = setInterval(again, 90000);
    document.addEventListener('visibilitychange', again);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', again); };
  }, [on, isLive]);

  // The conversation is fetched when Help opens, and again while it stays open and something new arrives.
  const newest = notes.find((n) => n.kind === 'support')?.id;
  useEffect(() => {
    if (!on || !helpOpen) return;
    let gone = false;
    more.support().then(
      (out) => {
        if (gone) return;
        setMessages(out.messages); setSupportState('ready');
        if (out.thread.unread) more.readSupport().catch(() => {});
      },
      () => { if (!gone) setSupportState((s) => (s === 'ready' ? s : 'failed')); },
    );
    return () => { gone = true; };
  }, [more, on, helpOpen, supportTick, newest]);

  const markRead = useCallback((ids?: string[]) => {
    setNotes((all) => all.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)));
    more.readNotifications(ids).catch(() => {});
    if (!ids) track('notifications_read');
  }, [more]);

  const setHelpOpen = useCallback((next: boolean) => {
    open.current = next;
    setHelp(next);
    // Opening the conversation is reading the replies in it.
    if (next) setNotes((all) => {
      const ids = all.filter((n) => n.kind === 'support' && !n.read).map((n) => n.id);
      if (ids.length) more.readNotifications(ids).catch(() => {});
      return ids.length ? all.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)) : all;
    });
  }, [more]);

  const value = useMemo<Inbox>(() => ({
    notes, unread: notes.filter((n) => !n.read).length, notesState, messages, supportState, helpOpen, setHelpOpen, markRead,
    reloadNotes: () => { setNotesState('loading'); setTick((n) => n + 1); },
    reloadSupport: () => { setSupportState('loading'); setSupportTick((n) => n + 1); },
    send: (text) => more.sendSupport(text).then((m) => { setMessages((all) => [...all, m]); setSupportState('ready'); track('support_sent'); return null; }, messageOf),
  }), [more, notes, notesState, messages, supportState, helpOpen, setHelpOpen, markRead]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useInbox() {
  const inbox = useContext(Ctx);
  if (!inbox) throw new Error('useInbox needs InboxProvider');
  return inbox;
}
