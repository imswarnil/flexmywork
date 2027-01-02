// What to build next, and for whom: from the person's own work, for a company they want to work at, or for another role. The same aim goes
// to the ideas written from their log and to the ones from our list.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Choice } from '@/components/forms';
import { Select } from '@/components/picker';
import { Button, Card, Field, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useMore } from '@/data/more';
import type { Aim } from '@/data/project-plan';
import { useStore } from '@/data/store';
import { useLoad } from '@/data/use-load';

import { ProjectIdeas } from './ideas';
import { LogIdeas } from './log-ideas';

const FOR = ['Your work', 'A dream company', 'Another role'] as const;
export function Suggest({ onStarted, onCompany }: { onStarted: (projectId: string) => void; onCompany: () => void }) {
  const more = useMore(), { profile } = useStore(), watches = useLoad(() => more.watches().then((x) => x.watches), 'watches').data ?? [];
  const [by, setBy] = useState<(typeof FOR)[number]>('Your work'), [watch, setWatch] = useState(''), [typed, setTyped] = useState(''), [role, setRole] = useState('');
  const at = watches.find((w) => w.id === watch) ?? watches[0], aim: Aim = by === 'A dream company' ? { watch: at?.id } : by === 'Another role' ? { role } : {};
  const ready = by === 'Your work' || (by === 'A dream company' ? !!at : !!role), key = `${aim.watch ?? ''} ${aim.role ?? ''}`;
  return (
    <>
      <Card>
        <Choice label="What is it for?" options={FOR} value={by} onChange={(v) => setBy(v as typeof by)} />
        {by === 'Your work' && <T size="sm" tone="soft">{profile.targetRole ? `From your log, your skills and the role you want: ${profile.targetRole}.` : 'From your log and your skills. Set the role you want on your profile, and ideas lean towards it.'}</T>}
        {by === 'A dream company' && (at ? <View style={styles.pick}><Select label="Company" value={at.id} onChange={setWatch} options={watches.map((w) => ({ id: w.id, label: w.company, note: w.titles.join(', ') }))} /></View>
          : <View style={styles.row}><T size="sm" tone="soft" style={styles.grow}>You have no dream company yet. Add one, and its openings say what to build.</T><Button quiet icon="star" onPress={onCompany}>Add a dream company</Button></View>)}
        {by === 'Another role' && <View style={styles.row}><Field label="Role" value={typed} onChangeText={setTyped} onSubmitEditing={() => setRole(typed.trim())} placeholder="Product Designer" maxLength={80} box={styles.grow} /><Button quiet icon="search" disabled={!typed.trim() || typed.trim() === role} onPress={() => setRole(typed.trim())}>Show ideas</Button></View>}
      </Card>
      {ready && <><LogIdeas key={`log ${key}`} aim={aim} onStarted={onStarted} /><ProjectIdeas key={key} aim={aim} onStarted={onStarted} /></>}
    </>
  );
}
const styles = StyleSheet.create({
  pick: { maxWidth: 360 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: Spacing.two + 2 },
  grow: { flexGrow: 1, flexShrink: 1, flexBasis: 240, maxWidth: 420 },
});
