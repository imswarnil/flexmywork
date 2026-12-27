// Skills: what you can do, sorted into groups, with how well in one choice and what your own log shows as
// proof. The second tab is your strengths and what you work on, for you only. Data: `data/skills`.
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { useKept } from '@/components/files/use-kept';
import { AddSkills } from '@/components/skills/add';
import { SkillCloud } from '@/components/skills/cloud';
import { SkillDetail } from '@/components/skills/detail';
import { EvidenceTable } from '@/components/skills/evidence';
import { FoundSkills } from '@/components/skills/found';
import { SkillGroups } from '@/components/skills/groups';
import { byStrength, type SkillData } from '@/components/skills/model';
import { Strengths } from '@/components/skills/strengths';
import { Button, Field, Notice, Row, Screen, Segmented, T, Warn, useView } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useSkillData } from '@/data/skills';

const TABS = ['Skills', 'Strengths'] as const;
const VIEWS = ['Groups', 'Evidence', 'Cloud'] as const;

function List({ data, onAdd }: { data: SkillData; onAdd: () => void }) {
  const [view, setView] = useKept('fmw-skills-view', VIEWS, 'Groups');
  const [q, setQ] = useState(''), [open, setOpen] = useState<string | null>(null);
  if (data.loading) return <Notice loading shape="cards">Loading your skills.</Notice>;
  if (data.failed) return <Notice error={data.failed} onRetry={data.reload} />;
  const words = q.trim().toLowerCase();
  const shown = data.skills.filter((s) => s.name.toLowerCase().includes(words) || (s.note ?? '').toLowerCase().includes(words)).sort(byStrength(data));
  const one = data.skills.find((s) => s.id === open);
  return (
    <>
      <FoundSkills data={data} />
      {data.unread && <Warn>We could not read your log just now, so the counts are missing. {data.unread}</Warn>}
      {data.skills.length === 0
        ? <Notice flexa="idle" title="No skills yet" action={<Button icon="plus" onPress={onAdd}>Add skills</Button>}>Add several at once, or import your resume to fill them in.</Notice>
        : <>
          <Row style={styles.bar}>
            <Segmented options={VIEWS} value={view} onChange={setView} icons={{ Groups: 'grid', Evidence: 'bar-chart-2', Cloud: 'cloud' }} />
            <Field accessibilityLabel="Find a skill" placeholder={`Find in ${data.skills.length}`} value={q} onChangeText={setQ} maxLength={40} box={styles.find} />
          </Row>
          {shown.length === 0 ? <T size="sm" tone="soft">Nothing matches that.</T>
            : view === 'Evidence' ? <EvidenceTable skills={shown} data={data} onOpen={setOpen} />
            : view === 'Cloud' ? <SkillCloud skills={shown} data={data} onOpen={setOpen} />
            : <SkillGroups skills={shown} data={data} onOpen={setOpen} />}
        </>}
      {one && <SkillDetail key={one.id} skill={one} data={data} onClose={() => setOpen(null)} />}
    </>
  );
}

export default function Skills() {
  const [tab, setTab] = useView(TABS), [adding, setAdding] = useState(false);
  const data = useSkillData();
  return (
    <Screen title="Skills" lede={tab === 'Skills' ? 'What you can do, how well, and where your log shows it.' : 'What you are good at and what you work on, ready for an interview.'}
      action={tab === 'Skills' ? <Button icon="plus" onPress={() => setAdding(true)}>Add skills</Button> : undefined}>
      <Segmented options={TABS} value={tab} onChange={setTab} icons={{ Skills: 'award', Strengths: 'zap' }} />
      {tab === 'Skills' ? <List data={data} onAdd={() => setAdding(true)} /> : <Strengths data={data} />}
      {adding && <AddSkills data={data} onClose={() => setAdding(false)} />}
    </Screen>
  );
}

const styles = StyleSheet.create({ bar: { justifyContent: 'space-between', gap: Spacing.two + 2 }, find: { width: 200 } });
