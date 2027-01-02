// Job alerts: what we keep looking for. The form is one role and one country; each alert says what it found and when it last looked.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { FormBar, RemoveAsk } from '@/components/forms';
import { ago } from '@/components/shell';
import { Button, Card, Field, Notice, Pill, Row, T, Tile } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useAlerts, type Alert } from '@/data/alerts';
import type { RoleIdea } from '@/data/role-ideas';
import { lineOf } from '@/data/use-load';
import { track } from '@/lib/analytics';

import { countryOf, RoleIdeas, rolesIn } from './find';
import { isFresh } from './opening';

export function AlertForm({ start, role = '', home = '', ideas, saveLabel, onSaved, onCancel }: { start?: Alert; role?: string; home?: string; ideas: RoleIdea[]; saveLabel?: string; onSaved: (a: Alert) => void; onCancel?: () => void }) {
  const api = useAlerts();
  const [roles, setRoles] = useState(start?.titles.join(', ') ?? role), [country, setCountry] = useState(start?.country ?? countryOf(home)), [saving, setSaving] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    const titles = rolesIn(roles);
    if (!titles.length) return setProblem('Write the role first, like Backend Engineer.');
    setSaving(true); setProblem(null);
    try { const one = await api.save({ id: start?.id, titles, country: country.trim() }); track('alert_saved', { is_new: !start }); onSaved(one); } catch (e) { setProblem(lineOf(e)); setSaving(false); }
  };
  return (
    <View style={styles.form}>
      <View style={styles.fields}>
        <Field label="Role" value={roles} onChangeText={setRoles} onSubmitEditing={save} maxLength={240} placeholder="Like: Backend Engineer, Platform Engineer" hint="Up to three, with commas between them." box={styles.wide} />
        <Field label="Country" value={country} onChangeText={setCountry} onSubmitEditing={save} maxLength={60} placeholder="Any" hint="Where you may work from." box={styles.small} />
      </View>
      <RoleIdeas ideas={ideas} roles={roles} onPick={setRoles} />
      {onCancel ? <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={start ? 'Save' : 'Set the alert'} />
        : <><Row><Button icon="search" disabled={saving} onPress={save}>{saving ? 'Looking.' : saveLabel ?? 'Set the alert'}</Button></Row>{problem && <T size="sm" accessibilityRole="alert">{problem}</T>}</>}
    </View>
  );
}

type Props = { alerts: Alert[]; most: number; role: string; home: string; ideas: RoleIdea[]; onChange: (a: Alert) => void; onRemoved: (id: string) => void; onSee: () => void };
export function Alerts({ alerts, most, role, home, ideas, onChange, onRemoved, onSee }: Props) {
  const api = useAlerts(), [edit, setEdit] = useState('');
  const room = most - alerts.length;
  return (
    <>
      <T size="sm" tone="soft">Once a day, when you open the app, we look for these again and tell you what is new. {alerts.length} of {most} used.</T>
      {alerts.map((a) => {
        const fresh = a.findings.filter(isFresh).length;
        return (
          <Card key={a.id}>
            {edit === a.id ? <AlertForm start={a} ideas={ideas} onCancel={() => setEdit('')} onSaved={(one) => { onChange(one); setEdit(''); }} /> : (
              <View style={styles.row}>
                <Tile icon="bell" tone="accent" />
                <View style={styles.words}>
                  <Row gap={6}><T bold style={styles.shrink}>{a.titles.join(', ')}</T>{fresh > 0 && <Pill dot={Brand.orange}>{fresh} new</Pill>}</Row>
                  <T size="sm" tone="soft">{[a.country || 'Any country', `${a.findings.length} ${a.findings.length === 1 ? 'opening fits' : 'openings fit'}`, a.lastChecked ? `looked ${ago(a.lastChecked)}` : 'not looked yet'].join(' · ')}</T>
                </View>
                <Row style={styles.end}>
                  {a.findings.length > 0 && <Button quiet onPress={onSee}>See them</Button>}
                  <Button quiet icon="edit-2" label={`Change the alert for ${a.titles.join(', ')}`} onPress={() => setEdit(a.id)}>Change</Button>
                  <RemoveAsk what="this alert" note="Jobs you saved from it stay." onRemove={async () => { try { await api.remove(a.id); track('alert_removed'); onRemoved(a.id); return null; } catch (e) { return lineOf(e); } }} />
                </Row>
              </View>
            )}
          </Card>
        );
      })}
      {edit === 'new' ? <Card><AlertForm ideas={ideas} role={alerts.length ? '' : role} home={home} onCancel={() => setEdit('')} onSaved={(one) => { onChange(one); setEdit(''); }} /></Card>
        : alerts.length ? <Row><Button quiet icon="plus" onPress={() => setEdit('new')}>{room > 0 ? 'Another alert' : 'One more alert'}</Button></Row>
        : <Notice icon="bell" title="No alerts yet." action={<Button icon="plus" onPress={() => setEdit('new')}>Set an alert</Button>}>Name a role, and we tell you when a job for it appears.</Notice>}
    </>
  );
}

const styles = StyleSheet.create({
  form: { gap: Spacing.three },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  wide: { flexGrow: 3, flexBasis: 300 },
  small: { flexGrow: 1, flexBasis: 160 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  words: { flexGrow: 1, flexShrink: 1, flexBasis: 240, gap: 2 },
  shrink: { flexShrink: 1 },
  end: { marginLeft: 'auto' },
});
