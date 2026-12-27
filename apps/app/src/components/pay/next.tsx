// Your next package: what to ask for, what is enough and where to walk away; which saved jobs state pay that meets it; offers side by side.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField, dateLabel } from '@/components/date-field';
import { FormBar, RemoveAsk, formStyles } from '@/components/forms';
import { Sheet } from '@/components/popover';
import { Button, Card, Field, Notice, Panel, Pill, Row, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { PAY_DATA, countryName, type NextPay, type Offer, type PayJob, type PayStore } from '@/data/pay';
import { fixedYear, mayBeSame, meets, money, percent, readAmount, saidPercent, yearly, type Meets, type Package } from '@/data/pay-math';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

import { Figures } from './compare';
import { AmountField, CurrencySelect, HIDDEN, Line, PlaceChoices, placeOf, typed, useMoney, useShown, wrong, type PayProps } from './parts';

function TargetForm({ next, store, start, onClose, onSaved }: { next: NextPay; store: PayStore; start: { role: string; country: string; region: string; currency: string; family: string; years: string }; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ role: next.role || start.role, country: next.country || start.country, region: next.country ? next.region : start.region, family: next.family || (next.role ? '' : start.family), years: next.years || start.years, currency: next.currency || start.currency, aim: typed(next.aim), low: typed(next.low), walk: typed(next.walk) });
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF((o) => ({ ...o, ...p }));
  const save = async () => {
    const n = { aim: readAmount(f.aim), low: readAmount(f.low), walk: readAmount(f.walk) }, line = [n.walk, n.low, n.aim].filter((x): x is number => x !== null);
    if (wrong(f.aim, f.low, f.walk)) return setProblem('One of the amounts cannot be read. Write it like 95000, 120k or 19.5 lakh.');
    if (!n.aim) return setProblem('Write what you will ask for first.');
    if (!f.currency) return setProblem('Pick a currency.');
    if (line.some((x, i) => i && x < line[i - 1])) return setProblem('The amounts go up: where you walk away, what is enough, what you ask for.');
    setSaving(true); setProblem(null);
    try { await store.saveNext({ ...f, ...n, role: f.role.trim() }); onSaved(); } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <Sheet open onClose={onClose} title="Your next package" icon="target" width={560} foot={<FormBar onSave={save} onCancel={onClose} saving={saving} problem={problem} />}>
      <View style={styles.form}>
        <Field label="The role you want" value={f.role} onChangeText={(role) => set({ role })} maxLength={120} placeholder="Staff engineer" />
        <PlaceChoices country at={placeOf(f)} onChange={(p) => set({ ...p, ...(p.country && !f.currency ? { currency: PAY_DATA.countries[p.country]?.currency ?? '' } : {}) })} />
        <T size="sm" tone="soft">All three are the whole package for a year, before tax.</T>
        <View style={formStyles.grid}>
          <CurrencySelect value={f.currency} onChange={(currency) => set({ currency })} />
          <AmountField label="What you ask for" value={f.aim} onChange={(aim) => set({ aim })} currency={f.currency} placeholder="Amount" />
          <AmountField label="What is enough" value={f.low} onChange={(low) => set({ low })} currency={f.currency} placeholder="Not needed" />
          <AmountField label="Where you walk away" value={f.walk} onChange={(walk) => set({ walk })} currency={f.currency} placeholder="Not needed" />
        </View>
      </View>
    </Sheet>
  );
}

