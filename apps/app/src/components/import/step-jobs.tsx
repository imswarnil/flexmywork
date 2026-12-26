// Step 2: the companies and the jobs in them. Roles at one company stand together. A company already
// saved is found by its name; the person says whether it is the same one.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { Pill, Row, T, Tick } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { JobRead, Proposal, Saved } from '@/data/import-api';
import { years } from '@/data/live';
import { useTheme } from '@/hooks/use-theme';

import { looksRight, sendTo, setCurrent, setJob, swap, takeJob } from './model';
import { Act, Certainty, Group, ReadField, ReadMonth, count } from './parts';
import { between } from './step-points';

type Props = { p: Proposal; change: (p: Proposal) => void; saved: Saved };

export function StepJobs({ p, change, saved }: Props) {
  const groups: JobRead[][] = [];
  for (const j of p.jobs) {
    const key = j.company.value.trim().toLowerCase(), last = groups.find((g) => key && g[0].company.value.trim().toLowerCase() === key);
    if (last) last.push(j); else groups.push([j]);
  }
  if (!p.jobs.length) return <Group title="No jobs found" note="We saw no job with a company and dates. You can still bring in the rest, or go back and paste the text of the resume." >{null}</Group>;
  return <>{groups.map((g) => <Company key={g[0].id} roles={g} p={p} change={change} saved={saved} />)}</>;
}

function Company({ roles, p, change, saved }: Props & { roles: JobRead[] }) {
  const theme = useTheme();
  const first = roles[0];
  // A role we are sure of is one quiet line until it is opened; one that needs a look is open.
  const [open, setOpen] = useState<string[]>(() => roles.filter((j) => [j.title, j.company, j.start].some((f) => f.sure !== 'sure') || [j.place, j.end].some((f) => f.sure === 'check') || (!j.current && !j.end.value)).map((j) => j.id));
  return (
    <Group title={first.company.value || 'A job without a company'} note={roles.length > 1 ? count(roles.length, 'role') : undefined}>
      {roles.map((j, i) => {
        const guess = [j.title, j.company, j.place, j.start, j.end].some((f) => f.sure === 'check');
        const at = saved.companies.find((c) => c.id === j.savedId), near = saved.companies.filter((c) => j.near.includes(c.id));
        return (
          <View key={j.id} style={[styles.role, i > 0 && { borderTopWidth: 1, borderColor: theme.line, paddingTop: Spacing.three }]}>
            <Row style={styles.between}>
              <View style={styles.flex}><Tick on={j.on} onChange={(on) => change(takeJob(p, j.id, on))} label={`Bring in ${j.title.value || 'this job'}`}><T bold>{j.title.value || 'Job without a title'}</T><T size="xs" tone="soft">{count(j.points.length, 'point')}</T></Tick></View>
              {j.on && <Drop label={at ? 'Adds to a saved one' : 'New company'} icon={at ? 'git-merge' : 'plus'} hint={`Where ${j.company.value} goes`} width={300} menu={(close) => (
                <>
                  <MenuItem icon="plus" selected={!at} onPress={() => { change(sendTo(p, [j.id], '')); close(); }} note="A new company is made with this role">New company</MenuItem>
                  {saved.companies.length > 0 && <MenuLabel>{near.length ? 'Looks like' : 'Saved companies'}</MenuLabel>}
                  {(near.length ? [...near, ...saved.companies.filter((c) => !near.includes(c))] : saved.companies).map((c) => <MenuItem key={c.id} icon="briefcase" selected={c.id === j.savedId} onPress={() => { change(sendTo(p, [j.id], c.id)); close(); }} note={[c.role, years(c)].filter(Boolean).join(', ')}>{c.name}</MenuItem>)}
                </>
              )} />}
            </Row>
            {j.on && !open.includes(j.id) && <Row style={styles.gap}><T size="sm">{[j.place.value, between(j)].filter(Boolean).join(' · ')}</T><Certainty sure="sure" /><Act icon="edit-2" onPress={() => setOpen([...open, j.id])} label={`Change ${j.title.value} at ${j.company.value}`}>Change</Act></Row>}
            {j.on && at && <T size="sm" tone="soft">Points go to {at.name}{at.role ? `, ${at.role}` : ''}, which you already have. Nothing on it changes.</T>}
            {j.on && open.includes(j.id) && (
              <>
                <View style={styles.fields}>
                  <ReadField label="Title" read={j.title} onChange={(v) => change(setJob(p, j.id, 'title', v))} />
                  <ReadField label="Company" read={j.company} onChange={(v) => change(setJob(p, j.id, 'company', v))} />
                  <ReadField label="Place" read={j.place} onChange={(v) => change(setJob(p, j.id, 'place', v))} quietNone />
                </View>
                <View style={styles.fields}>
                  <ReadMonth label="From" read={j.start} onChange={(v) => change(setJob(p, j.id, 'start', v))} />
                  {!j.current && <ReadMonth label="To" read={j.end} onChange={(v) => change(setJob(p, j.id, 'end', v))} />}
                  <View style={styles.now}><Tick on={j.current} onChange={(on) => change(setCurrent(p, j.id, on))} label="I still work here"><T size="sm">I still work here</T></Tick></View>
                </View>
                <Row gap={Spacing.three}>
                  <Act icon="repeat" onPress={() => change(swap(p, j.id))}>Swap title and company</Act>
                  {guess && <Act icon="check" onPress={() => change(looksRight(p, j.id))}>All of this is right</Act>}
                </Row>
              </>
            )}
          </View>
        );
      })}
      {roles.length > 1 && <Pill icon="info">Each role is kept as its own entry under this company</Pill>}
    </Group>
  );
}

const styles = StyleSheet.create({
  role: { gap: Spacing.three },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  flex: { flex: 1, minWidth: 180 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  gap: { gap: Spacing.three },
  now: { justifyContent: 'flex-end', paddingBottom: 6, minWidth: 160 },
});
