// Entries that stand under no project, and a company with no project at all. It says so, offers to put the entries together
// (services/app/src/writer-tasks.mjs, `group`), and moves only the ones the person leaves ticked.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { dateLabel } from '@/components/date-field';
import { Sheet } from '@/components/popover';
import { Button, Card, Done, Field, Notice, Row, T, Tick, Warn } from '@/components/ui';
import { FirstTime, Spent, useWriting } from '@/components/writer/improve';
import { Radius, Spacing } from '@/constants/theme';
import { useWorkData } from '@/data/next';
import { useStore } from '@/data/store';
import { saidYes, useWriter, type Group } from '@/data/writer';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

type Pick = Group & { on: boolean; left: string[] };
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Window({ companyId, onClose }: { companyId: string; onClose: () => void }) {
  const theme = useTheme(), work = useWorkData(), { change } = useStore(), { costs } = useWriter(), { out, busy, problem, run } = useWriting('group');
  const [ok, setOk] = useState(saidYes), [list, setList] = useState<Pick[] | null>(null), [saving, setSaving] = useState(false), [failed, setFailed] = useState<string | null>(null), [done, setDone] = useState('');
  const ask = async () => { const got = await run({ companyId }); if (got) setList(got.projects.map((p) => ({ ...p, on: true, left: [] }))); };
  const set = (i: number, patch: Partial<Pick>) => setList((all) => all && all.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const wanted = (list ?? []).filter((p) => p.on && p.name.trim() && p.entries.some((e) => !p.left.includes(e.id)));
  const save = async () => {
    setSaving(true); setFailed(null);
    let moved = 0, made = 0;
    // one after the other: what is done stays done when something in the middle does not work
    for (const p of wanted) {
      let id = p.projectId;
      if (!id) {
        const one = await work.saveProject({ name: p.name.trim(), about: p.about || undefined, companyId: p.companyId || undefined });
        if (typeof one === 'string') { setFailed(one); setSaving(false); return; }
        id = one.id; made += 1;
      }
      for (const e of p.entries.filter((x) => !p.left.includes(x.id))) { const why = await change(e.id, { projectId: id }); if (why) { setFailed(why); setSaving(false); return; } moved += 1; }
    }
    track('writing_taken', { task: 'group' });
    setDone(`${count(moved, 'entry', 'entries')} moved${made ? `, ${count(made, 'new project')}` : ''}.`); setSaving(false);
  };
  return (
    <Sheet open onClose={onClose} title="Put entries into projects" icon="layers" width={680} foot={!ok ? undefined : done ? <Row><Button onPress={onClose}>Close</Button></Row> : (
      <View style={styles.foot}>
        <Row>{list ? <Button icon="check" disabled={saving || !wanted.length} onPress={save}>{saving ? 'Moving them.' : 'Do this'}</Button> : <Button icon="feather" disabled={busy} onPress={ask}>{busy ? 'One moment' : 'Suggest projects'}</Button>}<Button quiet disabled={saving} onPress={onClose}>Cancel</Button></Row>
        {out ? <Spent used={out.credits} /> : <T size="xs" tone="soft">Uses up to {costs.group ?? 14} credits.</T>}
      </View>
    )}>
      <View style={styles.pad} accessibilityLiveRegion="polite">
        {!ok ? <FirstTime onYes={() => { setOk(true); ask(); }}><Button quiet onPress={onClose}>Not now</Button></FirstTime>
          : done ? <Done>{done}</Done>
            : busy ? <Notice loading shape="rows">Reading the entries. This takes about fifteen seconds.</Notice>
              : !list ? <T>We read the entries that have no project and suggest which belong together. You see it first and untick what is wrong.</T>
                : list.map((p, i) => (
                  <View key={i} style={[styles.group, { borderColor: theme.line, backgroundColor: theme.raised }, !p.on && styles.off]}>
                    <Tick on={p.on} onChange={(on) => set(i, { on })} label={p.projectId ? `Add to ${p.name}` : `New project: ${p.name}`}><T size="sm" tone="soft">{p.projectId ? 'Add to a project you have' : 'New project'}</T></Tick>
                    {p.projectId ? <T bold>{p.name}</T> : <Field accessibilityLabel="Name of the project" value={p.name} onChangeText={(name) => set(i, { name })} maxLength={100} />}
                    {p.about !== '' && <T size="sm" tone="soft">{p.about}</T>}
                    {p.on && p.entries.map((e) => <Tick key={e.id} on={!p.left.includes(e.id)} onChange={(on) => set(i, { left: on ? p.left.filter((x) => x !== e.id) : [...p.left, e.id] })} label={e.text}><T size="sm" numberOfLines={2}>{e.text}</T><T size="xs" tone="soft">{dateLabel(e.date)}</T></Tick>)}
                  </View>
                ))}
        {(problem || failed) && <Warn>{problem ?? failed}</Warn>}
        <SeePro when={problem} />
      </View>
    </Sheet>
  );
}

/** Shown only when there is something to say. Without `companyId` it is about the whole log. */
export function IntoProjects({ companyId = '' }: { companyId?: string }) {
  const { on } = useWriter(), work = useWorkData(), { entries } = useStore(), router = useRouter(), [open, setOpen] = useState(false);
  const company = work.companies.find((c) => c.id === companyId), has = work.projects.some((p) => p.companyId === companyId);
  const loose = entries.filter((e) => !e.projectId && !e.project && !e.sensitive && (companyId ? e.companyId === companyId : !work.companies.find((c) => c.id === e.companyId)?.confidential));
  if (work.loading || work.failed) return null;
  const help = on && loose.length >= 2 && !company?.confidential;
  if (!help && (!company || has)) return null;
  return (
    <Card>
      <T bold>{company && !has ? `${company.name} has no project yet.` : `${count(loose.length, 'entry stands', 'entries stand')} under no project.`}</T>
      <T size="sm" tone="soft">A resume and your website show work by project. {help ? 'We can suggest which entries belong together.' : 'Name one thing you built, changed or ran there.'}</T>
      <Row>{help && <Button icon="feather" onPress={() => setOpen(true)}>Suggest projects</Button>}{company && <Button quiet icon="plus" onPress={() => router.navigate({ pathname: '/projects', params: { add: '1', company: company.id } })}>Add one myself</Button>}</Row>
      {open && <Window companyId={companyId} onClose={() => setOpen(false)} />}
    </Card>
  );
}

const styles = StyleSheet.create({
  pad: { gap: Spacing.three, padding: Spacing.three + 4 },
  foot: { gap: Spacing.two },
  group: { gap: Spacing.two, borderWidth: 1, borderRadius: Radius.control, padding: Spacing.three },
  off: { opacity: 0.55 },
});
