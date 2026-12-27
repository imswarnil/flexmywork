// What can follow when something is done: say how well the skill is known now, write it in the log, and keep a
// certificate with the others. Each is offered, and none happens by itself.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WayPick } from '@/components/skills/way';
import { Button, Check, Field, Label, Row, T, Warn } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useMore } from '@/data/more';
import { savedAs, wayOf, type Way } from '@/data/skill-groups';
import { useSkillData } from '@/data/skills';
import { useStore } from '@/data/store';
import type { UpskillItem } from '@/data/upskill';
import { entryFor } from '@/data/upskill-plan';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';

const NOT_SAVED = 'That was not saved. Try again.';
export function Finish({ item }: { item: UpskillItem }) {
  const theme = useTheme(), store = useStore(), more = useMore(), data = useSkillData(), cert = item.kind === 'certificate';
  const [text, setText] = useState(() => entryFor(item)), [did, setDid] = useState<string[]>(() => (store.entries.some((e) => e.text === entryFor(item)) ? ['entry'] : [])), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const skill = data.skills.find((s) => s.name.toLowerCase() === item.name.toLowerCase()), way: Way | '' = skill ? wayOf(skill) : '';
  const name = item.provider ? `${item.name}, ${item.provider}` : item.name, certificates = store.profile.certificates ?? [], listed = certificates.some((c) => c.toLowerCase() === name.toLowerCase());
  const run = async (key: string, what: () => Promise<string | null>) => { setBusy(true); const said = await what().catch(lineOf); setBusy(false); setProblem(said); if (!said) setDid((d) => [...d, key]); };
  return (
    <View style={[styles.box, { borderColor: theme.edge, backgroundColor: theme.sunken }]}>
      <Label>{cert ? 'You passed. Keep it where it counts' : 'You finished it. Make it count'}</Label>
      {cert && <>
        {listed || did.includes('profile') ? <Check done>In your certificates, ready for a resume</Check> : <Row><Button icon="award" disabled={busy || store.loading} onPress={() => run('profile', async () => ((await store.saveProfile({ certificates: [...certificates, name] })) ? null : NOT_SAVED))}>Add to your certificates</Button></Row>}
        {did.includes('doc') ? <Check done>In Documents. Add the file there when you have it</Check> : <Row><Button quiet icon="folder" disabled={busy} onPress={() => run('doc', async () => { await more.saveDoc({ name: item.name, kind: 'certificate', date: item.examDate || item.doneAt.slice(0, 10), note: item.provider ? `From ${item.provider}` : '' }); return null; })}>Make a record in Documents</Button></Row>}
      </>}
      {!cert && <WayPick label={`How well do you know ${item.name} now?`} way={way} onChange={(w) => run('skill', async () => { const said = await data.save({ name: skill?.name ?? item.name, ...savedAs(w, skill) }); return said; })} />}
      {did.includes('skill') && <T size="xs" tone="soft">Saved in Skills.</T>}
      {did.includes('entry') ? <Check done>Written in your work log</Check> : <View style={styles.entry}>
        <Field tall label="Write it in your work log" value={text} onChangeText={setText} maxLength={1000} hint="Change it to what you really did." />
        <Row><Button quiet icon="edit-3" disabled={busy || !text.trim()} onPress={() => run('entry', async () => ((await store.add(text.trim(), 'learned', [], undefined, false, cert ? {} : { skills: [item.name] })) ? null : NOT_SAVED))}>Add to your log</Button></Row>
      </View>}
      {problem && <Warn>{problem}</Warn>}
    </View>
  );
}
const styles = StyleSheet.create({ box: { borderWidth: 1, borderRadius: Radius.card, padding: Spacing.three, gap: Spacing.three }, entry: { gap: Spacing.two } });
