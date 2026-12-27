// How it compares: published figures for the role and the country, each with its source, year and number of answers, and where
// the person's own number falls. No verdict beyond that. Where nothing was published it says so and offers what the person has.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormBar, formStyles } from '@/components/forms';
import { IconButton, Sheet } from '@/components/popover';
import { Button, Field, Notice, Outside, Panel, Pill, Row, Segmented, T, Warn } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { PAY_DATA, countryName, type Found } from '@/data/pay';
import { COVERS, figuresFor, levelOf, mineFor, money, readAmount, saySpot, yearly, type Compared, type Package, type Place } from '@/data/pay-math';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

import { AmountField, CurrencySelect, PlaceChoices, familyName, placeOf, useShown, wrong, type PayProps } from './parts';

/** The published range as a bar, with the person's number on it. The numbers under it say the same in words. */
export function RangeBar({ of: c, mine, mark = 'You' }: { of: Compared; mine: number | null; mark?: string }) {
  const theme = useTheme(), mid = c.mid ?? c.avg!;
  const all = [c.p10, c.q1, mid, c.q3, c.p90, mine ?? undefined].filter((n): n is number => n !== undefined), low = Math.min(...all) * 0.85, high = Math.max(...all) * 1.08;
  const at = (n: number) => Math.max(0, Math.min(100, ((n - low) / (high - low || 1)) * 100)), pos = (n: number) => `${at(n)}%` as const, wide = (a: number, b: number) => `${at(b) - at(a)}%` as const;
  const names: [string, number | undefined][] = [['One in ten earn less than', c.p10], ['Lower quarter mark', c.q1], [c.mid === undefined ? 'Average' : 'Middle', mid], ['Upper quarter mark', c.q3], ['One in ten earn more than', c.p90]];
  return (
    <View style={styles.range}>
      <View aria-hidden style={styles.bar}>
        <View style={[styles.track, { backgroundColor: theme.sunken }]} />
        {c.p10 !== undefined && c.p90 !== undefined && <View style={[styles.whisker, { left: pos(c.p10), width: wide(c.p10, c.p90) }]} />}
        {c.q1 !== undefined && c.q3 !== undefined && <View style={[styles.box, { left: pos(c.q1), width: wide(c.q1, c.q3) }]} />}
        <View style={[styles.mid, { left: pos(mid), backgroundColor: theme.text }]} />
        {mine !== null && <>
          <View style={[styles.mine, { left: pos(mine), backgroundColor: Brand.orange, borderColor: theme.backgroundElement }]} />
          <T size="xs" bold style={[styles.you, at(mine) > 91 ? { right: 0 } : at(mine) < 8 ? { left: 0 } : { left: pos(mine), transform: [{ translateX: '-50%' }] }]}>{mark}</T>
        </>}
      </View>
      <View style={styles.marks}>{names.filter(([, n]) => n !== undefined).map(([name, n]) => <View key={name} style={styles.mark}><T size="xs" tone="soft">{name}</T><T size="sm" bold mono>{money(n!, c.currency)}</T></View>)}</View>
    </View>
  );
}

export function SourceLine({ of: c }: { of: Compared }) {
  return (
    <View style={styles.source}>
      <T size="xs" tone="soft">{c.source.by}, {c.source.name}, {c.source.year}. {c.sample ? `${c.sample.toLocaleString('en-GB')} people in it. ` : 'The source does not give the number of people in this group. '}{c.source.says}{c.hourly ? ' We show it for 40 hours a week, all year.' : ''}</T>
      <Row gap={Spacing.three}><Outside href={c.source.url}>Open the source</Outside>{c.source.licenceUrl ? <Outside href={c.source.licenceUrl}>{c.source.licence}</Outside> : <T size="xs" tone="soft">{c.source.licence}</T>}</Row>
    </View>
  );
}

