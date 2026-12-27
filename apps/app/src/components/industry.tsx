// Choosing an industry: from the one list, or typed. One for a company or a project, up to five for a person.
import { StyleSheet, View } from 'react-native';

import { INDUSTRIES } from '@/data/industries';

import { Picker, Select } from './picker';
import { Pill, Row, T } from './ui';

const options = (also: string[]) => [...INDUSTRIES, ...also.filter((a) => a && !INDUSTRIES.includes(a))].map((name) => ({ id: name, label: name }));

export const IndustrySelect = ({ value, onChange, none = 'Not said' }: { value: string; onChange: (name: string) => void; none?: string }) =>
  <Select label="Industry" icon="globe" none={none} value={value} options={options([value])} onChange={onChange} onAdd={(name) => { onChange(name.slice(0, 80)); }} />;

export const MAX_INDUSTRIES = 5;
export function IndustriesField({ value, onChange }: { value: string[]; onChange: (names: string[]) => void }) {
  const flip = (name: string) => onChange(value.includes(name) ? value.filter((x) => x !== name) : value.length < MAX_INDUSTRIES ? [...value, name] : value);
  return (
    <View style={styles.field}>
      <T size="sm" style={styles.label}>Industries that interest you (up to {MAX_INDUSTRIES})</T>
      <Row gap={6}>
        {value.map((name) => <Pill key={name} onRemove={() => flip(name)}>{name}</Pill>)}
        <Picker icon="globe" hint="Industries that interest you" label={value.length ? 'Add or remove' : 'Pick industries'} many value={value} options={options(value)} empty="Nothing here." onPick={flip} onAdd={(name) => { if (!value.includes(name)) flip(name.slice(0, 80)); }} />
      </Row>
      <T size="xs" tone="soft">Used for project ideas, and never shown to anyone else.</T>
    </View>
  );
}
const styles = StyleSheet.create({ field: { gap: 6, flexBasis: '100%' }, label: { fontWeight: 500 } });
