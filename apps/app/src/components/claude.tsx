// The pieces of the page that connects an assistant: a line to copy, the switches, the list of names to hide and the
// "this is what they see" preview. One set of choices for every tool, Claude or another.
import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, Share, StyleSheet, View } from 'react-native';

import { AREAS, type Area, type ClaudeInfo, type HideKind, type Seen, type SettingsChange } from '@/data/claude';
import { Brand, Fonts, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { Icon, type IconName } from './icon';
import { Button, Card, Divider, Field, Label, More, Pill, Row, T, Toggle, Warn } from './ui';

/** Something to paste elsewhere, with a button that copies it (or opens the share sheet on a phone). */
export function CopyLine({ text, what, main }: { text: string; what: string; main?: boolean }) {
  const theme = useTheme();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      if (Platform.OS === 'web') await navigator.clipboard.writeText(text); else await Share.share({ message: text });
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    } catch { /* it is on the screen to copy by hand */ }
  };
  return (
    <View style={[styles.copy, { borderColor: theme.line, backgroundColor: theme.background }]}>
      <T size="sm" selectable style={styles.code}>{text}</T>
      <Button quiet={!main} icon={copied ? 'check' : 'copy'} onPress={copy} label={`Copy ${what}`}>{copied ? 'Copied' : 'Copy'}</Button>
    </View>
  );
}

/** One line that opens to show more. */
export function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.fold}>
      <Pressable onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.foldHead}>
        <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} tone="soft" /><T size="sm" bold>{title}</T>
      </Pressable>
      {open && <View style={styles.foldBody}>{children}</View>}
    </View>
  );
}

const AREA: Record<Area, { icon: IconName; name: string }> = {
  log: { icon: 'edit-3', name: 'Work log' }, projects: { icon: 'folder', name: 'Projects and companies' }, learning: { icon: 'target', name: 'Skills, goals and plan' },
  jobs: { icon: 'briefcase', name: 'Jobs and companies you follow' }, resumes: { icon: 'file-text', name: 'Resumes' },
};
type Change = (change: SettingsChange) => Promise<boolean>;

export function Switches({ info, save }: { info: ClaudeInfo; save: Change }) {
  const { settings: s } = info;
  return (
    <Card>
      <Label>What they can see</Label>
      {AREAS.map((a) => <Toggle key={a} icon={AREA[a].icon} on={s.areas[a]} onChange={(on) => save({ areas: { [a]: on } })}>{AREA[a].name}</Toggle>)}
      <Divider />
      <Toggle icon="plus-circle" on={s.write} onChange={(write) => save({ write })}>Let them add and change things</Toggle>
      <Toggle icon="lock" on={s.private} onChange={(on) => save({ private: on })}>Share personal entries, names replaced</Toggle>
      <Toggle icon="credit-card" on={s.money} onChange={(money) => save({ money })}>Hide amounts of money</Toggle>
      {s.private && <Warn>Connected tools can now read your personal entries. Names are replaced, but the rest of the words are yours as written.</Warn>}
      <T size="xs" tone="soft">Your profile is always part of it: name, headline, target role, about, links and education. Never part of it: your files, your sign-in, support messages and your website settings.</T>
    </Card>
  );
}

const KINDS: { kind: HideKind; name: string }[] = [{ kind: 'client', name: 'Client' }, { kind: 'person', name: 'Person' }, { kind: 'project', name: 'Project' }, { kind: 'other', name: 'Other' }];
function Swap({ name, as, children }: { name: string; as: string; children?: ReactNode }) {
  return <View style={styles.swap}><T size="sm" style={styles.swapName}>{name}</T><Icon name="arrow-right" size={13} tone="soft" /><T size="sm" bold style={styles.swapName}>{as}</T><View style={styles.swapEnd}>{children}</View></View>;
}