const PER = ['Per year', 'Per month'] as const;
function OfferForm({ job, currency, store, onClose, onSaved }: { job: PayJob; currency: string; store: PayStore; onClose: () => void; onSaved: () => void }) {
  const o = job.offer;
  const [f, setF] = useState({ currency: o?.currency ?? currency, per: o?.per ?? 'year' as Offer['per'], fixed: typed(o?.fixed), bonus: typed(o?.bonus), stock: typed(o?.stock), other: typed(o?.other), joining: typed(o?.joining), answerBy: o?.answerBy ?? '', note: o?.note ?? '' });
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const set = (p: Partial<typeof f>) => setF((x) => ({ ...x, ...p }));
  const save = async () => {
    const n = { fixed: readAmount(f.fixed), bonus: readAmount(f.bonus), stock: readAmount(f.stock), other: readAmount(f.other), joining: readAmount(f.joining) };
    if (wrong(f.fixed, f.bonus, f.stock, f.other, f.joining)) return setProblem('One of the amounts cannot be read. Write it like 95000, 120k or 19.5 lakh.');
    if (!n.fixed) return setProblem('Write the fixed pay of the offer first.');
    if (!f.currency) return setProblem('Pick a currency.');
    setSaving(true); setProblem(null);
    try { await store.saveOffer(job.id, { ...f, ...n, note: f.note.trim() }); onSaved(); } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <Sheet open onClose={onClose} title={`Offer from ${job.company || job.title}`} icon="file-text" width={560} foot={<FormBar onSave={save} onCancel={onClose} saving={saving} problem={problem} />}>
      <View style={styles.form}>
        <Segmented options={PER} value={f.per === 'month' ? PER[1] : PER[0]} onChange={(v) => set({ per: v === PER[1] ? 'month' : 'year' })} />
        <View style={formStyles.grid}>
          <CurrencySelect value={f.currency} onChange={(c) => set({ currency: c })} />
          <AmountField label={`Fixed, per ${f.per}, before tax`} value={f.fixed} onChange={(fixed) => set({ fixed })} currency={f.currency} placeholder="Amount" />
          <AmountField label="Bonus, a year" value={f.bonus} onChange={(bonus) => set({ bonus })} currency={f.currency} />
          <AmountField label="Shares, a year" value={f.stock} onChange={(stock) => set({ stock })} currency={f.currency} />
          <AmountField label="Other, a year" value={f.other} onChange={(other) => set({ other })} currency={f.currency} />
          <AmountField label="For joining, paid once" value={f.joining} onChange={(joining) => set({ joining })} currency={f.currency} />
          <DateField label="Answer by" value={f.answerBy} onChange={(answerBy) => set({ answerBy })} box={formStyles.half} />
        </View>
        <Field label="Note" tall value={f.note} onChangeText={(note) => set({ note })} maxLength={600} placeholder="Leave, notice, days at home, when shares vest" />
        {o && <RemoveAsk what="this offer" note="The job stays on your list." onRemove={async () => { try { await store.saveOffer(job.id, null); onSaved(); return null; } catch (e) { return lineOf(e); } }} />}
      </View>
    </Sheet>
  );
}

/** One offer, or the pay now, as a column. Each has the same lines in the same order, so they read across. */
function Column({ title, note, pack, joining, answerBy, words, now, enough, onChange }: { title: string; note: string; pack: Package; joining?: number | null; answerBy?: string; words?: string; now?: Package; enough?: { amount: number; currency: string }; onChange?: () => void }) {
  const say = useMoney(), shown = useShown(), theme = useTheme(), total = yearly(pack), same = now && now.currency === pack.currency, change = same ? percent(yearly(now), total) : null;
  const target = !enough || !onChange ? '' : enough.currency !== pack.currency ? 'Other currency' : total >= enough.amount ? 'Yes' : `${money(enough.amount - total, pack.currency)} short`;
  return (
    <Card style={styles.column}>
      <View style={styles.head}><T bold numberOfLines={2}>{title}</T><T size="sm" tone="soft" numberOfLines={2}>{note}</T></View>
      <Line name="Fixed" value={say(fixedYear(pack), pack.currency)} />
      <Line name="Bonus" value={say(pack.bonus, pack.currency)} />
      <Line name="Shares" value={say(pack.stock, pack.currency)} />
      <Line name="Other" value={say(pack.other, pack.currency)} />
      <View style={[styles.sum, { borderColor: theme.line }]}><Line bold name="A year" value={say(total, pack.currency)} /></View>
      <Line name="For joining, once" value={say(joining, pack.currency)} />
      {!!onChange && <><Line name="Beside your pay now" value={change === null ? 'Not compared' : shown ? saidPercent(change) : HIDDEN} />
      <Line name="Is it enough" value={!target ? 'Not set' : shown || target === 'Other currency' ? target : HIDDEN} />
      <Line name="Answer by" value={answerBy ? dateLabel(answerBy) : 'Not set'} /></>}
      {!!words && shown && <T size="sm" tone="soft">{words}</T>}
      {onChange && <Row><Button quiet icon="edit-2" label={`Change the offer from ${title}`} onPress={onChange}>Change</Button></Row>}
    </Card>
  );
}

