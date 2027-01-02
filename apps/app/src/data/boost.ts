// A person's projects on the public board (flexmywork.com/leaderboard), the boosts they paid for, the numbers of each card,
// and the one promoted project. A signed-in person's come from the server: listings and numbers from the app API, money
// from the billing function (services/app/API.md, docs/payments.md). A guest gets a made-up listing, and nothing is sent.
// Amounts here are only shown: what is charged and what counts is decided on the server and at the payment service.
import rules from '@flexmywork/shared/boost.json';
import marks from '@flexmywork/shared/project-marks.json';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

import type { IconName } from '@/components/icon';
import { ApiError, api } from '@/lib/api';
import { config } from '@/lib/config';
import { useLive } from '@/lib/session';

import { useWorkData } from './next';
import { useLoad } from './use-load';

export type ListingState = 'waiting' | 'live' | 'refused' | 'hidden' | 'off' | 'unsent';
export type CardFields = { name: string; line: string; link: string; icon: string; tech: string[] };
export type Standing = { place: number; cents: number; of: number; total: number };
/** `shown`: a card of it is on the board now, which can be so while a change waits. */
export type Listing = CardFields & { id: string; project: string; showPage: boolean; handle: string; state: ListingState; shown: boolean; reason: string; sentAt: string; decidedAt: string; standing: Standing | null };
export type Draft = CardFields & { project: string; showPage: boolean };
export type DayCount = { day: string; board: number; app: number; click: number; maker: number };
export type Stats = { days: DayCount[]; total: Omit<DayCount, 'day'> };
export type Currency = 'USD' | 'INR';
export type BoostState = 'paid' | 'part-refunded' | 'refunded' | 'disputed' | 'failed' | 'processing';
export type Boost = { id: string; card: string; name: string; amount: number; currency: Currency; cents: number; counted: number; state: BoostState; week: string; at: string; test: boolean; receipt?: string };
export type Till = { mode: 'test' | 'live'; open: boolean; message?: string; week: string; ends: string; boosts: Boost[] };
export type Promoted = CardFields & { id: string; handle: string; cents: number; mine: boolean };

export const RULES = { USD: rules.usd, INR: rules.inr, rate: rules.inrPerUsd };
export const MARKS = Object.keys(marks).filter((k) => k !== '_about') as IconName[];
export const markOf = (name: string): IconName => MARKS.find((m) => m === name) ?? 'star';
export const inCurrency = (n: number, currency: Currency) => (currency === 'INR' ? `₹${n.toLocaleString('en-IN')}` : `US$${n.toLocaleString('en-US')}`);
export const inCents = (cents: number) => `US$${(cents / 100).toFixed(cents % 100 ? 2 : 0)}`;
/** What an amount counts on the board. The same sum as `centsOf` on the server. */
export const countsAs = (amount: number, currency: Currency) => (currency === 'INR' ? Math.round((amount * 100) / rules.inrPerUsd) : amount * 100);
/** What is wrong with an amount, or "". */
export function wrongAmount(text: string, currency: Currency): string {
  const { min, max } = RULES[currency];
  return /^\d{1,6}$/.test(text) && +text >= min && +text <= max ? '' : `Pick a whole amount from ${inCurrency(min, currency)} to ${inCurrency(max, currency)}.`;
}
const iso = (d: Date) => d.toISOString().slice(0, 10);
const DAY = 86400000;
/** A day of the board, which runs on UTC wherever the person is. */
export const utcDay = (at: string | number) => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
/** What a card was boosted with this week, in cents: the board itself may be a minute behind. */
export const paidNow = (till: Till | null, card: string) => (till?.boosts ?? []).reduce((sum, b) => sum + (b.card === card && b.week === till?.week ? b.counted : 0), 0);
/** The Monday of this week in UTC: the name of a week on the board. */
export const weekNow = (now = Date.now()) => iso(new Date(now - ((new Date(now).getUTCDay() + 6) % 7) * DAY));

