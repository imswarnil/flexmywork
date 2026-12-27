// What goes on the public card. It starts from the project, and only what stands here becomes public.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { FormBar, listOf } from '@/components/forms';
import { Icon } from '@/components/icon';
import { Card, Field, Label, T, Toggle } from '@/components/ui';
import { Radius } from '@/constants/theme';
import { MARKS, markOf, type Draft, type Listing } from '@/data/boost';
import type { Project } from '@/data/live';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

const short = (s: string, max: number) => (s.length <= max ? s : s.slice(0, max).replace(/\s+\S*$/, ''));
export function ListingForm({ project, listing: l, onSave, onCancel }: { project: Project; listing?: Listing; onSave: (d: Draft) => Promise<void>; onCancel?: () => void }) {
  const theme = useTheme();
  const link = l?.link ?? [...project.linkList.map((x) => x.url), ...project.links].find((u) => /^https:\/\//i.test(u ?? '')) ?? '';
  const [f, setF] = useState({ name: l?.name ?? short(project.name, 60), line: l?.line ?? short(project.summary, 140), link, icon: l?.icon ?? 'star', tech: (l?.tech ?? project.tech.slice(0, 5)).join(', '), showPage: l?.showPage ?? false });
  const [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const set = (more: Partial<typeof f>) => setF((now) => ({ ...now, ...more }));
  const save = async () => {
    const tech = listOf(f.tech);
    const wrong = !f.name.trim() ? 'Give the project a name.' : !f.line.trim() ? 'Say in one line what it is.' : !/^https:\/\/\S+\.\S+/i.test(f.link.trim()) ? 'Add a link that starts with https://.' : tech.length > 5 ? 'Name up to five technologies.' : '';
    if (wrong) { setProblem(wrong); return; }
    setSaving(true); setProblem(null);
    try { await onSave({ project: project.id, ...f, tech }); } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <Card>
      <Label>{l ? 'Change the card' : 'List this project'}</Label>
      <T size="sm" tone="soft">What you write here becomes public on flexmywork.com/leaderboard once we have looked at it. Nothing else of the project does.</T>
      <Field label="Name" value={f.name} onChangeText={(name) => set({ name })} maxLength={60} />
      <Field label="One line about it" value={f.line} onChangeText={(line) => set({ line })} maxLength={140} placeholder="What it does, and for whom" />
      <Field label="Link" value={f.link} onChangeText={(v) => set({ link: v })} maxLength={300} placeholder="https://" autoCapitalize="none" autoCorrect={false} keyboardType="url" hint="Where people land when they press it. It has to open for anyone, without signing in." />
      <Field label="Made with" value={f.tech} onChangeText={(tech) => set({ tech })} placeholder="React, Postgres" hint="Up to five, with commas between them." />
      <View style={styles.pick}>
        <T size="sm" nativeID="boost-mark">Picture</T>
        <View style={styles.marks} accessibilityRole="radiogroup" accessibilityLabel="Picture">
          {MARKS.map((m) => { const on = markOf(f.icon) === m; return (
            <Pressable key={m} onPress={() => set({ icon: m })} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={m.replace(/-/g, ' ')} style={[styles.mark, { borderColor: on ? theme.text : theme.line, backgroundColor: on ? theme.text : theme.raised }]}>
              <Icon name={m} size={18} color={on ? theme.onText : theme.text2} />
            </Pressable>
          ); })}
        </View>
      </View>
      <Toggle on={f.showPage} onChange={(showPage) => set({ showPage })}>Link to my public page, so people see who made it</Toggle>
      <FormBar saveLabel="Send it to us" saving={saving} problem={problem} onSave={save} onCancel={onCancel} />
    </Card>
  );
}

const styles = StyleSheet.create({
  pick: { gap: 6 },
  marks: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  mark: { width: 44, height: 44, borderRadius: Radius.control, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
