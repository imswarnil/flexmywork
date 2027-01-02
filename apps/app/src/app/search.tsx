// The search page: the same search as the window that opens with "/", with room for filters and every
// result. The words are kept in the store, never in the address.
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Choice, formStyles } from '@/components/forms';
import { CompanyMark, ProjectMark } from '@/components/marks';
import { Card, Field, Label, Meta, Notice, Pill, Row, Screen, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { TYPES, useFind, type Type } from '@/data/find';
import { KIND, type Kind } from '@/data/sample';
import { whenOf } from '@/data/span';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

const KINDS = Object.keys(KIND) as Kind[];

export default function Search() {
  const theme = useTheme();
  const router = useRouter();
  const { query, setQuery } = useStore();
  const [type, setType] = useState<Type | ''>('');
  const [kind, setKind] = useState<Kind | ''>('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const { text, found, mode, busy, problem, others, groups, total, wantEntries, live } = useFind(query, { type, kind, from, to });

  return (
    <Screen title="Search" lede="Entries, jobs, companies, projects and skills, in one place.">
      <Card>
        <Field label="Words, or a question" value={query} onChangeText={setQuery} autoFocus returnKeyType="search" placeholder="What did I do about slow pages" />
        <Choice label="Look in" none="Everything" options={TYPES} value={type} onChange={setType} />
        {wantEntries && <>
          <Choice label="Kind of entry" none="Any" options={KINDS} names={(k) => KIND[k].label} value={kind} onChange={setKind} />
          <View style={formStyles.grid}>
            <DateField label="Entries from" value={from} onChange={setFrom} box={formStyles.third} placeholder="Any day" />
            <DateField label="Entries up to" value={to} onChange={setTo} box={formStyles.third} placeholder="Any day" />
          </View>
        </>}
      </Card>

      {!text ? <Notice title="What are you looking for?">Type a word or a question above, like &quot;migration&quot; or &quot;what did I do about slow pages&quot;.</Notice> : <>
        <Row style={styles.between}>
          <T size="sm" tone="soft" accessibilityLiveRegion="polite">{busy ? 'Searching.' : `${total} ${total === 1 ? 'result' : 'results'} for "${text}"`}</T>
          {wantEntries && mode && !busy && live && <Pill>{mode === 'meaning' ? 'Entries matched by meaning' : 'Entries matched by words'}</Pill>}
        </Row>
        {problem && <Warn>{problem}</Warn>}

        {wantEntries && (found.length > 0 || busy) && (
          <Card>
            <Row style={styles.between}><Label>Entries</Label><T size="xs" tone="soft">{found.length}</T></Row>
            {busy && found.length === 0 && <T size="sm" tone="soft">Searching your log.</T>}
            {found.map((e) => (
              <Pressable key={e.id} onPress={() => router.navigate('/log')} accessibilityRole="link" style={[styles.hit, { borderColor: theme.line }]}>
                <Row><View style={[styles.dot, { backgroundColor: KIND[e.kind].color }]} /><Meta>{whenOf(e)} · {KIND[e.kind].label}</Meta>{e.sensitive && <Pill icon="lock">Personal</Pill>}</Row>
                <T>{e.text}</T>
                {(e.tags.length > 0 || e.project) && <Row>{e.tags.map((t) => <Pill key={t}>#{t}</Pill>)}{e.project && <Pill icon="folder">{e.project}</Pill>}</Row>}
              </Pressable>
            ))}
          </Card>
        )}
        {groups.filter((t) => others[t].length > 0).map((t) => (
          <Card key={t}>
            <Row style={styles.between}><Label>{t}</Label><T size="xs" tone="soft">{others[t].length}</T></Row>
            {others[t].map((h) => (
              <Pressable key={h.key} onPress={() => router.navigate(h.href)} accessibilityRole="link" style={[styles.hit, { borderColor: theme.line }]}>
                <Row style={styles.marked}>
                  {h.company && <CompanyMark name={h.company.name} icon={h.company.icon} size={32} />}{h.project && <ProjectMark project={h.project} size={32} />}
                  <View style={styles.words}><T bold>{h.title}</T>{h.note !== '' && <T size="sm" tone="soft">{h.note}</T>}</View>
                </Row>
              </Pressable>
            ))}
          </Card>
        ))}
        {!busy && !problem && total === 0 && <Notice title="Nothing matches that.">Try fewer words, another word for the same thing, or take a filter off.</Notice>}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  marked: { flexWrap: 'nowrap', gap: 12 },
  words: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', gap: Spacing.two },
  dot: { width: 8, height: 8, borderRadius: 4 },
  hit: { gap: 4, paddingVertical: Spacing.two, borderTopWidth: 1 },
});
