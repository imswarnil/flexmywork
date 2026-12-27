// What the posting asks for, against what the person can show. Nothing here is said about the company that they did not write.
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { Button, Card, Label, Outside, Progress, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Prepare } from '@/data/more';
import { useTheme } from '@/hooks/use-theme';

import { Note, type SaveNote } from './note';

export function Role({ prep: p, url, onSave, onQuestion, onText }: { prep: Prepare; url: string; onSave: SaveNote; onQuestion: (id: string) => void; onText: () => void }) {
  const theme = useTheme(), shown = p.themes.length - p.gaps.length;
  return (
    <Card>
      <Row style={styles.between}><Label>What they ask for</Label>{url !== '' && <Outside href={url}>Read the posting</Outside>}</Row>
      {p.themes.length === 0 ? (
        <Row style={styles.between}><T tone="soft" style={styles.flex}>We have no posting for this job. Paste its text, and it is set against your log here.</T><Button quiet icon="clipboard" onPress={onText}>Add the posting</Button></Row>
      ) : <>
        <T size="sm" tone="soft">Your log shows {shown} of {p.themes.length}.</T>
        <Progress value={shown / p.themes.length} />
        <View style={styles.list}>
          {p.themes.map((t) => {
            const gap = p.gaps.includes(t.id);
            return (
              <View key={t.id} style={styles.line}>
                <Icon name={gap ? 'circle' : 'check-circle'} size={16} color={gap ? theme.faint : theme.okText} style={styles.icon} />
                <T size="sm" style={styles.flex}>{t.title}</T>
                {gap ? <T size="sm" bold style={{ color: theme.accent }} accessibilityRole="link" onPress={() => onQuestion(t.id)}>Decide</T> : <T size="sm" tone="soft">{t.evidence.length} {t.evidence.length === 1 ? 'entry' : 'entries'}</T>}
              </View>
            );
          })}
        </View>
      </>}
      {/* one line here is kept for the link to /pay */}
      <Note label={p.job.company ? `What you know about ${p.job.company}` : 'What you know about them'} start={p.note} placeholder="What they make, who uses it, who you are meeting" onSave={(text) => onSave('general', text)} />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between' },
  list: { gap: 2 },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two + 2, paddingVertical: 5 },
  icon: { marginTop: 3 },
});