const MEETS: Record<Meets, string> = { all: 'Meets it', part: 'The top of the range meets it', none: 'Below it', unsure: 'Not compared' };
export function Next({ page, store, changed }: PayProps) {
  const { next, jobs } = page, now = page.pays[0], [edit, setEdit] = useState(false), [offer, setOffer] = useState<PayJob | null>(null), say = useMoney(), shown = useShown();
  const enough = next.low ?? next.aim, set = next.aim !== null && !!next.currency, same = now && now.currency === next.currency;
  const rise = (n: number | null) => { if (n === null) return undefined; const p = same ? percent(yearly(now), n) : null; return p === null ? 'a year, before tax' : shown ? `${saidPercent(p)} on what you are paid now` : 'a year, before tax'; };
  const target: Package | null = set ? { currency: next.currency, per: 'year', fixed: next.aim, bonus: null, stock: null, other: null } : null;
  const stated = jobs.filter((j) => j.stated), held = jobs.filter((j) => j.offer), waiting = jobs.filter((j) => !j.offer && j.status === 'offer'), done = () => { setEdit(false); setOffer(null); changed(); };
  const compared = enough !== null && set;
  return (
    <>
      {set ? <>
        <Panel icon="target" title={next.role || 'Your next role'} note={[next.region, next.country && countryName(next.country)].filter(Boolean).join(', ') || undefined} action={<Button quiet icon="edit-2" label="Change your next package" onPress={() => setEdit(true)}>Change</Button>}>
          <View style={styles.sums}>{([['You ask for', next.aim], ['Enough', next.low], ['You walk away under', next.walk]] as const).map(([name, n]) => (
            <View key={name} style={styles.one}><T size="sm" tone="soft">{name}</T><T size="xl" bold mono>{say(n, next.currency) || 'Not set'}</T>{n !== null && <T size="xs" tone="soft">{rise(n)}</T>}</View>
          ))}</View>
          {now && !same && <T size="sm" tone="soft">You are paid in {now.currency} now and this is in {next.currency}. We do not convert, so there is no rise in percent.</T>}
        </Panel>
      </> : <Notice icon="target" title="Set your next package" action={<Button icon="plus" onPress={() => setEdit(true)}>Set it</Button>}>What you will ask for, what is enough, and where you walk away. It is easier to decide before the talk than in it.</Notice>}

      <Panel icon="file-text" title="Offers" note="Write down each part, and read them side by side. A job is here once it is at the stage Offer.">
        {held.length === 0 && waiting.length === 0 && <T size="sm" tone="soft">No saved job is at the stage Offer.</T>}
        {held.length > 0 && <View style={styles.columns}>
          {now && <Column title="Your pay now" note={now.company || now.role || 'Now'} pack={now} />}
          {held.map((j) => <Column key={j.id} title={j.company || j.title} note={j.title} pack={j.offer!} joining={j.offer!.joining} answerBy={j.offer!.answerBy} words={j.offer!.note} now={now} enough={compared ? { amount: enough, currency: next.currency } : undefined} onChange={() => setOffer(j)} />)}
        </View>}
        {waiting.map((j) => <Row key={j.id} style={styles.wait}><View style={styles.words}><T size="sm" bold>{j.title}</T><T size="sm" tone="soft">{j.company || 'No company'}</T></View><Button quiet icon="plus" label={`Write down the offer for ${j.title}`} onPress={() => setOffer(j)}>Write down the offer</Button></Row>)}
      </Panel>

      <Panel icon="briefcase" title="Saved jobs that state their pay" note={compared ? 'Beside what is enough for you. A posting usually states the fixed pay only.' : 'Set your next package to see which ones meet it.'}>
        {stated.length === 0 && <T size="sm" tone="soft">{page.jobsRead ? `None of the ${page.jobsRead} saved jobs we could read states a range of pay.` : 'No saved job has its text yet.'}</T>}
        {stated.map((j) => (
          <Row key={j.id} style={styles.wait}>
            <View style={styles.words}><T size="sm" bold>{[j.title, j.company].filter(Boolean).join(', ')}</T><T size="sm" mono>{money(j.stated!.low, j.stated!.currency)} to {money(j.stated!.high, j.stated!.currency)} per {j.stated!.per}</T>
              {compared && mayBeSame(j.stated!, next.currency) && <T size="xs" tone="soft">The posting does not say which dollar, so we leave it to you.</T>}</View>
            {compared && <Pill>{shown ? MEETS[meets(j.stated!, enough, next.currency)] : 'Hidden'}</Pill>}
          </Row>
        ))}
      </Panel>

      {set && <Figures at={placeOf(next)} pack={target} what="The" mark="You ask" />}
      {edit && <TargetForm next={next} store={store} start={{ role: now?.role ?? '', country: now?.country ?? '', region: now?.region ?? '', currency: now?.currency ?? '', family: now?.family ?? '', years: now?.years ?? '' }} onClose={() => setEdit(false)} onSaved={done} />}
      {offer && <OfferForm key={offer.id} job={offer} currency={next.currency || now?.currency || ''} store={store} onClose={() => setOffer(null)} onSaved={done} />}
    </>
  );
}
const styles = StyleSheet.create({
  form: { gap: Spacing.three, padding: Spacing.three + 4 },
  sums: { flexDirection: 'row', flexWrap: 'wrap', columnGap: Spacing.four, rowGap: Spacing.three },
  one: { flexGrow: 1, flexBasis: 200, gap: 2 },
  columns: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  column: { flexGrow: 1, flexBasis: 240, minWidth: 0, gap: 6 },
  head: { minHeight: 66 },
  sum: { borderTopWidth: 1, paddingTop: 6 },
  wait: { flexWrap: 'nowrap', justifyContent: 'space-between' },
  words: { flex: 1, minWidth: 0, gap: 2 },
});
