// The person's projects as stories to tell: what was wrong, what they did, what came of it. What is not written says so.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Button, Card, Notice, Pill, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { whole, type Story } from '@/data/prepare-next';
import { useTheme } from '@/hooks/use-theme';

const MOST = 6;

export function Stories({ list }: { list: Story[] }) {
  const theme = useTheme(), router = useRouter();
  const [open, setOpen] = useState(''), [all, setAll] = useState(false);
  if (!list.length) return <Notice icon="book-open" title="No project to tell about yet." action={<Button icon="plus" onPress={() => router.navigate('/projects')}>Open your projects</Button>}>Write one down with its problem and its outcome, and it is a story you can tell here.</Notice>;
  const s = list.find((x) => x.id === open) ?? list[0];
  const part = (label: string, text: string[], missing: string) => (
    <View style={[styles.part, { borderColor: text.length ? theme.edge : theme.line }]}>
      <T size="sm" bold>{label}</T>
      {text.length ? text.map((t, i) => <T key={i}>{t}</T>) : <T tone="soft">{missing}</T>}
    </View>
  );
  return (
    <Card>
      <Row>
        {(all ? list : list.slice(0, MOST)).map((x) => <Pill key={x.id} selected={x.id === s.id} icon={whole(x) ? 'check' : undefined} onPress={() => setOpen(x.id)}>{x.name}</Pill>)}
        {!all && list.length > MOST && <Pill icon="more-horizontal" onPress={() => setAll(true)}>{`${list.length - MOST} more`}</Pill>}
      </Row>
      <T size="lg" bold>{s.name}</T>
      {s.fits > 0 && <T size="sm" tone="soft">It answers {s.fits} {s.fits === 1 ? 'thing' : 'things'} in the posting.</T>}
      {part('The problem', s.problem ? [s.problem] : [], 'Not written yet. What was wrong before you started?')}
      {part('What you did', s.did, 'Not written yet. What was your own part?')}
      {part('What came of it', [...(s.outcome ? [s.outcome] : []), ...s.results], 'Not written yet. What changed, and by how much?')}
      <Row><Button quiet icon="edit-3" onPress={() => router.navigate({ pathname: '/projects', params: { project: s.id, edit: s.problem && s.did.length ? 'result' : s.problem ? 'story' : 'result' } })}>{whole(s) ? 'Change it' : 'Write what is missing'}</Button></Row>
    </Card>
  );
}

const styles = StyleSheet.create({ part: { borderLeftWidth: 3, paddingLeft: Spacing.two + 4, gap: 4 } });
