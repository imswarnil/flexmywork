// Dream roles: the companies a person wants to work at, the titles they want there and, when they
// have it, the careers page. "Check now" reads that page once and lists the openings that match.
// Nothing runs in the background: a page is read when the person asks. A guest's are made up.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormBar, RemoveAsk, formStyles, listOf } from '@/components/forms';
import { Icon } from '@/components/icon';
import { ago } from '@/components/shell';
import { Button, Card, Done, Field, Label, Notice, Outside, Pill, Row, Screen, Split, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { live } from '@/data/live';
import { useMore, type Finding, type Watch } from '@/data/more';
import { lineOf, useLoad } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

type Draft = { id?: string; company: string; titles: string; keywords: string; url: string };
const blank: Draft = { company: '', titles: '', keywords: '', url: '' };

function WatchForm({ start, onSave, onCancel }: { start: Draft; onSave: (d: Draft) => Promise<string | null>; onCancel: () => void }) {
  const [f, setF] = useState(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setF({ ...f, ...patch });
  const save = async () => {
    if (!f.company.trim()) return setProblem('Name the company.');
    if (f.url.trim() && !/^https:\/\//i.test(f.url.trim())) return setProblem('The careers page link has to start with https://.');
    setSaving(true); setProblem(null);
    const said = await onSave(f);
    if (said) { setProblem(said); setSaving(false); }
  };
  return (
    <Card>
      <Label>{f.id ? 'Change this dream role' : 'Add a dream role'}</Label>
      <View style={formStyles.grid}>
        <Field label="Company" value={f.company} onChangeText={(company) => set({ company })} maxLength={120} placeholder="Where you want to work" autoFocus box={formStyles.half} />
        <Field label="Titles you want there, with commas" value={f.titles} onChangeText={(titles) => set({ titles })} placeholder="Staff Engineer, Platform Engineer" box={formStyles.half} />
        <Field label="Words that matter to you, with commas (optional)" value={f.keywords} onChangeText={(keywords) => set({ keywords })} autoCapitalize="none" placeholder="payments, remote" box={formStyles.half} />
        <Field label="Their careers page (optional)" value={f.url} onChangeText={(url) => set({ url })} maxLength={300} autoCapitalize="none" placeholder="https://" box={formStyles.half} />
      </View>
      <T size="xs" tone="soft">With a careers page we can list its openings and mark the ones that match your titles. Links from Greenhouse, Lever, Ashby, Workable, SmartRecruiters and Recruitee work best, and so do company pages that use them.</T>
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={f.id ? 'Save' : 'Add dream role'} />
    </Card>
  );
}

function Opening({ f, fresh, company }: { f: Finding; fresh: boolean; company: string }) {
  const theme = useTheme();
  const isLive = useLive();
  const [state, setState] = useState<'idle' | 'busy' | 'saved' | string>('idle');
  const save = async () => {
    if (!isLive) return setState('saved');
    setState('busy');
    try { await live.saveJob({ title: f.title, company, url: f.url }); track('job_saved'); setState('saved'); }
    catch (e) { setState(lineOf(e)); }
  };
  return (
    <View style={[styles.opening, { borderColor: theme.line }]}>
      <View style={[styles.score, { backgroundColor: f.match ? theme.okBg : theme.backgroundSelected }]}><T size="xs" bold style={{ color: f.match ? theme.okText : theme.textSecondary }}>{f.score}</T></View>
      <View style={styles.flex}>
        <Row gap={6}><T size="sm" bold style={styles.shrink}>{f.title}</T>{fresh && <Pill dot={Brand.orange}>New</Pill>}</Row>
        <T size="xs" tone="soft">{[f.place ?? '', f.matched.length ? `matches: ${f.matched.join(', ')}` : '', `first seen ${new Date(`${f.firstSeen}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`].filter(Boolean).join(' · ')}</T>
        {state !== 'idle' && state !== 'busy' && state !== 'saved' && <Warn>{state}</Warn>}
      </View>
      <Row gap={6} style={styles.nowrap}>
        {f.url !== '' && <Outside href={f.url}>Open</Outside>}
        {state === 'saved' ? <Pill icon="check">{isLive ? 'In your jobs' : 'Saved (guest)'}</Pill> : <Pill icon="bookmark" onPress={state === 'busy' ? undefined : save}>{state === 'busy' ? 'Saving.' : 'Save'}</Pill>}
      </Row>
    </View>
  );
}

export default function Dream() {
  const more = useMore();
  const { data, setData, loading, error, reload } = useLoad(() => more.watches());
  const [form, setForm] = useState<Draft | null>(null);
  const [checking, setChecking] = useState<string | null>(null);
  const [said, setSaid] = useState<Record<string, { ok: boolean; text: string; fresh: string[] }>>({});
  const [all, setAll] = useState<Record<string, boolean>>({});
  const watches = data?.watches ?? [];
  const left = data?.checksLeft ?? 0;
  const put = (w: Watch, isNew?: boolean, checksLeft = left) => setData({ watches: isNew ? [w, ...watches] : watches.map((x) => (x.id === w.id ? w : x)), checksLeft });

  const save = async (f: Draft) => {
    try {
      const one = await more.saveWatch({ id: f.id, company: f.company.trim(), titles: listOf(f.titles).slice(0, 10), keywords: listOf(f.keywords).slice(0, 20), url: f.url.trim() });
      put(one, !f.id);
      track('watch_saved', { is_new: !f.id, with_link: !!one.url });
      setForm(null);
      return null;
    } catch (e) { return lineOf(e); }
  };
  const remove = async (id: string) => {
    try { await more.removeWatch(id); setData({ watches: watches.filter((w) => w.id !== id), checksLeft: left }); track('watch_removed'); return null; }
    catch (e) { return lineOf(e); }
  };
  const check = async (w: Watch) => {
    setChecking(w.id);
    try {
      const out = await more.checkWatch(w.id);
      put(out.watch, false, Math.max(0, left - 1));
      setSaid((s) => ({ ...s, [w.id]: { ok: out.result === 'ok', text: out.message, fresh: out.fresh.map((x) => x.title) } }));
      track('watch_checked', { result: out.result, matches: out.matches, fresh: out.fresh.length });
    } catch (e) {
      setSaid((s) => ({ ...s, [w.id]: { ok: false, text: lineOf(e), fresh: [] } }));
      track('watch_checked', { result: 'failed', matches: 0, fresh: 0 });
    }
    setChecking(null);
  };
  const today = new Date().toISOString().slice(0, 10);
  const matches = watches.reduce((n, w) => n + w.findings.filter((x) => x.match).length, 0);

  return (
    <Screen title="Dream roles" lede="The companies you want to work at, and the titles you want there. Give us the careers page and we list the openings that match."
      action={<Button icon="plus" onPress={() => setForm(blank)}>Add a dream role</Button>}>
      {loading && !data ? <Notice loading>Loading your dream roles.</Notice> : error && !data ? <Notice error={error} onRetry={reload} /> : (
        <Split
          side={<>
            <Card>
              <Label>Right now</Label>
              <Row style={styles.between}><T size="sm">Dream roles</T><T size="sm" bold>{watches.length}</T></Row>
              <Row style={styles.between}><T size="sm">Openings that match</T><T size="sm" bold>{matches}</T></Row>
              <Row style={styles.between}><T size="sm">Checks left today</T><T size="sm" bold>{left}</T></Row>
            </Card>
            <Card>
              <Label>How a check works</Label>
              <Row gap={Spacing.two} style={styles.step}><Icon name="download" size={14} tone="soft" /><T size="sm" tone="soft" style={styles.flex}>We read the careers page once, when you press Check now. Nothing runs in the background yet.</T></Row>
              <Row gap={Spacing.two} style={styles.step}><Icon name="list" size={14} tone="soft" /><T size="sm" tone="soft" style={styles.flex}>Job titles and their links come from the page, or from the open list of the hiring system behind it. No other link is followed.</T></Row>
              <Row gap={Spacing.two} style={styles.step}><Icon name="target" size={14} tone="soft" /><T size="sm" tone="soft" style={styles.flex}>The number beside an opening is how much of a title you want is in its title, out of 100, plus 10 for each of your words. 50 and above is a match.</T></Row>
              <Row gap={Spacing.two} style={styles.step}><Icon name="alert-circle" size={14} tone="soft" /><T size="sm" tone="soft" style={styles.flex}>Some companies keep their list where only a browser can read it. Then we say so.</T></Row>
            </Card>
          </>}>
          {form && <WatchForm key={form.id ?? 'new'} start={form} onSave={save} onCancel={() => setForm(null)} />}
          {watches.length === 0 && !form && <Notice icon="star" title="No dream roles yet." action={<Button icon="plus" onPress={() => setForm(blank)}>Add a dream role</Button>}>Name a company you would love to join and the title you want there. Add its careers page and we look for that title.</Notice>}
          {watches.map((w) => {
            const fresh = said[w.id]?.fresh ?? [];
            const hits = w.findings.filter((x) => x.match);
            const rest = w.findings.filter((x) => !x.match);
            return (
              <Card key={w.id}>
                <Row style={styles.between}>
                  <View style={styles.flex}>
                    <T size="lg" bold>{w.company}</T>
                    <T size="xs" tone="soft">{w.lastChecked ? `Checked ${ago(w.lastChecked)}` : w.url ? 'Not checked yet' : 'No careers page yet'}{w.findings.length ? ` · ${hits.length} of ${w.findings.length} openings match` : ''}</T>
                  </View>
                  <Button icon="refresh-cw" onPress={() => check(w)} disabled={!w.url || checking !== null || left <= 0} label={`Check ${w.company} now`}>{checking === w.id ? 'Reading the page.' : 'Check now'}</Button>
                </Row>
                <Row>
                  {w.titles.map((t) => <Pill key={t} icon="briefcase">{t}</Pill>)}
                  {w.keywords.map((k) => <Pill key={k} icon="hash">{k}</Pill>)}
                  {w.titles.length === 0 && w.keywords.length === 0 && <T size="xs" tone="soft">No titles yet, so every opening counts as a match.</T>}
                </Row>
                {w.url !== '' ? <Row><Outside href={w.url}>Their careers page</Outside></Row> : <T size="xs" tone="soft">Add the careers page link to check for openings.</T>}
                {left <= 0 && w.url !== '' && <T size="xs" tone="soft">That is today&apos;s checks used. Check again tomorrow.</T>}
                {said[w.id] && (said[w.id].ok ? <Done>{said[w.id].text}</Done> : <Warn>{said[w.id].text}</Warn>)}
                {hits.length > 0 && <View>{hits.map((x) => <Opening key={x.title + x.url} f={x} company={w.company} fresh={fresh.includes(x.title) || x.firstSeen === today} />)}</View>}
                {w.lastResult === 'ok' && hits.length === 0 && w.findings.length > 0 && <T size="sm" tone="soft">None of the {w.findings.length} openings on the page match your titles yet.</T>}
                {rest.length > 0 && (all[w.id]
                  ? <View>{rest.map((x) => <Opening key={x.title + x.url} f={x} company={w.company} fresh={false} />)}</View>
                  : <Row><Pill icon="chevron-down" onPress={() => setAll({ ...all, [w.id]: true })}>{rest.length} other {rest.length === 1 ? 'opening' : 'openings'} on the page</Pill></Row>)}
                <Row gap={Spacing.two}><Button quiet icon="edit-2" onPress={() => setForm({ id: w.id, company: w.company, titles: w.titles.join(', '), keywords: w.keywords.join(', '), url: w.url })}>Edit</Button><RemoveAsk what={w.company} note="What it found goes with it." onRemove={() => remove(w.id)} /></Row>
              </Card>
            );
          })}
        </Split>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 1 },
  shrink: { flexShrink: 1 },
  nowrap: { flexWrap: 'nowrap' },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  step: { alignItems: 'flex-start', flexWrap: 'nowrap' },
  opening: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two + 2, borderTopWidth: 1, paddingVertical: Spacing.two + 2 },
  score: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
