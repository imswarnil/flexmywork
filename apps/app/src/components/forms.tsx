// Small pieces the add-and-edit screens share: a labelled row of choices, a remove button that asks
// first, and the bar under a form with Save, Cancel and what went wrong.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';

import { Button, Pill, Row, T, Warn } from './ui';

/** One of several, as pills, with a small label. `none` adds a choice that means "nothing". */
export function Choice<V extends string>({ label, options, value, onChange, none, names }: { label: string; options: readonly V[]; value: V | ''; onChange: (v: V | '') => void; none?: string; names?: (v: V) => string }) {
  return (
    <View style={styles.choice} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <T size="xs" tone="soft">{label}</T>
      <Row>
        {none && <Pill selected={value === ''} onPress={() => onChange('')}>{none}</Pill>}
        {options.map((o) => <Pill key={o} selected={value === o} onPress={() => onChange(o)}>{names ? names(o) : o}</Pill>)}
      </Row>
    </View>
  );
}

/** "Remove", then "Remove for good?" with the two answers. `what` finishes the question. */
export function RemoveAsk({ what, note, onRemove }: { what: string; note?: string; onRemove: () => Promise<string | null> }) {
  const [state, setState] = useState<'idle' | 'ask' | 'busy'>('idle');
  const [problem, setProblem] = useState<string | null>(null);
  if (state === 'idle') return <><View style={formStyles.start}><Button quiet icon="trash-2" label={`Remove ${what}`} onPress={() => { setProblem(null); setState('ask'); }}>Remove</Button></View>{problem && <Warn>{problem}</Warn>}</>;
  return (
    <View style={styles.ask}>
      <T size="sm">Remove {what} for good?{note ? ` ${note}` : ''}</T>
      <Row>
        <Button danger disabled={state === 'busy'} onPress={async () => { setState('busy'); const said = await onRemove(); if (said) { setProblem(said); setState('idle'); } }}>{state === 'busy' ? 'Removing.' : 'Remove'}</Button>
        <Button quiet disabled={state === 'busy'} onPress={() => setState('idle')}>Keep</Button>
      </Row>
    </View>
  );
}

export function FormBar({ onSave, onCancel, saving, problem, saveLabel = 'Save', note }: { onSave: () => void; onCancel?: () => void; saving?: boolean; problem?: string | null; saveLabel?: string; note?: ReactNode }) {
  return (
    <View style={styles.bar}>
      {problem && <Warn>{problem}</Warn>}
      <Row><Button onPress={onSave} disabled={saving}>{saving ? 'Saving.' : saveLabel}</Button>{onCancel && <Button quiet onPress={onCancel} disabled={saving}>Cancel</Button>}{note}</Row>
    </View>
  );
}

/** "a, b\nc" as ["a", "b", "c"]. */
export const listOf = (text: string) => text.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);

export const formStyles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two + 2 },
  half: { flexGrow: 1, flexBasis: 240 },
  third: { flexGrow: 1, flexBasis: 150 },
  whole: { flexBasis: '100%' },
});

const styles = StyleSheet.create({
  choice: { gap: 4, maxWidth: '100%' },
  ask: { gap: Spacing.two },
  bar: { gap: Spacing.two },
});
