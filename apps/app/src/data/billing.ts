// The plan a person is on, what they used of it, and the way to pay (services/app/API.md, "Plans", and
// services/billing). For a signed-in person everything comes from the server. A guest gets a made-up free
// plan, and nothing is sent. Prices come from packages/shared/pricing.json and are only shown: what is
// charged is decided on the server and at the payment service.
import pricing from '@flexmywork/shared/pricing.json';
import { useCallback, useEffect, useState } from 'react';

import { ApiError, api } from '@/lib/api';
import { useLive } from '@/lib/session';

import { useLoad } from './use-load';

export type Period = 'monthly' | 'yearly';
export type PlanState = 'none' | 'given' | 'active' | 'cancelling' | 'cancelled' | 'late' | 'paused' | 'expired' | 'failed' | 'refunded' | 'disputed' | 'ended';
export type PlanId = 'free' | 'plus' | 'pro';
export type PaidId = Exclude<PlanId, 'free'>;
/** `next`: a smaller plan, or the other way to pay, that starts when the paid time ends. */
export type Plan = { plan: PlanId; by: string; state: PlanState; period: Period | ''; periodEnd: string; until: string; renews: boolean; canManage: boolean; next: { plan: PaidId; period: Period; at: string } | null };
export type Limit = { id: string; what: string; bytes: boolean; used: number; max: number } & Record<PlanId, number>;
export type Billing = Plan & { limitsOn: boolean; creditsOpen: boolean; limits: Limit[] };
/** What can be bought, from the billing function. Null when payments are not set up. */
export type Shop = { mode: 'test' | 'live'; open: boolean; sold: { plan: PaidId; period: Period }[]; message?: string };
/** What a change would mean, said before it is made: now, for this much, or later and free of charge today. */
export type Look = { plan: PaidId; period: Period; now: boolean; amount?: number; currency?: string; at?: string };
export type Payment = 'none' | 'processing' | 'succeeded' | 'failed';

const { prices, limits } = pricing;
const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`, rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
const priceOf = ({ monthly, yearly }: { monthly: { usd: number; inr: number }; yearly: { usd: number; inr: number } }) => ({
  monthly: { big: dollars(monthly.usd), note: `Paid every month, before tax. ${rupees(monthly.inr)} in India.` },
  yearly: { big: dollars(yearly.usd / 12), note: `${dollars(yearly.usd)} paid once a year, before tax. ${rupees(yearly.inr)} in India.` },
});
export const PRICE = { plus: priceOf(prices.plus), pro: priceOf(prices.pro) };
export const YEARLY_SAVES = Math.round((1 - prices.pro.yearly.usd / 12 / prices.pro.monthly.usd) * 100);
export const ORDER: PlanId[] = ['free', 'plus', 'pro'];
export const NAME: Record<PlanId, string> = { free: 'Free', plus: 'Plus', pro: 'Pro' };
/** An amount as the payment service writes it, in the smallest coins of its currency. */
export function money(amount: number, currency: string): string {
  const f = new Intl.NumberFormat('en-US', { style: 'currency', currency });
  return f.format(amount / 10 ** (f.resolvedOptions().maximumFractionDigits ?? 2));
}

const MB = 1024 * 1024;
/** A limit's number in words: "1", "2,000", "50 MB", "2 GB". */
export function amount(n: number, bytes: boolean): string {
  if (!bytes) return n.toLocaleString('en-US');
  return n >= 1024 * MB ? `${+(n / 1024 / MB).toFixed(1)} GB` : `${n > 0 && n < MB ? 'under 1' : Math.round(n / MB)} MB`;
}

type Shown = keyof typeof limits.free;
const made = (id: Shown, what: string, used: number, bytes = false): Limit => {
  const n = (p: PlanId) => limits[p][id] * (bytes ? MB : 1);
  return { id: bytes ? 'fileBytes' : id, what, bytes, used, max: n('free'), free: n('free'), plus: n('plus'), pro: n('pro') };
};
const SAMPLE: Billing = {
  plan: 'free', by: '', state: 'none', period: '', periodEnd: '', until: '', renews: false, canManage: false, next: null, limitsOn: true, creditsOpen: pricing.creditsOpen,
  limits: [
    made('resumes', 'Resumes you keep', 1), made('imports', 'Resumes read from a file, a month', 0), made('fileMB', 'Space for files', 6 * MB, true), made('dreamRoles', 'Companies you follow for openings', 1), made('alerts', 'Job alerts you keep', 1),
    made('pagesRead', 'Job and careers pages we read, a month', 4), made('siteQuestions', 'Questions on your website, a month', 2), made('claudeCalls', 'Requests from Claude and other tools, a day', 3), made('credits', 'Credits, a month', 0),
    made('chats', 'Chats with your log you keep', 3), made('chatMessages', 'Questions in one chat', 2), made('chatDays', 'Days an unused chat is kept', 0),
  ],
};

/** Payments may not be set up, or not answer: the page then shows the plan and says that Pro opens soon. */
const shopNow = () => api.get<Shop>('/billing/shop').catch((e) => { if (e instanceof ApiError && e.status === 401) throw e; return null; });

export function useBilling() {
  const live = useLive();
  const plan = useLoad<{ billing: Billing; shop: Shop | null }>(() => (live ? Promise.all([api.get<Billing>('/billing'), shopNow()]).then(([billing, shop]) => ({ billing, shop })) : Promise.resolve({ billing: SAMPLE, shop: null })), String(live));
  return { live, ...plan };
}
/** Both answer the address of a page at the payment service. */
export const checkout = (plan: PaidId, period: Period) => api.post<{ url: string }>('/billing/checkout', { plan, period }).then((r) => r.url);
export const portal = () => api.post<{ url: string }>('/billing/portal', {}).then((r) => r.url);

/** What moving a running subscription would mean. Nothing changes yet. */
export const lookAt = (plan: PaidId, period: Period) => api.post<{ look: Look }>('/billing/change', { plan, period }).then((r) => r.look);
export const change = (plan: PaidId, period: Period) => api.post<{ plan: Plan }>('/billing/change', { plan, period, sure: true }).then((r) => r.plan);
/** Takes back a change that has not started. */
export const stay = () => api.post<{ plan: Plan }>('/billing/stay', {}).then((r) => r.plan);

const WAITS = [0, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30];   // seconds between two looks, about two minutes in all
/**
 * After the payment page: asks our server again and again, for about two minutes, whether the payment is
 * confirmed. The server asks the payment service. What stands in the address of the page is not believed.
 */
export function useConfirm(on: boolean, onPaid: () => void) {
  const [turn, setTurn] = useState(0);
  const [state, setState] = useState<'waiting' | 'paid' | 'failed' | 'slow'>('waiting');
  useEffect(() => {
    if (!on) return;
    let gone = false, timer: ReturnType<typeof setTimeout> | undefined;
    const look = (i: number) => {
      timer = setTimeout(async () => {
        const said = await api.post<{ plan: Plan; payment: Payment }>('/billing/check', {}).catch(() => null);
        if (gone) return;
        if (said?.plan.by === 'dodo') { setState('paid'); onPaid(); return; }
        if (said?.payment === 'failed') { setState('failed'); return; }
        if (i + 1 < WAITS.length) look(i + 1); else setState('slow');
      }, WAITS[i] * 1000);
    };
    look(0);
    return () => { gone = true; if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onPaid` only reloads; a new one must not start the wait again
  }, [on, turn]);
  const again = useCallback(() => { setState('waiting'); setTurn((n) => n + 1); }, []);
  return { state, again };
}
