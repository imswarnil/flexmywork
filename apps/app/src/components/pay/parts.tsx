// What the four parts of the Pay page share: whether amounts are shown, an amount, a box to type one in, and the choices.
import { createContext, useContext } from 'react';
import { StyleSheet, View } from 'react-native';

import { formStyles } from '@/components/forms';
import { Select } from '@/components/picker';
import { Field, T } from '@/components/ui';
import { COUNTRIES, CURRENCIES, PAY_DATA, type NextPay, type Pay, type PayPage, type PayStore } from '@/data/pay';
import { YEAR_BANDS, familyFor, money, readAmount, regionsOf, yearsMatter, type Place } from '@/data/pay-math';

export type PayProps = { page: PayPage; store: PayStore; /** After a change: read it again. */ changed: () => void };

/** Amounts are hidden until the person asks to see them (kept on this device). Published figures are always shown. */
export const Shown = createContext(false);
export const useShown = () => useContext(Shown);
export const HIDDEN = '••••••';
export function useMoney() {
  const shown = useShown();
  return (n: number | null | undefined, currency: string, short = false) => (n === null || n === undefined ? '' : shown ? money(n, currency, short) : HIDDEN);
}

/** An amount as text while it is typed, with what we read from it under the box when that is not plain. */
export function AmountField({ label, value, onChange, currency, placeholder = 'None' }: { label: string; value: string; onChange: (v: string) => void; currency: string; placeholder?: string }) {
  const n = readAmount(value), odd = Number.isNaN(n);
  const hint = odd ? 'Write one amount, like 95000, 120k or 19.5 lakh.' : n !== null && /[a-z]/i.test(value) ? money(n, currency) : undefined;
  return <Field label={label} value={value} onChangeText={onChange} inputMode="text" autoComplete="off" autoCorrect={false} maxLength={24} placeholder={placeholder} hint={hint} box={formStyles.half} />;
}
export const typed = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n));
export const wrong = (...texts: string[]) => texts.some((t) => Number.isNaN(readAmount(t)));

export const familyOptions = [...PAY_DATA.families].sort((a, b) => a.name.localeCompare(b.name)).map((f) => ({ id: f.id, label: f.name }));
export const familyName = (id: string) => PAY_DATA.families.find((f) => f.id === id)?.name ?? '';
/** Where to look: what was chosen, and for the role the nearest one to the title when nothing was. */
export const placeOf = (r: Pick<Pay | NextPay, 'family' | 'role' | 'country' | 'region' | 'years'>): Place => ({ family: familyName(r.family) ? r.family : familyFor(r.role, PAY_DATA.families), country: r.country, region: r.region, years: r.years });

export const CountrySelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => <View style={formStyles.half}><Select label="Country" value={value} options={COUNTRIES} onChange={onChange} placeholder="Pick a country" /></View>;
export const CurrencySelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <View style={formStyles.half}>
    <Select label="Currency" value={value} options={(CURRENCIES.includes(value) || !value ? CURRENCIES : [value, ...CURRENCIES]).map((c) => ({ id: c, label: c }))} onChange={onChange}
      onAdd={async (name) => { const c = name.trim().toUpperCase(); if (!/^[A-Z]{3}$/.test(c)) return 'A currency is three letters, like SEK.'; onChange(c); return null; }} />
  </View>
);

/** Role, region and years, as the published figures know them. Region and years only where a source has them. */
export function PlaceChoices({ at, onChange, country }: { at: Place; onChange: (p: Partial<Place>) => void; country?: boolean }) {
  const regions = regionsOf(PAY_DATA, at.country);
  return (
    <View style={formStyles.grid}>
      <View style={formStyles.half}><Select label="Closest role" value={at.family} options={familyOptions} onChange={(family) => onChange({ family })} placeholder="Pick the closest role" /></View>
      {country && <CountrySelect value={at.country} onChange={(c) => onChange({ country: c, region: '' })} />}
      {regions.length > 0 && <View style={formStyles.half}><Select label="Region" value={at.region ?? ''} none="The whole country" options={regions.map((r) => ({ id: r, label: r }))} onChange={(region) => onChange({ region })} /></View>}
      {yearsMatter(PAY_DATA, at) && <View style={formStyles.half}><Select label="Years of work" value={at.years ?? ''} none="Any" options={YEAR_BANDS.map((y) => ({ id: y, label: `${y} years` }))} onChange={(years) => onChange({ years })} /></View>}
    </View>
  );
}

/** A name on the left, a number on the right. */
export function Line({ name, value, bold, note }: { name: string; value: string; bold?: boolean; note?: string }) {
  return <View style={styles.line}><View style={styles.name}><T size="sm" tone={bold ? 'text' : 'soft'} bold={bold}>{name}</T>{!!note && <T size="xs" tone="soft">{note}</T>}</View><T size="sm" bold={bold} mono>{value || 'None'}</T></View>;
}
const styles = StyleSheet.create({ line: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, minHeight: 24 }, name: { flex: 1, minWidth: 0 } });
