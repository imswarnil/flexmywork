// The companies whose openings we can read, from our own address, once, when a name is first asked for. It is looked through here, on the
// device: what a person types is sent nowhere until they press "Look for it". Without the list a company is simply typed.
import { useEffect, useState } from 'react';

import { config } from '@/lib/config';

import { companiesFrom, type Known } from './find-companies';

const FROM = /^https?:/.test(config.apiBase) ? new URL('/companies.json', config.apiBase).href : '/companies.json';
let list: Known[] | null = null, coming: Promise<Known[]> | null = null;
const load = () => (coming ??= fetch(FROM).then((r) => (r.ok ? r.json() : Promise.reject(new Error('no list')))).then((d) => (list = companiesFrom(d))).catch(() => { coming = null; return []; }));
export function useCompanyList(): Known[] {
  const [all, setAll] = useState(list ?? []);
  useEffect(() => { let gone = false; if (!all.length) load().then((c) => { if (!gone && c.length) setAll(c); }); return () => { gone = true; }; }, [all.length]);
  return all;
}
