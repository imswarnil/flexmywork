// The part of the log that came from a resume. A resume says what was done in a job, not on which day,
// so these entries stand together under the months of the job, never among the days.
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import type { Entry } from '@/data/sample';
import { bySpan, spanLabel } from '@/data/span';
import { useWork } from '@/data/work';

import { EntryRow } from './log';
import { Card, Pill, Row, T } from './ui';

export function FromResume({ entries }: { entries: Entry[] }) {
  const { companies } = useWork();
  return (
    <>
      {bySpan(entries).map((g) => {
        const company = companies.find((c) => c.id === g.companyId);
        return (
          <Card key={g.key} style={styles.group}>
            <Row style={styles.head}>
              <View style={styles.flex}>
                <T bold>{company ? company.name : 'From your resume'}</T>
                <T size="xs" tone="soft">{[company?.role, spanLabel(g.span)].filter(Boolean).join(' · ')}</T>
              </View>
              <Pill icon="file-text">From your resume, no exact day</Pill>
            </Row>
            <View>{g.entries.map((e, i) => <EntryRow key={e.id} entry={e} last={i === g.entries.length - 1} />)}</View>
          </Card>
        );
      })}
    </>
  );
}

const styles = StyleSheet.create({
  group: { gap: Spacing.three },
  head: { justifyContent: 'space-between' },
  flex: { flexShrink: 1 },
});
