// Where an import begins: drop a file, pick one, or paste the text. And the imports made before, each
// of which can still be taken back whole.
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { SeePro } from '@/components/billing/see-pro';
import { Button, Card, Field, Row, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import type { Import } from '@/data/import-api';
import { useTheme } from '@/hooks/use-theme';
import { ReadError, canReadFiles, pickFile, readFile } from '@/lib/read-file';
import { track } from '@/lib/analytics';

import { Act, Group, count } from './parts';

export const MAX_TEXT = 60000;

export function Start({ busy, failed, guest, read, sample, past, undo }: { busy: string | null; failed: string | null; guest: boolean; read: (name: string, text: string) => void; sample?: () => void; past: Import[]; undo: (i: Import) => void }) {
  const theme = useTheme(), box = useRef<ComponentRef<typeof View>>(null);
  const [text, setText] = useState(''), [paste, setPaste] = useState(!canReadFiles), [over, setOver] = useState(false), [bad, setBad] = useState<string | null>(null), [opening, setOpening] = useState(false), [ask, setAsk] = useState('');
  const take = async (file: File | null) => {
    if (!file) return;
    setBad(null); setOpening(true);
    try { const out = await readFile(file); track('resume_file_read', { type: out.type, ok: true }); setOpening(false); read(out.name, out.text); }
    catch (e) { setOpening(false); setBad(e instanceof ReadError ? e.message : 'That file could not be read. Paste the text instead.'); setPaste(true); }
  };
  const latest = useRef(take);
  useEffect(() => { latest.current = take; });
  useEffect(() => {
    const el = box.current as unknown as HTMLElement | null;
    if (Platform.OS !== 'web' || !el) return;
    const stop = (e: DragEvent) => { e.preventDefault(); setOver(e.type === 'dragover'); if (e.type === 'drop') latest.current(e.dataTransfer?.files[0] ?? null); };
    const kinds = ['dragover', 'dragleave', 'drop'] as const;
    kinds.forEach((k) => el.addEventListener(k, stop));
    return () => kinds.forEach((k) => el.removeEventListener(k, stop));
  }, []);
  const working = opening || !!busy, shown = past.filter((i) => i.status !== 'undone');
  return (
    <>
      <Card style={styles.card}>
        <View ref={box} style={[styles.drop, { borderColor: over ? Brand.orange : theme.line, backgroundColor: over ? theme.accentBg : theme.background }]}>
          <View style={[styles.round, { backgroundColor: theme.accentBg }]}><Icon name={working ? 'loader' : 'file-text'} size={24} color={theme.accentText} /></View>
          <T size="lg" bold style={styles.center}>{opening ? 'Opening your file' : busy ?? 'Drop your resume here'}</T>
          <T size="sm" tone="soft" style={styles.center}>PDF, Word or plain text. The file is opened on your device{guest ? ' and nothing is sent.' : '; only its text is read by us, and it is not kept.'}</T>
          {!working && <Row style={styles.middle}>
            {canReadFiles && <Button icon="upload" onPress={async () => take(await pickFile())}>Choose a file</Button>}
            <Button quiet icon="clipboard" onPress={() => setPaste(!paste)}>Paste the text</Button>
          </Row>}
          {sample && !working && <Act onPress={sample}>Try it with a made-up resume</Act>}
        </View>
        {(bad || failed) && <Warn>{bad ?? failed}</Warn>}
        <SeePro when={failed} />
        {paste && !working && (
          <>
            <Field label="The text of your resume" tall style={styles.text} value={text} onChangeText={(v) => setText(v.slice(0, MAX_TEXT))} placeholder="Open your resume, select everything, copy, and paste it here." />
            <Row><Button icon="arrow-right" disabled={text.trim().length < 40} onPress={() => read('Pasted text', text)}>Read it</Button></Row>
          </>
        )}
      </Card>
      <View style={styles.three}>
        {([['search', 'We read it', 'Your jobs, points, projects, skills and education. First by plain rules, then more closely if you allow it.'], ['check-square', 'You check it', 'Step by step, with the resume beside it. Nothing is saved before you say so.'], ['rotate-ccw', 'You can undo it', 'One press takes back everything that one import made.']] as const).map(([icon, title, words]) => (
          <Card key={title} style={styles.how}><Icon name={icon} size={18} color={Brand.teal} /><T bold>{title}</T><T size="sm" tone="soft">{words}</T></Card>
        ))}
      </View>
      {shown.length > 0 && (
        <Group title="Imports before this">
          {shown.map((i) => (
            <Row key={i.id} style={styles.between}>
              <View style={styles.flex}><T bold numberOfLines={1}>{i.name || 'Resume'}</T><T size="xs" tone="soft">{[new Date(i.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }), count(i.counts.entries, 'entry', 'entries'), count(i.counts.companies, 'company', 'companies'), count(i.counts.projects, 'project'), count(i.counts.skills, 'skill')].join(' · ')}</T></View>
              {ask === i.id
                ? <Row><T size="sm">Take back all of it, also what you changed since?</T><Button danger onPress={() => { setAsk(''); undo(i); }}>Undo it</Button><Button quiet onPress={() => setAsk('')}>Keep</Button></Row>
                : <Button quiet icon="rotate-ccw" disabled={working} onPress={() => setAsk(i.id)}>Undo</Button>}
            </Row>
          ))}
        </Group>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.three },
  drop: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 16, alignItems: 'center', paddingVertical: Spacing.five + 8, paddingHorizontal: Spacing.three, gap: Spacing.two + 2 },
  round: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  center: { textAlign: 'center', maxWidth: 460 },
  middle: { justifyContent: 'center' },
  text: { minHeight: 220 },
  three: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  how: { flexGrow: 1, flexBasis: 220 },
  between: { justifyContent: 'space-between' },
  flex: { flexShrink: 1, minWidth: 0 },
});