// ---- the made-up ones, for a guest. In memory only ----
const EMPTY: Stats = { days: [], total: { board: 0, app: 0, click: 0, maker: 0 } };
let made: Listing[] | null = null;
const ears = new Set<() => void>();
const hear = (f: () => void) => { ears.add(f); return () => { ears.delete(f); }; };
const setMade = (next: Listing[]) => { made = next; ears.forEach((f) => f()); };
const SAMPLE_CARD = '0123456789abcdef';
const madeFrom = (p?: { id: string; name: string; tech: string[] }): Listing[] => (p ? [{ id: SAMPLE_CARD, project: p.id, name: p.name, line: 'A made-up project, to show what a listing looks like.', link: 'https://example.com', icon: 'book-open', tech: p.tech.slice(0, 5), showPage: false, handle: '',
  state: 'live', shown: true, reason: '', sentAt: new Date(Date.now() - 9 * DAY).toISOString(), decidedAt: new Date(Date.now() - 8 * DAY).toISOString(), standing: { place: 1, cents: 1000, of: 1, total: 4 } }] : []);
function madeStats(): Stats {
  const days = [6, 9, 7, 14, 22, 19, 27].map((board, i) => ({ day: iso(new Date(Date.now() - (6 - i) * DAY)), board, app: Math.max(0, (i - 3) * 3), click: Math.round(board / 7), maker: 0 }));
  return { days, total: days.reduce((t, d) => ({ board: t.board + d.board, app: t.app + d.app, click: t.click + d.click, maker: t.maker + d.maker }), EMPTY.total) };
}
const madeTill = (name: string): Till => ({ mode: 'test', open: false, message: 'Guest mode: nothing can be paid.', week: weekNow(), ends: iso(new Date(Date.parse(weekNow()) + 7 * DAY)),
  boosts: [{ id: 'made-up', card: SAMPLE_CARD, name, amount: 10, currency: 'USD', cents: 1000, counted: 1000, state: 'paid', week: weekNow(), at: new Date().toISOString(), test: true }] });

/** The listings, and what can be done with them. `on`: whether the board is open at all. */
export function useListings() {
  const live = useLive(), work = useWorkData(), first = work.projects[0];
  const kept = useSyncExternalStore(hear, () => made, () => made);
  const real = useLoad<{ on: boolean; listings: Listing[] }>(() => (live && !config.self ? api.get('/listings') : Promise.resolve({ on: !config.self, listings: [] })), String(live));
  const { setData } = real;
  const take = useCallback((l: Listing) => setData((d) => d && { ...d, listings: [...d.listings.filter((x) => x.project !== l.project), { ...l, standing: d.listings.find((x) => x.project === l.project)?.standing ?? null }] }), [setData]);
  const listings = live ? real.data?.listings ?? [] : kept ?? madeFrom(first);
  const save = async (d: Draft) => {
    if (live) { take((await api.post<{ listing: Listing }>('/listing', d)).listing); return; }
    const old = listings.find((l) => l.project === d.project);
    setMade([...listings.filter((l) => l !== old), { id: old?.id ?? SAMPLE_CARD.split('').reverse().join(''), handle: '', shown: false, reason: '', decidedAt: '', standing: null, ...old, ...d, state: 'waiting', sentAt: new Date().toISOString() }]);
  };
  const takeOff = async (project: string) => {
    if (live) { const { listing } = await api.post<{ listing: Listing }>('/listing-off', { project }); take(listing); return; }
    setMade(listings.map((l) => (l.project === project ? { ...l, state: 'off', shown: false, standing: null } : l)));
  };
  return { live, on: live ? !!real.data?.on : !config.self, listings, loading: live && real.loading && !real.data, error: live && !real.data ? real.error : null, reload: real.reload, save, takeOff };
}

