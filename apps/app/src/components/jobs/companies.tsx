// The companies you follow: what we look for at each, when its list was last read, and what fits.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { RemoveAsk } from '@/components/forms';
import { CompanyMark } from '@/components/marks';
import { ago } from '@/components/shell';
import { Button, Card, Done, Notice, Outside, Pill, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMore, type Watch } from '@/data/more';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

import { CompanyForm } from './add';

type Props = { watches: Watch[]; checksLeft: number; role: string; onChange: (w: Watch) => void; onRemoved: (id: string) => void; onFollow: () => void; onOpenings: () => void };
export function Companies({ watches, checksLeft, role, onChange, onRemoved, onFollow, onOpenings }: Props) {
  const more = useMore();
  const [edit, setEdit] = useState('');
  const [busy, setBusy] = useState('');
  const [said, setSaid] = useState<Record<string, { ok: boolean; text: string }>>({});
  const say = (id: string, ok: boolean, text: string) => setSaid((s) => ({ ...s, [id]: { ok, text } }));
  const check = async (w: Watch) => {
    setBusy(w.id);
    try { const out = await more.checkWatch(w.id); onChange(out.watch); say(w.id, out.result === 'ok', out.message); track('watch_checked', { result: out.result, matches: out.matches, fresh: out.fresh.length }); }
    catch (e) { say(w.id, false, lineOf(e)); }
    setBusy('');
  };
  if (!watches.length) return <Notice icon="briefcase" title="No companies yet." action={<Button icon="plus" onPress={onFollow}>Follow a company</Button>}>Start with one you would love to work at.</Notice>;
  return (
    <>
      <T size="sm" tone="soft">We read each list again every few days, when you open the app. You can also look now, {checksLeft} more {checksLeft === 1 ? 'time' : 'times'} today.</T>
      {watches.map((w) => {
        const hits = w.findings.filter((f) => f.match).length;
        return (
          <Card key={w.id}>
            <View style={styles.row}>
              <CompanyMark name={w.company} icon={w.icon} size={42} />
              <View style={styles.words}>
                <T size="lg" bold>{w.company}</T>
                <T size="sm" tone="soft">{!w.url ? 'No website yet, so we cannot read its openings.' : !w.lastChecked ? 'Not read yet.' : `${hits} of ${w.listed ?? w.findings.length} openings fit you. Read ${ago(w.lastChecked)}.`}</T>
              </View>
              <Row style={styles.end}>
                {hits > 0 && <Button quiet onPress={onOpenings}>See them</Button>}
                <Button quiet icon="refresh-cw" label={`Look at ${w.company} now`} onPress={() => check(w)} disabled={!w.url || !!busy || checksLeft <= 0}>{busy === w.id ? 'Reading.' : 'Look now'}</Button>
              </Row>
            </View>
            {edit === w.id ? <CompanyForm start={w} role={role} onCancel={() => setEdit('')} onSaved={(next, line) => { onChange(next); setEdit(''); say(w.id, true, line); }} /> : <>
              <Row gap={6}>
                {(w.titles.length ? w.titles : role ? [`${role} (from your profile)`] : []).map((t) => <Pill key={t} icon="briefcase">{t}</Pill>)}
                {w.keywords.map((k) => <Pill key={k} icon="hash">{k}</Pill>)}
                {!!w.place && <Pill icon="map-pin">{w.place}</Pill>}
                {(w.exclude ?? []).map((k) => <Pill key={k} icon="slash">not {k}</Pill>)}
              </Row>
              {said[w.id] && (said[w.id].ok ? <Done>{said[w.id].text}</Done> : <Warn>{said[w.id].text}</Warn>)}
              <Row>{w.url !== '' && <Outside href={w.url}>Its page</Outside>}<Button quiet icon="edit-2" label={`Change what we look for at ${w.company}`} onPress={() => setEdit(w.id)}>Change</Button><RemoveAsk what={w.company} note="Jobs you saved from it stay." onRemove={async () => { try { await more.removeWatch(w.id); track('watch_removed'); onRemoved(w.id); return null; } catch (e) { return lineOf(e); } }} /></Row>
            </>}
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: 2 },
  end: { marginLeft: 'auto' },
});
