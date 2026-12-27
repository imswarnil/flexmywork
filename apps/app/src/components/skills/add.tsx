// Add several skills at once: type and press the ones we know, or write your own with commas between them.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { listOf } from '@/components/forms';
import { Icon } from '@/components/icon';
import { Sheet } from '@/components/popover';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Field, Pill, Row, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { GROUPS, GROUP_NAME, guessGroup, savedAs, type SkillGroup, type Way } from '@/data/skill-groups';
import { logoOf, suggest } from '@/data/skill-list';
import { useTheme } from '@/hooks/use-theme';

import type { SkillData } from './model';
import { WayPick } from './way';

export function AddSkills({ data, onClose }: { data: SkillData; onClose: () => void }) {
  const theme = useTheme();
  const [text, setText] = useState(''), [picked, setPicked] = useState<string[]>([]), [way, setWay] = useState<Way | ''>('');
  const [group, setGroup] = useState<SkillGroup | ''>(''), [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const have = data.skills.map((s) => s.name), ideas = suggest(text, [...have, ...picked], 7);
  const known = (name: string) => [...have, ...picked].some((h) => h.toLowerCase() === name.toLowerCase());
  const put = (names: string[]) => {
    const fresh = names.map((n) => n.slice(0, 40)).filter((n, i) => !known(n) && names.findIndex((x) => x.toLowerCase() === n.toLowerCase()) === i), old = names.filter((n) => have.some((h) => h.toLowerCase() === n.toLowerCase()));
    setPicked([...picked, ...fresh]); setText(''); setProblem(old.length ? `Already in your list: ${old.join(', ')}.` : null);
    return [...picked, ...fresh];
  };
  const type = (t: string) => { setProblem(null); if (/[,\n]/.test(t)) put(listOf(t)); else setText(t); };
  const save = async () => {
    let left = text.trim() ? put([text.trim()]) : picked;
    if (!left.length) return;
    setSaving(true);
    for (const name of left) {
      const said = await data.save({ name, ...(way ? savedAs(way) : {}), ...(group ? { group } : {}) });
      if (said) { setPicked(left); setProblem(said); setSaving(false); return; }
      left = left.filter((n) => n !== name);
    }
    data.readAgain(); onClose();
  };
  const count = picked.length + (text.trim() && !known(text.trim()) ? 1 : 0);
  return (
    <Sheet open onClose={onClose} title="Add skills" icon="award" width={480}
      foot={<>{problem && <Warn>{problem}</Warn>}<Row><Button icon="plus" onPress={save} disabled={saving || !count}>{saving ? 'Saving.' : count > 1 ? `Add ${count} skills` : 'Add skill'}</Button><Button quiet onPress={onClose} disabled={saving}>Cancel</Button></Row></>}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.box}>
          <Field label="Which skills?" value={text} onChangeText={type} maxLength={400} autoFocus placeholder="Like: PostgreSQL, Negotiation" hint="Pick from the list, or write several with commas between them." onSubmitEditing={() => { if (text.trim()) put([ideas[0] && ideas[0].toLowerCase().startsWith(text.trim().toLowerCase()) ? ideas[0] : text.trim()]); }} />
          {ideas.length > 0 && <View accessibilityRole="list" style={[styles.ideas, { borderColor: theme.line }]}>
            {ideas.map((n) => <Pressable key={n} onPress={() => put([n])} accessibilityRole="button" accessibilityLabel={`Pick ${n}`} style={({ hovered, focused }: { pressed: boolean; hovered?: boolean; focused?: boolean }) => [styles.idea, (hovered || focused) && { backgroundColor: theme.backgroundSelected }]}><SkillIcon name={n} size={24} /><T size="sm" style={styles.flex}>{n}</T><T size="xs" tone="soft">{GROUP_NAME[guessGroup(n, !!logoOf(n))]}</T><Icon name="plus" size={14} tone="soft" /></Pressable>)}
          </View>}
        </View>
        {picked.length > 0 && <Row accessibilityLabel="Skills to add">{picked.map((n) => <Pill key={n} lead={<SkillIcon name={n} size={14} />} onRemove={() => setPicked(picked.filter((x) => x !== n))}>{n}</Pill>)}</Row>}
        <WayPick group={group || undefined} way={way} onChange={setWay} label={count > 1 ? 'How well do you know them? You can also say it later.' : 'How well do you know it? You can also say it later.'} />
        <View style={styles.box}>
          <T size="sm" style={styles.label}>Group</T>
          <Row gap={6}><Pill selected={group === ''} onPress={() => setGroup('')}>We sort them</Pill>{GROUPS.map((g) => <Pill key={g} selected={g === group} onPress={() => setGroup(g)}>{GROUP_NAME[g]}</Pill>)}</Row>
        </View>
      </ScrollView>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: Spacing.three, gap: Spacing.three + 4 },
  box: { gap: 6 },
  label: { fontWeight: 500 },
  flex: { flex: 1, minWidth: 0 },
  ideas: { borderWidth: 1, borderRadius: Radius.control, padding: 4 },
  idea: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 7 },
});
