// One dream company: the openings there that fit, what they keep asking for, the jobs you saved from it, and your plan.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Board } from '@/components/jobs/board';
import { dayWords, isFresh, OpeningCard, savedAs } from '@/components/jobs/opening';
import { JobSkills } from '@/components/jobs/skills';
import { STATUS } from '@/components/jobs/status';
import { Go } from '@/components/go-row';
import { CompanyMark } from '@/components/marks';
import { ago } from '@/components/shell';
import { Button, Card, Done, Notice, Outside, Panel, Pill, Row, Split, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { saveOpening, useJobs } from '@/data/jobs';
import type { PlanGoal } from '@/data/journey';
import type { Job } from '@/data/live';
import { useMore, type Watch } from '@/data/more';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

import { CompanyWindow } from './add';
import { PlanCard, keepsAll } from './list';

/** The skills its openings that fit name, the most often named first. */
function askedBy(w: Watch) {
  const count = (what: 'have' | 'missing') => { const n = new Map<string, number>(); for (const f of w.findings) if (f.match) for (const s of f[what] ?? []) n.set(s, (n.get(s) ?? 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map(([s]) => s); };
  return { have: count('have'), missing: count('missing') };
}

type Props = { watch: Watch; board: Board; plans: PlanGoal[]; onPlan: (id: string) => void; onMake: (job?: Job) => void; onJob: (id: string) => void; onGone: () => void };
export function DreamCompany({ watch: w, board: b, plans, onPlan, onMake, onJob, onGone }: Props) {
  const more = useMore(), jobsApi = useJobs();
  const [edit, setEdit] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const check = async () => {
    setBusy(true); setSaid(null);
    try { const out = await more.checkWatch(w.id); b.putWatch(out.watch); setSaid({ ok: out.result === 'ok', text: out.message }); track('watch_checked', { result: out.result, matches: out.matches, fresh: out.fresh.length }); }
    catch (e) { setSaid({ ok: false, text: lineOf(e) }); }
    setBusy(false);
  };
  const fits = w.findings.filter((f) => f.match).sort((x, y) => Number(isFresh(y)) - Number(isFresh(x)) || y.score - x.score), all = keepsAll(w), asked = askedBy(w), here = b.jobs.filter((j) => j.company.trim().toLowerCase() === w.company.trim().toLowerCase());
  return (
    <>
      <Card>
        <View style={styles.head}>
          <CompanyMark name={w.company} icon={w.icon} size={54} />
          <View style={styles.words}>
            <T size="xl" bold accessibilityRole="header">{w.company}</T>
            <T size="sm" tone="soft">{!w.url ? 'No website yet, so we cannot read its openings.' : !w.lastChecked ? 'Not read yet.' : all ? `${w.listed ?? fits.length} openings. Read ${ago(w.lastChecked)}.` : `${fits.length} of ${w.listed ?? w.findings.length} openings fit you. Read ${ago(w.lastChecked)}.`}</T>
          </View>
          <Row style={styles.end}>
            {w.url !== '' && <Outside href={w.url}>Its page</Outside>}
            <Button quiet icon="refresh-cw" label={`Look at ${w.company} now`} onPress={check} disabled={!w.url || busy || b.checksLeft <= 0}>{busy ? 'Reading.' : 'Look now'}</Button>
            <Button quiet icon="edit-2" label={`Change what we look for at ${w.company}`} onPress={() => setEdit(true)}>Change</Button>
          </Row>
        </View>
        <Row gap={6}>
          {(w.titles.length ? w.titles : b.role ? [b.role] : []).map((t) => <Pill key={t} icon="briefcase">{t}</Pill>)}
          {w.keywords.map((k) => <Pill key={k} icon="hash">{k}</Pill>)}
          {!!w.place && <Pill icon="map-pin">{w.place}</Pill>}
          {(w.exclude ?? []).map((k) => <Pill key={k} icon="slash">not {k}</Pill>)}
        </Row>
        {edit && <CompanyWindow start={w} role={b.role} jobs={b.jobs} watches={b.watches} onClose={() => setEdit(false)} onOpen={() => setEdit(false)} onSaved={(next, line) => { b.putWatch(next); setEdit(false); setSaid({ ok: true, text: line }); }}
          onRemove={async () => { try { await more.removeWatch(w.id); track('watch_removed'); onGone(); return null; } catch (e) { return lineOf(e); } }} />}
        {said && (said.ok ? <Done>{said.text}</Done> : <Warn>{said.text}</Warn>)}
      </Card>
      <Split sideWidth={320} side={<>
        <Panel icon="map" title="Your plan" note={plans.length ? undefined : 'What to work on to be ready for them.'}>
          {plans.map((g) => <PlanCard key={g.id} plan={g} onPress={() => onPlan(g.id)} />)}
          <Row><Button quiet={plans.length > 0} icon="plus" onPress={() => onMake()}>{plans.length ? 'Another plan' : `Plan for ${w.company}`}</Button></Row>
        </Panel>
        {(asked.have.length > 0 || asked.missing.length > 0) && <Panel icon="award" title="What they ask for" note="In the openings that fit you."><JobSkills have={asked.have} missing={asked.missing} most={8} reason={{ kind: 'watch', id: w.id, label: w.company }} /></Panel>}
        {here.length > 0 && <Panel icon="bookmark" title="Your jobs here"><View>{here.map((j) => <Go key={j.id} icon="briefcase" title={j.title} note={STATUS[j.status].label} onPress={() => onJob(j.id)} />)}</View></Panel>}
      </>}>
        <T size="lg" bold accessibilityRole="header">{fits.length && !all ? 'Openings that fit you' : 'Openings'}</T>
        {all && <Card><T bold>Which roles do you want there?</T><T size="sm" tone="soft">Say one or two, and we keep only the openings that fit.</T><Row><Button icon="briefcase" onPress={() => setEdit(true)}>Say which roles</Button></Row></Card>}
        {fits.map((f) => <OpeningCard key={`${f.title} ${f.url}`} bare saved={savedAs(b.jobs, { title: f.title, company: w.company, url: f.url })} onSaved={b.onSaved} onApply={b.apply} onPlan={onMake}
          o={{ key: f.url, title: f.title, company: w.company, icon: w.icon, place: f.place, url: f.url, when: `seen ${dayWords(f.firstSeen)}`, fresh: isFresh(f), score: f.score, have: f.have ?? [], missing: f.missing ?? [], matched: f.matched,
            take: () => saveOpening(jobsApi, { title: f.title, company: w.company, url: f.url, place: f.place }) }} />)}
        {!fits.length && <Notice icon="search" title={w.url ? 'Nothing that fits just now.' : 'We do not know its website yet.'} action={w.url ? undefined : <Button icon="link" onPress={() => setEdit(true)}>Add its website</Button>}>{w.url ? 'We look again every few days when you open the app. A plan now means you are ready when one appears.' : 'With it we can read its openings and tell you when one fits.'}</Notice>}
      </Split>
    </>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 220, gap: 2 },
  end: { marginLeft: 'auto' },
});
