// Strengths with their proof, and what the person works on with what they do about it, written so that both can
// be said in an interview. Suggestions are counts from the log. All of it is private: nothing here is on the public page, in a
// resume or open to Claude.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CopyLine } from '@/components/claude';
import { RemoveAsk } from '@/components/forms';
import { Icon } from '@/components/icon';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Card, More, Notice, Panel, Pill, Row, T, useWide } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useStrengths, type Strength, type StrengthDraft } from '@/data/skills';
import { useTheme } from '@/hooks/use-theme';

import { QuoteLine } from './lines';
import type { SkillData } from './model';
import { StrengthForm } from './strength-form';

const stop = (s: string) => (/[.!?]$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);
/** The person's own words, one after the other. Nothing is written for them. */
const said = (s: Strength) => [stop(s.title), s.text && stop(s.text), s.doing && `What I do about it: ${stop(s.doing)}`].filter(Boolean).join(' ');

function One({ item, data, onEdit }: { item: Strength; data: SkillData; onEdit: () => void }) {
  const theme = useTheme(), [say, setSay] = useState(false);
  return (
    <View style={[styles.one, { borderColor: theme.line }]}>
      <Row style={styles.head}><T bold style={styles.flex}>{item.title}</T><Button quiet icon="edit-2" label={`Change ${item.title}`} onPress={onEdit} /></Row>
      {item.text !== '' && <T size="sm">{item.text}</T>}
      {item.kind === 'work' && (item.doing ? <View style={[styles.doing, { backgroundColor: theme.okBg }]}><Icon name="arrow-up-right" size={14} color={theme.okText} style={styles.icon} /><T size="sm" style={[styles.flex, { color: theme.okText }]}>{item.doing}</T></View> : <T size="sm" tone="soft">Add what you do about it. That is the part an interviewer listens for.</T>)}
      {item.proof.map((p, i) => <QuoteLine key={i} line={p} />)}
      {item.kind === 'strength' && item.proof.length === 0 && <T size="sm" tone="soft">No proof yet. Add a line from your log.</T>}
      {item.skills.length > 0 && <Row gap={6}>{item.skills.map((k) => <Pill key={k} lead={<SkillIcon name={k} icon={data.skills.find((s) => s.name === k)?.icon} size={13} />}>{k}</Pill>)}</Row>}
      {say ? <CopyLine text={said(item)} what={`your words about ${item.title}`} /> : <More onPress={() => setSay(true)}>Read it as an answer</More>}
    </View>
  );
}

export function Strengths({ data }: { data: SkillData }) {
  const { list, loading, failed, reload, save, remove } = useStrengths(), wide = useWide(960);
  const [open, setOpen] = useState<StrengthDraft | null>(null);
  if (loading) return <Notice loading shape="cards">Loading your strengths.</Notice>;
  if (failed) return <Notice error={failed} onRetry={reload} />;
  const used = new Set(list.flatMap((s) => s.skills.map((k) => k.toLowerCase())));
  const top = data.skills.filter((s) => !s.wantToLearn && !used.has(s.name.toLowerCase()) && data.seen(s).count >= 3).sort((a, b) => data.seen(b).count - data.seen(a).count).slice(0, 3);
  const { helped } = data.evidence, helping = helped.count >= 3 && !list.some((s) => /help|mentor/i.test(s.title));
  const learning = data.skills.filter((s) => s.wantToLearn && !used.has(s.name.toLowerCase())).slice(0, 2);
  const column = (kind: Strength['kind']) => {
    const mine = list.filter((s) => s.kind === kind), work = kind === 'work';
    return (
      <View style={wide ? styles.column : undefined}>
        <Panel icon={work ? 'trending-up' : 'zap'} title={work ? 'What you work on' : 'Strengths'} note={work ? 'What is harder for you, and what you do about it' : 'What you are good at, with proof'} action={<Button quiet icon="plus" onPress={() => setOpen({ kind })}>Add</Button>}>
          {mine.length === 0 && <T size="sm" tone="soft">{work ? 'Nothing yet. Pick one real thing, and say what you already do about it.' : 'Nothing yet. Start with one of the suggestions, or write your own.'}</T>}
          {mine.map((s) => <One key={s.id} item={s} data={data} onEdit={() => setOpen(s)} />)}
          {!work && (top.length > 0 || helping) && <View style={styles.ideas}>
            <T size="sm" bold>Your log shows these most</T>
            <Row>
              {top.map((s) => <Pill key={s.id} icon="plus" onPress={() => setOpen({ kind, title: s.name, skills: [s.name] })}>{`${s.name}: ${data.seen(s).count} entries`}</Pill>)}
              {helping && <Pill icon="plus" onPress={() => setOpen({ kind, title: 'Helping the people around me' })}>{`Helping others: ${helped.count} entries`}</Pill>}
            </Row>
          </View>}
          {work && learning.length > 0 && <View style={styles.ideas}>
            <T size="sm" bold>You are learning these</T>
            <Row>{learning.map((s) => <Pill key={s.id} icon="plus" onPress={() => setOpen({ kind, title: `I am still new to ${s.name}`, skills: [s.name] })}>{s.name}</Pill>)}</Row>
          </View>}
        </Panel>
      </View>
    );
  };
  return (
    <>
      <Card style={styles.private}><Icon name="lock" size={15} tone="soft" /><T size="sm" tone="soft" style={styles.flex}>Only you see this page. It is never on your website or in a resume, and Claude cannot read it.</T></Card>
      <View style={wide ? styles.columns : styles.stack}>{column('strength')}{column('work')}</View>
      {open && <StrengthForm start={open} data={data} onSave={save} onClose={() => setOpen(null)} remove={open.id ? <RemoveAsk what="this" onRemove={async () => { const line = await remove(open.id!); if (!line) setOpen(null); return line; }} /> : null} />}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  private: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 12 },
  columns: { flexDirection: 'row', gap: Spacing.three, alignItems: 'flex-start' },
  stack: { gap: Spacing.three },
  column: { flex: 1, minWidth: 0 },
  one: { borderTopWidth: 1, paddingTop: Spacing.three, gap: Spacing.two + 2 },
  head: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  doing: { flexDirection: 'row', gap: Spacing.two, borderRadius: 10, padding: Spacing.two + 2 },
  icon: { marginTop: 3 },
  ideas: { gap: Spacing.two, paddingTop: Spacing.one },
});
