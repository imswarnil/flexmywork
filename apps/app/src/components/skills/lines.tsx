// Lines of the person's own words that name a skill, word for word, each with what can be done with it.
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { dateLabel } from '@/components/date-field';
import { T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Line } from '@/data/skills';
import { useTheme } from '@/hooks/use-theme';

export const whereOf = (l: { from?: Line['from']; date: string; project?: string }) => [l.from === 'project' ? 'From a project' : l.date ? dateLabel(l.date) : l.from === 'entry' ? 'From your resume' : '', l.project].filter(Boolean).join(' · ');

export function QuoteLine({ line, children }: { line: { from?: Line['from']; date: string; project?: string; text: string }; children?: ReactNode }) {
  const theme = useTheme(), where = whereOf(line);
  return (
    <View style={[styles.line, { borderColor: theme.edge }]}>
      <T size="sm">{line.text}</T>
      <View style={styles.foot}>{where !== '' && <T size="xs" tone="soft" style={styles.where}>{where}</T>}{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  line: { borderLeftWidth: 2, paddingLeft: Spacing.two + 4, gap: 3 },
  foot: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  where: { flexGrow: 1 },
});
