// Add a skill: type, and pick one we know (it comes with its picture) or keep your own words.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, Field, Label, Row, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { suggest } from '@/data/skill-list';
import { useTheme } from '@/hooks/use-theme';

import { SkillFields, type Values } from './fields';
import type { Source } from './model';

const BLANK: Values = { level: '', lastUsed: '', handsOn: false, wantToLearn: false };

export function AddSkill({ src }: { src: Source }) {
  const theme = useTheme();
  const [name, setName] = useState('');
  const [picked, setPicked] = useState(false);
  const [v, setV] = useState<Values>(BLANK);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [added, setAdded] = useState('');
  const clean = name.trim(), have = src.skills.map((s) => s.name);
  const ideas = picked ? [] : suggest(name, have, 6);
  const add = async () => {
    if (!clean) { setProblem('Write the skill first.'); return; }
    if (have.some((h) => h.toLowerCase() === clean.toLowerCase())) { setProblem(`${clean} is already in your list. Press it there to change it.`); return; }
    setSaving(true);
    const said = await src.save({ name: clean, ...v, level: v.level || undefined, lastUsed: v.lastUsed || undefined });
    setSaving(false); setProblem(said);
    if (!said) { setAdded(clean); setName(''); setPicked(false); setV(BLANK); }
  };
  return (
    <Card>
      <Label>Add a skill</Label>
      <View style={styles.box}>
        <Field label="Skill" value={name} onChangeText={(t) => { setName(t); setPicked(false); setProblem(null); setAdded(''); }} maxLength={40} placeholder="Like: PostgreSQL, or Negotiation" onSubmitEditing={add} />
        {ideas.length > 0 && <View accessibilityRole="list" style={[styles.ideas, { borderColor: theme.line }]}>
          {ideas.map((n) => <Pressable key={n} onPress={() => { setName(n); setPicked(true); }} accessibilityRole="button" accessibilityLabel={`Use ${n}`} style={({ hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.idea, (hovered || focused) && { backgroundColor: theme.backgroundSelected }]}><SkillIcon name={n} size={22} /><T size="sm">{n}</T></Pressable>)}
        </View>}
      </View>
      {clean !== '' && <SkillFields value={v} onChange={(patch) => setV({ ...v, ...patch })} />}
      {problem && <Warn>{problem}</Warn>}
      <Row><Button icon="plus" onPress={add} disabled={saving || !clean}>{saving ? 'Saving.' : 'Add skill'}</Button></Row>
      <T size="xs" tone="soft" accessibilityLiveRegion="polite">{added ? `${added} added. ` : ''}{src.note}</T>
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { gap: 6 },
  ideas: { borderWidth: 1, borderRadius: Radius.control, padding: 4 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 7 },
});