export function useStats(l: Listing | undefined) {
  const live = useLive();
  return useLoad<Stats>(() => (!l ? Promise.resolve(EMPTY) : live ? api.get(`/listing-stats?project=${encodeURIComponent(l.project)}`) : Promise.resolve(l.id === SAMPLE_CARD ? madeStats() : EMPTY)), `${live} ${l?.id ?? ''}`);
}

/** The boosts paid so far, and whether one can be bought. Null when payments are not set up or do not answer: the page then says that boosting is not open. */
export function useTill(sampleName: string) {
  const live = useLive();
  return useLoad<Till | null>(() => (live ? api.get<Till>('/billing/boosts').catch((e) => { if (e instanceof ApiError && e.status === 401) throw e; return null; }) : Promise.resolve(madeTill(sampleName))), `${live} ${live ? '' : sampleName}`);
}
/** Answers the address of a page at the payment service. */
export const boost = (card: string, amount: number, currency: Currency) => api.post<{ url: string }>('/billing/boost', { card, amount, currency, agreed: true }).then((r) => r.url);

const WAITS = [0, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30];   // seconds between two looks, about two minutes in all
/** After the payment page: asks our server, which asks the payment service. */
export function useBoostCheck(on: boolean, onPaid: () => void) {
  const [turn, setTurn] = useState(0);
  const [state, setState] = useState<'waiting' | 'paid' | 'failed' | 'slow'>('waiting');
  const [paid, setPaid] = useState<Boost | null>(null);
  useEffect(() => {
    if (!on) return;
    let gone = false, timer: ReturnType<typeof setTimeout> | undefined;
    const look = (i: number) => {
      timer = setTimeout(async () => {
        const said = await api.post<{ payment: 'none' | 'processing' | 'failed' | 'succeeded'; boost: Boost | null }>('/billing/boost-check', {}).catch(() => null);
        if (gone) return;
        if (said?.payment === 'succeeded') { setPaid(said.boost); setState('paid'); onPaid(); return; }
        if (said?.payment === 'failed') { setPaid(said.boost); setState('failed'); return; }
        if (i + 1 < WAITS.length) look(i + 1); else setState('slow');
      }, WAITS[i] * 1000);
    };
    look(0);
    return () => { gone = true; if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onPaid` only reloads; a new one must not start the wait again
  }, [on, turn]);
  const again = useCallback(() => { setState('waiting'); setTurn((n) => n + 1); }, []);
  return { state, paid, again };
}

// ---- the one promoted project ----
const CLOSED = 'fmw-promoted-closed';   // the week in which it was closed, and nothing else
let closedNow = '';   // where nothing can be kept, it is remembered until the app is closed
const readClosed = () => { try { return localStorage.getItem(CLOSED) ?? closedNow; } catch { return closedNow; } };
const MADE: Promoted = { id: SAMPLE_CARD, name: 'Tidy Shelf', line: 'Keeps a small library in order, one loan at a time.', link: 'https://example.com', icon: 'book-open', tech: [], handle: '', cents: 1000, mine: false };
/** The first on the board, the same for everyone, or null. Nothing about the person looking is sent or used. */
export function usePromoted() {
  const live = useLive();
  const closed = useSyncExternalStore(hear, () => readClosed() === weekNow(), () => false);
  const { data } = useLoad<{ item: Promoted | null }>(() => (closed || config.self ? Promise.resolve({ item: null }) : live ? api.get('/promoted') : Promise.resolve({ item: MADE })), `${live} ${closed}`);
  const item = closed || config.self ? null : data?.item ?? null;
  const close = () => { closedNow = weekNow(); try { localStorage.setItem(CLOSED, closedNow); } catch { /* remembered until the app is closed */ } ears.forEach((f) => f()); };
  /** Counted once a day for each person on the server, as numbers. The maker's own is not counted. */
  const tell = useCallback((what: 'app' | 'click' | 'maker', id: string) => { if (live) api.post('/promoted-seen', { what, ids: [id] }).catch(() => {}); }, [live]);
  return { item, live, close, tell };
}
