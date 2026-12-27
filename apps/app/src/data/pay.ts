// Pay: what the person is paid, their next package, offers, and points for the talk (`GET pay`, `GET pay-points`, services/app/API.md).
// The most private rows there are: read on the Pay page only. Never send an amount, a role or a place from here to analytics.
import { useMemo } from 'react';

import figures from '@flexmywork/shared/pay-data.json';

import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import type { Package, PayData, Stated } from './pay-math';
import { ENTRIES, OPENINGS } from './sample';

export const PAY_DATA = figures as unknown as PayData;
export type Pay = Package & { id: string; since: string; role: string; company: string; country: string; region: string; city: string; family: string; years: string; note: string };
export type PayDraft = Partial<Omit<Pay, 'id'>> & { id?: string };
/** A figure the person found themselves, and where. */
export type Found = { label: string; url: string; currency: string; per: 'year' | 'month' | 'hour'; low: number; high: number };
export type NextPay = { role: string; country: string; region: string; family: string; years: string; currency: string; aim: number | null; low: number | null; walk: number | null; found: Found[] };
export type Offer = Package & { /** Paid once. */ joining: number | null; answerBy: string; note: string };
export type PayJob = { id: string; title: string; company: string; place: string; status: string; stated: Stated | null; offer: Offer | null };
export type PayPage = { pays: Pay[]; next: NextPay; jobs: PayJob[]; /** Saved jobs whose text was read for pay. */ jobsRead: number };
export type Point = { kind: 'entry' | 'project'; id: string; date: string; text: string; why: string };
export type Points = { since: string; entries: number; points: Point[] };

export interface PayStore {
  page(): Promise<PayPage>;
  points(): Promise<Points>;
  save(pay: PayDraft): Promise<void>;
  remove(id: string): Promise<void>;
  saveNext(next: Partial<NextPay>): Promise<void>;
  saveOffer(jobId: string, offer: Offer | null): Promise<void>;
}
const livePay: PayStore = {
  page: () => api.get<PayPage>('/pay'),
  points: () => api.get<Points>('/pay-points'),
  save: async (pay) => { await api.post('/pay', pay); },
  remove: async (id) => { await api.post('/pay-remove', { id }); },
  saveNext: async (next) => { await api.post('/pay-next', next); },
  saveOffer: async (jobId, offer) => { await api.post('/pay-offer', offer ? { jobId, ...offer } : { jobId, remove: true }); },
};