/** The person's own list of names, and those that follow from their confidential companies. */
export function HideList({ info, save, busy, error }: { info: ClaudeInfo; save: Change; busy: boolean; error: string | null }) {
  const router = useRouter();
  const [word, setWord] = useState(''), [as, setAs] = useState(''), [kind, setKind] = useState<HideKind>('client');
  const { hide } = info.settings;
  const add = async () => { if (word.trim() && await save({ hide: [...hide, { word, as, kind }] })) { setWord(''); setAs(''); } };
  return (
    <Card>
      <Label>Names to hide</Label>
      <T size="sm" tone="soft">Clients, colleagues, code names. Your assistant gets the stand-in instead. When it writes the stand-in back, your log keeps the real name.</T>
      {hide.map((h) => <Swap key={h.word} name={h.word} as={h.as}><Pressable onPress={() => save({ hide: hide.filter((x) => x !== h) })} accessibilityRole="button" accessibilityLabel={`Stop hiding ${h.word}`} hitSlop={10}><Icon name="x" size={15} tone="soft" /></Pressable></Swap>)}
      {error && <Warn>{error}</Warn>}
      <Field label="Word or name" value={word} onChangeText={setWord} maxLength={60} autoCorrect={false} placeholder="Northwind" onSubmitEditing={add} />
      <Row>{KINDS.map((k) => <Pill key={k.kind} selected={k.kind === kind} onPress={() => setKind(k.kind)}>{k.name}</Pill>)}</Row>
      <Field label="Stand-in, if you want your own" value={as} onChangeText={setAs} maxLength={40} autoCorrect={false} placeholder="Leave empty and we make one" onSubmitEditing={add} />
      <Row><Button icon="plus" disabled={busy || word.trim().length < 2} onPress={add}>Add to the list</Button></Row>
      <Divider />
      <Label>From your confidential companies</Label>
      {info.confidential.length ? info.confidential.map((c) => <Swap key={`${c.kind}${c.name}`} name={c.name} as={c.as}><Icon name="lock" size={13} tone="soft" /></Swap>) : <T size="sm" tone="soft">None yet. Mark a company as confidential and its name and projects are hidden too.</T>}
      <More onPress={() => router.navigate('/companies')}>Companies</More>
      <Divider />
      <T size="xs" tone="soft">Always hidden: email addresses, phone numbers, long numbers such as cards, and keys. Replacing names cannot catch everything: a nickname, a misspelling or a detail that gives someone away goes through. Check the preview, and mark an entry Personal when in doubt.</T>
    </Card>
  );
}

const when = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
/** A text with the replaced parts in bold orange, found by what the stand-ins and marks look like. */
function Marked({ text, names }: { text: string; names: string[] }) {
  const theme = useTheme();
  const sorted = [...names].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp(`(${[...sorted, '\\[(?:email|phone|number|amount|key|name) hidden\\]'].join('|')})`, 'g'));
  return <T size="sm">{parts.map((p, i) => (i % 2 ? <T key={i} size="sm" bold style={{ color: theme.accentText, backgroundColor: theme.accentBg }}>{p}</T> : p))}</T>;
}

export function Preview({ info, entries }: { info: ClaudeInfo; entries: Seen[] }) {
  const theme = useTheme();
  const names = [...info.settings.hide.map((h) => h.as), ...info.confidential.map((c) => c.as)];
  const [own, setOwn] = useState(false);
  return (
    <Card>
      <Row style={styles.between}><Label>This is what they see</Label>{entries.length > 0 && <Pill icon={own ? 'eye' : 'eye-off'} selected={own} onPress={() => setOwn(!own)}>{own ? 'Your own words' : 'Show my words'}</Pill>}</Row>
      <T size="sm" tone="soft">A few of your own entries, after names are replaced. This follows the switches and the list as you change them.</T>
      {!entries.length && <T size="sm" tone="soft">Write an entry in your log and it shows here.</T>}
      {entries.map((e) => (
        <View key={e.id} style={[styles.seen, { borderColor: theme.line, backgroundColor: e.leftOut ? 'transparent' : theme.background }, e.leftOut && styles.out]}>
          <Row gap={Spacing.two}><T size="xs" tone="soft">{when(e.date)}</T>{e.private && <Pill icon="lock">Personal</Pill>}{!e.leftOut && e.changed && <Pill dot={Brand.orange}>Names replaced</Pill>}</Row>
          {own ? <T size="sm">{e.own.text}</T> : e.seen ? <Marked text={e.seen.text} names={names} /> : <Row gap={6}><Icon name="slash" size={13} tone="soft" /><T size="sm" tone="soft">Left out. No assistant sees this entry.</T></Row>}
          {!!(own ? e.own.project : e.seen?.project) && <T size="xs" tone="soft">Project: {own ? e.own.project : e.seen?.project}</T>}
        </View>
      ))}
    </Card>
  );
}

const styles = StyleSheet.create({
  copy: { borderWidth: 1, borderRadius: 9, padding: Spacing.two, paddingLeft: Spacing.three, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two },
  code: { fontFamily: Fonts?.mono, flexShrink: 1, flexGrow: 1, flexBasis: 200, minWidth: 0, ...({ overflowWrap: 'anywhere' } as object) },
  fold: { gap: Spacing.two },
  foldHead: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  foldBody: { gap: Spacing.two, paddingLeft: Spacing.four - 2 },
  swap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  swapName: { flexShrink: 1 },
  swapEnd: { marginLeft: 'auto' },
  between: { justifyContent: 'space-between' },
  seen: { borderWidth: 1, borderRadius: 14, padding: Spacing.two + 4, gap: 6 },
  out: { borderStyle: 'dashed' },
});