const LEVEL = { Below: 'Below the usual range', Around: 'In the usual range', Above: 'Above the usual range' } as const;
export function Compare({ of: c, pack, what = 'Your', mark }: { of: Compared; pack: Package | null; what?: string; mark?: string }) {
  const shown = useShown(), n = mineFor(c, pack), mine = shown ? n : null;
  return (
    <Panel icon="bar-chart-2" title={c.group} note={`${c.place}. ${c.wide ? 'A wide group of work, not one role. ' : ''}Per ${c.unit}, before tax.`} action={mine !== null && !c.wide ? <Pill>{LEVEL[levelOf(c, mine)]}</Pill> : undefined}>
      {mine !== null && <T>{saySpot(c, mine, what)}</T>}
      <RangeBar of={c} mine={mine} mark={mark} />
      {pack && n === null && <T size="sm" tone="soft">{what} pay is in {pack.currency} and this is in {c.currency}. We do not convert, so it is not marked.</T>}
      {pack && n !== null && !shown && <T size="sm" tone="soft">Show your amounts to see where yours falls.</T>}
      {pack && c.source.covers !== 'total' && yearly(pack) !== yearly(pack, c.source.covers) && <T size="sm" tone="soft">This source counts {COVERS[c.source.covers]}, so only that part of the package is compared.</T>}
      <SourceLine of={c} />
    </Panel>
  );
}

