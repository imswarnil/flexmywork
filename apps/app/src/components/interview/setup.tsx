// Before a practice interview: which job, which resume, how long, what about, and whether the questions are read aloud.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Select } from '@/components/picker';
import { Button, Card, Label, Row, Segmented, Split, T, Toggle, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Interview, InterviewKind, InterviewMeta } from '@/data/interview';
import type { PrepJob } from '@/data/more';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';
import { useDictation } from '@/lib/speech';

import { Face } from './face';
import { Past } from './past';
import { useInterviews } from './use-interviews';

const KINDS = ['Mixed', 'Technical', 'About you'] as const, LENGTHS = ['5', '8', '12'] as const;
const KIND: Record<(typeof KINDS)[number], InterviewKind> = { Mixed: 'mixed', Technical: 'technical', 'About you': 'about' };
const ABOUT: Record<(typeof KINDS)[number], string> = {
  Mixed: 'Some of each: the posting, your resume, and what most interviews ask.',
  Technical: 'The skills and duties in the posting, and the lines of your resume.',
  'About you': 'Who you are, why this job, and how you work with people.',
};
const none = () => {};

export function Setup({ jobs, job, resumes, past, voice, onVoice, onJob, onStart, onOpen, onRemoved }: {
  jobs: PrepJob[]; job: PrepJob; resumes: { id: string; name: string }[]; past: InterviewMeta[]; voice: { supported: boolean; on: boolean }; onVoice: (on: boolean) => void;
  onJob: (id: string) => void; onStart: (one: Interview) => void; onOpen: (id: string) => void; onRemoved: () => void;
}) {
  const interviews = useInterviews(), mic = useDictation(none);
  const [resume, setResume] = useState<string | null>(null);   // null: nothing picked here, so the one sent with the job
  const [kind, setKind] = useState<(typeof KINDS)[number]>('Mixed');
  const [length, setLength] = useState<(typeof LENGTHS)[number]>('5');
  const [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const sent = resumes.find((r) => r.id === job.resumeId), using = resume ?? sent?.id ?? resumes[0]?.id ?? '';
  const start = async () => {
    setBusy(true); setProblem(null);
    try {
      const one = await interviews.start({ jobId: job.id, resumeId: using, kind: KIND[kind], count: Number(length) });
      track('practice_started', { kind: KIND[kind], count: one.count, voice: voice.supported && voice.on });
      onStart(one);
    } catch (e) { setProblem(lineOf(e)); setBusy(false); }
  };
  return (
    <Split side={<Past list={past} onOpen={onOpen} onRemoved={onRemoved} />}>
      <Card>
        <View style={styles.hello}>
          <Face mood="happy" size={92} />
          <View style={styles.flex}>
            <T size="lg" bold>Flexa asks, you answer.</T>
            <T tone="soft">The questions come from the posting, the resume you pick, your projects and your log. Afterwards you see what was in each answer and what you left out.</T>
          </View>
        </View>
        <View style={styles.pair}>
          <View style={styles.half}><Select label="The job" icon="briefcase" value={job.id} options={jobs.map((j) => ({ id: j.id, label: j.title, note: j.company }))} onChange={(id) => { setResume(null); onJob(id); }} /></View>
          <View style={styles.half}>
            <Select label={sent ? 'The resume you sent' : 'The resume to ask from'} icon="file-text" value={using} none="No resume" empty="You have no resume here yet." options={resumes.map((r) => ({ id: r.id, label: r.name, note: r.id === sent?.id ? 'Sent with this job' : undefined }))} onChange={setResume} />
          </View>
        </View>
        <View style={styles.part}>
          <T size="sm">What it is about</T>
          <Row><Segmented options={KINDS} value={kind} onChange={setKind} /></Row>
          <T size="sm" tone="soft">{ABOUT[kind]}</T>
        </View>
        <View style={styles.part}>
          <T size="sm">How many questions</T>
          <Row><Segmented options={LENGTHS} value={length} onChange={setLength} /></Row>
        </View>
        {voice.supported && <Toggle icon="volume-2" on={voice.on} onChange={onVoice}>Read the questions aloud, with a voice that is on this device</Toggle>}
        <T size="sm" tone="soft">{mic.supported
          ? 'You can type your answers, or speak them. If you speak, your browser turns the sound into text, and in some browsers that happens on the servers of the company that makes it. We get the words you send and never the sound.'
          : 'You type your answers here. This browser cannot turn speech into text.'}</T>
        {problem && <Warn>{problem}</Warn>}
        <Row><Button icon="play" disabled={busy} onPress={start}>{busy ? 'Getting the questions' : 'Start'}</Button></Row>
      </Card>
      <Card>
        <Label>Good to know</Label>
        <T size="sm" tone="soft">The questions follow fixed rules, and an answer is only counted: its length, whether it says what you did, a result and a number. It gets no grade, because a count cannot tell how good you are.</T>
        <T size="sm" tone="soft">Only you can see this. It is never on your website, in a resume, or open to a connected tool.</T>
      </Card>
    </Split>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 220, gap: 4 },
  hello: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  pair: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  half: { flexGrow: 1, flexBasis: 240, minWidth: 0 },
  part: { gap: Spacing.two },
});
