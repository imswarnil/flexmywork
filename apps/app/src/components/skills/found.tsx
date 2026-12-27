// Skills the person's own log names that are not in their list yet. Nothing is added until they say so, and
// one they set aside is not shown again.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SkillIcon } from '@/components/skill-icon';
import { Button, More, Panel, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { useTheme } from '@/hooks/use-theme';

import { entriesText, type SkillData } from './model';

const FEW = 3;
export function FoundSkills({ data }: { data: SkillData }) {
  const theme = useTheme(), [all, setAll] = useState(false), [busy, setBusy] = useState(''), [problem, setProblem] = useState<string | null>(null);
  const { found } = data.evidence;
  if (!found.length) return null;
  const run = async (name: string, what: () => Promise<string | null>) => { setBusy(name); setProblem(await what()); setBusy(''); };
  const add = (name: string) => run(name, async () => { const said = await data.save({ name }); if (!said) track('skill_suggestion', { added: true }); return said; });
  return (
    <Panel icon="search" title="We found these in your log" note="They are named in your entries and not in your list. Add the ones that are yours.">
      {(all ? found : found.slice(0, FEW)).map((f) => (
        <View key={f.name} style={[styles.row, { borderColor: theme.line }]}>
          <SkillIcon name={f.name} icon={f.icon} size={32} />
          <View style={styles.words}>
            <T size="sm" bold>{f.name} <T size="xs" tone="soft">{entriesText(f.count)}</T></T>
            {f.lines[0] && <T size="xs" tone="soft" numberOfLines={2}>{f.lines[0].text}</T>}
          </View>
          <View style={styles.answers}>
            <Button quiet icon="plus" label={`Add ${f.name}`} disabled={busy === f.name} onPress={() => add(f.name)}>Add</Button>
            <Button quiet label={`Ignore ${f.name}`} disabled={busy === f.name} onPress={() => run(f.name, () => data.ignore(f.name))}>Ignore</Button>
          </View>
        </View>
      ))}
      {problem && <Warn>{problem}</Warn>}
      {found.length > FEW && <More onPress={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${found.length}`}</More>}
    </Panel>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two + 4, borderTopWidth: 1, paddingTop: Spacing.two + 4 },
  words: { flex: 1, flexBasis: 190, minWidth: 0, gap: 1 },
  answers: { flexDirection: 'row', gap: Spacing.two },
});
