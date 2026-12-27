// Writing down pay: a raise, a new job, or an old one.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { FormBar, RemoveAsk, formStyles } from '@/components/forms';
import { Sheet } from '@/components/popover';
import { Field, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { PAY_DATA, type Pay, type PayDraft, type PayStore } from '@/data/pay';
import { money, readAmount, yearly } from '@/data/pay-math';
import { lineOf } from '@/data/use-load';

import { AmountField, CountrySelect, CurrencySelect, PlaceChoices, placeOf, typed, wrong } from './parts';

const PER = ['Per year', 'Per month'] as const;
/** `from`: the pay before it, so that a raise needs only the new amount and the day. */
export function PayForm({ pay, from, start, store, onClose, onSaved }: { pay?: Pay; from?: Pay; start?: { role?: string }; store: PayStore; onClose: () => void; onSaved: () => void }) {
  const was = pay ?? from;
  const [f, setF] = useState({ since: pay?.since ?? '', role: was?.role ?? start?.role ?? '', company: was?.company ?? '', city: was?.city ?? '', country: was?.country ?? '', region: was?.region ?? '', family: was?.family ?? '', years: was?.years ?? '', currency: was?.currency ?? '', per: was?.per ?? 'year' as Pay['per'],
    fixed: typed(pay?.fixed), bonus: typed(was?.bonus), stock: typed(was?.stock), other: typed(was?.other), note: pay?.note ?? '' });
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const parts = { fixed: readAmount(f.fixed), bonus: readAmount(f.bonus), stock: readAmount(f.stock), other: readAmount(f.other) }, bad = wrong(f.fixed, f.bonus, f.stock, f.other);
  const save = async () => {
    if (bad) return setProblem('One of the amounts cannot be read. Write it like 95000, 120k or 19.5 lakh.');
    if (!parts.fixed) return setProblem('Write the fixed pay first.');
    if (!f.currency) return setProblem('Pick a currency.');
    if (!f.since) return setProblem('Say from which day you were paid this.');
    setSaving(true); setProblem(null);
    const draft: PayDraft = { ...f, ...parts, role: f.role.trim(), company: f.company.trim(), city: f.city.trim(), note: f.note.trim(), ...(pay ? { id: pay.id } : {}) };
    try { await store.save(draft); onSaved(); } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <Sheet open onClose={onClose} title={pay ? 'Change this pay' : from ? 'Add a change of pay' : 'Add your pay'} icon="credit-card" width={560} foot={<FormBar onSave={save} onCancel={onClose} saving={saving} problem={problem} />}>
      <View style={styles.form}>
        <View style={formStyles.grid}>
          <Field label="Role" value={f.role} onChangeText={(role) => set({ role })} maxLength={120} placeholder="Software engineer" box={formStyles.half} />
          <Field label="Company" value={f.company} onChangeText={(company) => set({ company })} maxLength={100} placeholder="Not needed" box={formStyles.half} />
          <CountrySelect value={f.country} onChange={(country) => set({ country, region: '', currency: f.currency || PAY_DATA.countries[country]?.currency || '' })} />
          <Field label="City" value={f.city} onChangeText={(city) => set({ city })} maxLength={80} placeholder="Not needed" box={formStyles.half} />
          <DateField label="Paid this from" value={f.since} onChange={(since) => set({ since })} box={formStyles.half} />
          <CurrencySelect value={f.currency} onChange={(currency) => set({ currency })} />
        </View>
        <View style={styles.block}>
          <T size="sm">Fixed pay is</T>
          <Segmented options={PER} value={f.per === 'month' ? PER[1] : PER[0]} onChange={(v) => set({ per: v === PER[1] ? 'month' : 'year' })} />
        </View>
        <View style={formStyles.grid}>
          <AmountField label={`Fixed, per ${f.per}, before tax`} value={f.fixed} onChange={(fixed) => set({ fixed })} currency={f.currency} placeholder="95000, 120k or 19.5 lakh" />
          <AmountField label="Bonus, a year" value={f.bonus} onChange={(bonus) => set({ bonus })} currency={f.currency} />
          <AmountField label="Shares, a year" value={f.stock} onChange={(stock) => set({ stock })} currency={f.currency} />
          <AmountField label="Other, a year" value={f.other} onChange={(other) => set({ other })} currency={f.currency} />
        </View>
        {!bad && !!parts.fixed && !!f.currency && <T size="sm" tone="soft">The whole package for a year: <T size="sm" bold mono>{money(yearly({ ...parts, per: f.per, currency: f.currency }), f.currency)}</T></T>}
        <PlaceChoices at={placeOf(f)} onChange={set} />
        <T size="xs" tone="soft">The closest role is only used to find published figures to compare with.</T>
        <Field label="Note" tall value={f.note} onChangeText={(note) => set({ note })} maxLength={600} placeholder="What the bonus depends on, when shares vest" />
        {pay && <RemoveAsk what="this pay" onRemove={async () => { try { await store.remove(pay.id); onSaved(); return null; } catch (e) { return lineOf(e); } }} />}
      </View>
    </Sheet>
  );
}
const styles = StyleSheet.create({ form: { gap: Spacing.three, padding: Spacing.three + 4 }, block: { gap: 6, alignItems: 'flex-start' } });
