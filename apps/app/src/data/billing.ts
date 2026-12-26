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
export type Plan = { plan: 'free' | 'pro'; by: string; state: PlanState; period: Period | ''; periodEnd: string; until: string; renews: boolean; canManage: boolean };
export type Limit = { id: string; what: string; bytes: boolean; used: number; max: number; free: number; pro: number };
export type Billing = Plan & { limitsOn: boolean; limits: Limit[] };
/** What can be bought, from the billing function. Null when payments are not set up. */
export type Shop = { mode: 'test' | 'live'; open: boolean; periods: Period[]; message?: string };
export type Payment = 'none' | 'processing' | 'succeeded' | 'failed';

const { prices, limits } = pricing;
const dollars = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`, rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const PRICE = {
  monthly: { big: dollars(prices.monthly.usd), note: `Paid every month, before tax. ${rupees(prices.monthly.inr)} in India.` },
  yearly: { big: dollars(prices.yearly.usd / 12), note: `${dollars(prices.yearly.usd)} paid once a year, before tax. ${rupees(prices.yearly.inr)} in India.` },
};
export const YEARLY_SAVES = Math.round((1 - prices.yearly.usd / 12 / prices.monthly.usd) * 100);

const MB = 1024 * 1024;
/** A limit's number in words: "1", "2,000", "50 MB", "2 GB". */
export function amount(n: number, bytes: boolean): string {
  if (!bytes) return n.toLocaleString('en-US');
  return n >= 1024 * MB ? `${+(n / 1024 / MB).toFixed(1)} GB` : `${n > 0 && n < MB ? 'under 1' : Math.round(n / MB)} MB`;
}

const made = (id: string, what: string, used: number, free: number, pro: number, bytes = false): Limit => ({ id, what, bytes, used, max: free, free, pro });
const SAMPLE: Billing = {
  plan: 'free', by: '', state: 'none', period: '', periodEnd: '', until: '', renews: false, canManage: false, limitsOn: true,
  limits: [
    made('resumes', 'Resumes you keep', 1, limits.free.resumes, limits.pro.resumes), made('imports', 'Resumes read from a file, a month', 0, limits.free.imports, limits.pro.imports),
    made('fileBytes', 'Space for files', 18 * MB, limits.free.fileMB * MB, limits.pro.fileMB * MB, true), made('dreamRoles', 'Dream roles you follow', 2, limits.free.dreamRoles, limits.pro.dreamRoles),
    made('siteQuestions', 'Questions on your website, a month', 6, limits.free.siteQuestions, limits.pro.siteQuestions), made('claudeCalls', 'Requests from Claude, a day', 4, limits.free.claudeCalls, limits.pro.claudeCalls),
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
export const checkout = (period: Period) => api.post<{ url: string }>('/billing/checkout', { period }).then((r) => r.url);
export const portal = () => api.post<{ url: string }>('/billing/portal', {}).then((r) => r.url);

const WAITS = [0, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30];   // seconds between two looks, about two minutes in all
/**
 * After the payment page: asks our server again and again, for about two minutes, whether the payment is
 * confirmed. The server asks the payment service. What stands in the address of the page is not believed.
 */
export function useConfirm(on: boolean, onPro: () => void) {
  const [turn, setTurn] = useState(0);
  const [state, setState] = useState<'waiting' | 'pro' | 'failed' | 'slow'>('waiting');
  useEffect(() => {
    if (!on) return;
    let gone = false, timer: ReturnType<typeof setTimeout> | undefined;
    const look = (i: number) => {
      timer = setTimeout(async () => {
        const said = await api.post<{ plan: Plan; payment: Payment }>('/billing/check', {}).catch(() => null);
        if (gone) return;
        if (said?.plan.plan === 'pro') { setState('pro'); onPro(); return; }
        if (said?.payment === 'failed') { setState('failed'); return; }
        if (i + 1 < WAITS.length) look(i + 1); else setState('slow');
      }, WAITS[i] * 1000);
    };
    look(0);
    return () => { gone = true; if (timer) clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `onPro` only reloads; a new one must not start the wait again
  }, [on, turn]);
  const again = useCallback(() => { setState('waiting'); setTurn((n) => n + 1); }, []);
  return { state, again };
}
