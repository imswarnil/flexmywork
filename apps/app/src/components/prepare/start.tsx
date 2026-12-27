// Prepare with no job saved: say the role you are going for and start with that.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Face } from '@/components/interview/face';
import { Button, Card, Field, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useJobs } from '@/data/jobs';
import { lineOf } from '@/data/use-load';

export function Start({ role, onJob, onPosting }: { role: string; onJob: (id: string) => void; onPosting: () => void }) {
  const jobs = useJobs();
  const [text, setText] = useState(role), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const go = async () => { if (!text.trim() || busy) return; setBusy(true); setProblem(null); try { onJob((await jobs.save({ title: text.trim(), status: 'saved' })).id); } catch (e) { setProblem(lineOf(e)); setBusy(false); } };
  return (
    <Card style={styles.card}>
      <Face mood="happy" size={110} />
      <View style={styles.words}>
        <T size="xl" bold>What role are you preparing for?</T>
        <T tone="soft">You get the questions nearly every interview has, your own projects as stories, and a practice interview. Add a posting later and its questions join them.</T>
        <Field label="The role" value={text} onChangeText={setText} maxLength={100} onSubmitEditing={go} placeholder="For example, Backend engineer" hint="It is saved among your jobs." />
        {problem && <Warn>{problem}</Warn>}
        <Row><Button icon="arrow-right" disabled={busy || !text.trim()} onPress={go}>{busy ? 'Starting' : 'Start preparing'}</Button><Button quiet icon="link" onPress={onPosting}>I have a posting</Button></Row>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({ card: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.four }, words: { flex: 1, minWidth: 260, gap: Spacing.three } });
