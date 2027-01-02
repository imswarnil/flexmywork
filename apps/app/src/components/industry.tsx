// Choosing an industry: from the one list, or typed. One for a company or a project, up to five for a person.
import { StyleSheet, View } from 'react-native';

import { INDUSTRIES } from '@/data/industries';

import { Icon, type IconName } from './icon';
import { Picker, Select } from './picker';
import { Pill, Row, T } from './ui';

const PICTURE: Record<string, IconName> = { 'Consumer goods': 'shopping-bag', Retail: 'shopping-cart', 'Banking and finance': 'credit-card', Insurance: 'umbrella', Healthcare: 'heart', Pharma: 'thermometer', Education: 'book-open', Manufacturing: 'tool', Logistics: 'truck', Energy: 'zap',
  Telecom: 'radio', Media: 'film', Travel: 'map', 'Public sector': 'flag', 'Real estate': 'home', Software: 'code', Agriculture: 'sun', Automotive: 'disc', 'Non-profit': 'users', Other: 'grid' };
/** The picture of an industry; one a person typed has a general one. */
export const industryIcon = (name: string): IconName => PICTURE[name] ?? 'globe';
export const industryOptions = (names: string[]) => names.map((name) => ({ id: name, label: name, mark: <Icon name={industryIcon(name)} size={15} tone="soft" /> }));
const options = (also: string[]) => industryOptions([...INDUSTRIES, ...also.filter((a) => a && !INDUSTRIES.includes(a))]);

export const IndustrySelect = ({ value, onChange, none = 'Not said' }: { value: string; onChange: (name: string) => void; none?: string }) =>
  <Select label="Industry" icon="globe" none={none} value={value} options={options([value])} onChange={onChange} onAdd={(name) => { onChange(name.slice(0, 80)); }} />;

export const MAX_INDUSTRIES = 5;
export function IndustriesField({ value, onChange }: { value: string[]; onChange: (names: string[]) => void }) {
  const flip = (name: string) => onChange(value.includes(name) ? value.filter((x) => x !== name) : value.length < MAX_INDUSTRIES ? [...value, name] : value);
  return (
    <View style={styles.field}>
      <T size="sm" style={styles.label}>Industries that interest you (up to {MAX_INDUSTRIES})</T>
      <Row gap={6}>
        {value.map((name) => <Pill key={name} icon={industryIcon(name)} onRemove={() => flip(name)}>{name}</Pill>)}
        <Picker icon="globe" hint="Industries that interest you" label={value.length ? 'Add or remove' : 'Pick industries'} many value={value} options={options(value)} empty="Nothing here." onPick={flip} onAdd={(name) => { if (!value.includes(name)) flip(name.slice(0, 80)); }} />
      </Row>
      <T size="xs" tone="soft">Used for project ideas, and never shown to anyone else.</T>
    </View>
  );
}
const styles = StyleSheet.create({ field: { gap: 6, flexBasis: '100%' }, label: { fontWeight: 500 } });