const PER = ['year', 'month', 'hour'] as const;
function FoundForm({ currency, onSave, onClose }: { currency: string; onSave: (f: Found) => Promise<void>; onClose: () => void }) {
  const [f, setF] = useState({ label: '', url: '', currency, per: 'year' as Found['per'], low: '', high: '' }), [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const save = async () => {
    const low = readAmount(f.low), high = readAmount(f.high) ?? low;
    if (wrong(f.low, f.high) || !low || !high) return setProblem('Write the amount, like 95000, 120k or 19.5 lakh.');
    if (!f.label.trim()) return setProblem('Say what the figure is.');
    if (!/^https:\/\/\S+\.\S+$/i.test(f.url.trim())) return setProblem('Add the link where you found it, starting with https.');
    setSaving(true); setProblem(null);
    try { await onSave({ ...f, label: f.label.trim(), url: f.url.trim(), low, high }); } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <Sheet open onClose={onClose} title="Add a figure you found" icon="link" width={520} foot={<FormBar onSave={save} onCancel={onClose} saving={saving} problem={problem} />}>
      <View style={styles.form}>
        <Field label="What it is" value={f.label} onChangeText={(label) => set({ label })} maxLength={120} placeholder="Senior engineers in Pune, a salary report" />
        <Field label="Where you found it" value={f.url} onChangeText={(url) => set({ url })} maxLength={500} placeholder="https://" autoCapitalize="none" inputMode="url" />
        <Segmented options={PER} value={f.per} onChange={(per) => set({ per })} />
        <View style={formStyles.grid}>
          <CurrencySelect value={f.currency} onChange={(c) => set({ currency: c })} />
          <AmountField label="From" value={f.low} onChange={(low) => set({ low })} currency={f.currency} placeholder="Amount" />
          <AmountField label="To" value={f.high} onChange={(high) => set({ high })} currency={f.currency} placeholder="Same, if it is one figure" />
        </View>
      </View>
    </Sheet>
  );
}

/** The figures for one place, or what to do when there are none. */
export function Figures({ at, pack, what, mark }: { at: Place; pack: Package | null; what?: string; mark?: string }) {
  const list = figuresFor(PAY_DATA, at);
  if (!at.country) return <Notice icon="map-pin" title="Say in which country">Pay is only compared inside one country.</Notice>;
  if (!at.family) return <Notice icon="search" title="Pick the closest role">We could not tell the role from the title.</Notice>;
  const narrow = list.some((c) => !c.wide), noYears = narrow && !!at.years && !list.some((c) => c.place.endsWith('years of work'));
  return (
    <>
      {!narrow && <Notice icon="info" title={`No published figure for ${familyName(at.family).toLowerCase()} in ${countryName(at.country)}`}>We only show figures we read from a public source, and we have none for this. The pay stated in jobs you saved and figures you find yourself still help.</Notice>}
      {noYears && <T size="sm" tone="soft">There is no figure for {at.years} years of work alone, so this is for any number of years.</T>}
      {list.map((c) => <Compare key={c.id} of={c} pack={pack} what={what} mark={mark} />)}
    </>
  );
}

export function HowItCompares({ page, store, changed, onAdd }: PayProps & { onAdd: () => void }) {
  const now = page.pays[0], [adding, setAdding] = useState(false), [problem, setProblem] = useState<string | null>(null);
  if (!now) return <Notice flexa="idle" title="Add your pay first" action={<Button icon="plus" onPress={onAdd}>Add your pay</Button>}>Then we can put it beside published figures for your role and country.</Notice>;
  const at = placeOf(now), { found } = page.next, stated = page.jobs.filter((j) => j.stated);
  const run = async (work: () => Promise<void>) => { setProblem(null); try { await work(); changed(); } catch (e) { setProblem(lineOf(e)); } };
  return (
    <>
      <Panel icon="sliders" title="Compared as" note={now.family ? 'Change it if another role is closer.' : at.family ? 'We picked the nearest role from your title. Change it if another is closer.' : 'We could not tell the role from your title.'}>
        <PlaceChoices country at={at} onChange={(p) => run(() => store.save({ id: now.id, ...p }))} />
        {problem && <Warn>{problem}</Warn>}
      </Panel>
      <Figures at={at} pack={now} />
      <Panel icon="briefcase" title="Stated in jobs you saved" note="Read from the text of the posting. Usually the fixed pay.">
        {stated.length === 0 ? <T size="sm" tone="soft">{page.jobsRead ? `None of the ${page.jobsRead} saved jobs we could read states a range of pay.` : 'No saved job has its text yet.'}</T>
          : stated.map((j) => <View key={j.id} style={styles.item}><T size="sm" bold>{[j.title, j.company].filter(Boolean).join(', ')}</T><T size="sm" mono>{money(j.stated!.low, j.stated!.currency)} to {money(j.stated!.high, j.stated!.currency)} per {j.stated!.per}</T>{j.stated!.currency === '$' && <T size="xs" tone="soft">The posting does not say which dollar.</T>}<T size="xs" tone="soft">{`"${j.stated!.quote}"`}</T></View>)}
      </Panel>
      <Panel icon="link" title="Figures you found" note="Kept with their link, so you can show where they are from." action={found.length < 10 ? <Button quiet icon="plus" onPress={() => setAdding(true)}>Add</Button> : undefined}>
        {found.length === 0 && <T size="sm" tone="soft">None yet. A salary report, a job board or a union table all work.</T>}
        {found.map((f, i) => (
          <Row key={`${f.url}${i}`} style={styles.found}>
            <View style={styles.words}><T size="sm" bold>{f.label}</T><T size="sm" mono>{money(f.low, f.currency)}{f.high !== f.low ? ` to ${money(f.high, f.currency)}` : ''} per {f.per}</T><Outside href={f.url}>Open the link</Outside></View>
            <IconButton icon="trash-2" label={`Remove ${f.label}`} onPress={() => run(() => store.saveNext({ found: found.filter((_, k) => k !== i) }))} />
          </Row>
        ))}
      </Panel>
      {adding && <FoundForm currency={now.currency} onClose={() => setAdding(false)} onSave={async (f) => { await store.saveNext({ found: [...found, f] }); setAdding(false); changed(); }} />}
    </>
  );
}
const styles = StyleSheet.create({
  range: { gap: Spacing.two + 2 },
  bar: { height: 48 },
  track: { position: 'absolute', left: 0, right: 0, top: 26, height: 14, borderRadius: 7 },
  whisker: { position: 'absolute', top: 32, height: 2, backgroundColor: Brand.teal },
  box: { position: 'absolute', top: 26, height: 14, borderRadius: 4, backgroundColor: Brand.teal, opacity: 0.55 },
  mid: { position: 'absolute', top: 23, width: 2, height: 20, marginLeft: -1 },
  mine: { position: 'absolute', top: 25, width: 16, height: 16, borderRadius: 8, borderWidth: 2, marginLeft: -8 },
  you: { position: 'absolute', top: 0 },
  marks: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four, rowGap: Spacing.two },
  mark: { minWidth: 96 },
  source: { gap: 6 },
  form: { gap: Spacing.three, padding: Spacing.three + 4, borderRadius: Radius.card },
  item: { gap: 2 },
  found: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