// ---- A guest: the made-up person's made-up pay, in memory. What it is compared with is real ----
function makeSample(): PayStore {
  const at = (id: string, since: string, company: string, role: string, more: Partial<Pay>): Pay => ({ id, since, company, role, country: 'IN', region: '', city: 'Pune', currency: 'INR', per: 'year', fixed: null, bonus: null, stock: null, other: null, family: 'software', years: '', note: '', ...more });
  let pays: Pay[] = [
    at('p5', '2026-05-04', 'Quillmate Logistics', 'Senior Software Engineer', { country: 'PT', city: 'Lisbon', currency: 'EUR', fixed: 54000, bonus: 4000, years: '6 to 10' }),
    at('p4', '2024-04-01', 'Fernhollow Health', 'Software Engineer', { fixed: 2150000, bonus: 150000 }),
    at('p3', '2022-07-04', 'Fernhollow Health', 'Software Engineer', { fixed: 1700000, bonus: 100000 }),
    at('p2', '2021-08-02', 'Mossgate Systems', 'Software Engineer', { fixed: 1150000 }),
    at('p1', '2018-03-05', 'Bluekettle Studio', 'Junior Developer', { fixed: 480000 }),
  ];
  let next: NextPay = { role: 'Staff Engineer, Platform', country: 'PT', region: '', family: 'software', years: '6 to 10', currency: 'EUR', aim: 78000, low: 70000, walk: 64000, found: [] };
  const offer = (o: Partial<Offer>): Offer => ({ currency: 'EUR', per: 'year', fixed: null, bonus: null, stock: null, other: null, joining: null, answerBy: '', note: '', ...o });
  const day = (ago: number) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);
  const stated = (low: number, high: number): Stated => ({ currency: 'EUR', per: 'year', low, high, quote: `Salary: €${low.toLocaleString('en-GB')} to €${high.toLocaleString('en-GB')} per year, by experience.` });
  let jobs: PayJob[] = OPENINGS.map((o, i) => ({ id: `o${i}`, title: o.title, company: o.company, place: o.place, status: ['interview', 'offer', 'offer', 'saved', 'saved'][i] ?? 'saved',
    stated: [stated(72000, 88000), stated(58000, 72000), null, stated(48000, 60000), null][i] ?? null,
    offer: [null, offer({ fixed: 66000, bonus: 6000, stock: 4000, joining: 3000, answerBy: day(-9) }), offer({ fixed: 70000, bonus: 3500, answerBy: day(-13) })][i] ?? null }));
  let n = 0;
  return {
    page: async () => ({ pays: [...pays].sort((a, b) => b.since.localeCompare(a.since)), next, jobs: jobs.filter((j) => j.stated || j.offer || j.status === 'offer'), jobsRead: jobs.length }),
    points: async () => ({ since: '2026-05-04', entries: ENTRIES.length, points: ENTRIES.filter((e) => e.kind !== 'learned' && !e.span && /\d/.test(e.text)).slice(0, 5).map((e) => ({ kind: 'entry' as const, id: e.id, date: day(e.daysAgo), text: e.text, why: 'It has a number' })) }),
    save: async (d) => {
      const old = pays.find((p) => p.id === d.id), one = { ...(old ?? at(`g${++n}`, d.since ?? day(0), '', '', { family: '', city: '', country: '' })), ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) } as Pay;
      pays = old ? pays.map((p) => (p.id === one.id ? one : p)) : [one, ...pays];
    },
    remove: async (id) => { pays = pays.filter((p) => p.id !== id); },
    saveNext: async (d) => { next = { ...next, ...d }; },
    saveOffer: async (jobId, o) => { jobs = jobs.map((j) => (j.id === jobId ? { ...j, offer: o } : j)); },
  };
}
let sample: PayStore | null = null;
export function usePay(): PayStore {
  const isLive = useLive();
  return useMemo(() => (isLive ? livePay : (sample ??= makeSample())), [isLive]);
}

// Countries by their two letters, named by the browser. Published figures exist for the ones in PAY_DATA only.
const CODES = 'AF AL DZ AD AO AR AM AU AT AZ BS BH BD BB BY BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV TD CL CN CO CR HR CU CY CZ CD DK DJ DO EC EG SV EE ET FJ FI FR GA GM GE DE GH GR GT GN GY HT HN HK HU IS IN ID IR IQ IE IL IT CI JM JP JO KZ KE KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MR MU MX MD MC MN ME MA MZ MM NA NP NL NZ NI NE NG MK NO OM PK PS PA PG PY PE PH PL PT PR QA RO RU RW SA SN RS SC SL SG SK SI SO ZA KR ES LK SD SE CH SY TW TJ TZ TH TG TT TN TR TM UG UA AE GB US UY UZ VE VN YE ZM ZW'.split(' ');
let names: { of(code: string): string | undefined } | null = null;
try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* a phone without the list shows the letters */ }
export const countryName = (code: string) => PAY_DATA.countries[code]?.name ?? names?.of(code) ?? code;
export const COUNTRIES = CODES.map((id) => ({ id, label: countryName(id) })).sort((a, b) => a.label.localeCompare(b.label));
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'ARS', 'AUD', 'BDT', 'BGN', 'BRL', 'CAD', 'CHF', 'CLP', 'CNY', 'COP', 'CZK', 'DKK', 'EGP', 'GHS', 'HKD', 'HUF', 'IDR', 'ILS', 'JPY', 'KES', 'KRW', 'KWD', 'LKR', 'MAD', 'MXN', 'MYR', 'NGN', 'NOK', 'NPR', 'NZD', 'PEN', 'PHP', 'PKR', 'PLN', 'QAR', 'RON', 'RSD', 'SAR', 'SEK', 'SGD', 'THB', 'TRY', 'TWD', 'UAH', 'VND', 'ZAR'];
