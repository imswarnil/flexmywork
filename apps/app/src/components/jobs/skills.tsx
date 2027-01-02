// What a job asks for against the log: what you can show, and what you cannot yet, with one press to say that you want to learn it.
// It then stands on the Skills page among the ones you are learning, where the log is watched for it.
import { useState } from 'react';
import { View } from 'react-native';

import { SkillIcon } from '@/components/skill-icon';
import { Pill, Row, T, Warn } from '@/components/ui';
import { isOpen } from '@/constants/tabs';
import { Brand, Spacing } from '@/constants/theme';
import { useUpskill, type Reason } from '@/data/upskill';
import { lineOf } from '@/data/use-load';
import { useWork } from '@/data/work';

/** Puts a skill among those the person is learning. Answers null, or a line that says why it did not work. */
export function useLearn() {
  const upskill = useUpskill(), { skills, saveSkill } = useWork();
  return async (name: string, reasons: Reason[]): Promise<string | null> => {
    if (isOpen('/learn')) try { await upskill.save({ name, reasons }); return null; } catch (e) { return lineOf(e); }
    const had = skills.find((s) => s.name.toLowerCase() === name.toLowerCase());
    return had ? null : saveSkill({ name, wantToLearn: true });
  };
}

export function JobSkills({ have, missing, reason, most = 6 }: { have: string[]; missing: string[]; reason: Reason; most?: number }) {
  const learn = useLearn(), { skills } = useWork();
  const [added, setAdded] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const start = async (name: string) => { const said = await learn(name, [reason]); setProblem(said); if (!said) setAdded((a) => [...a, name]); };
  const learning = (name: string) => added.includes(name) || skills.some((s) => s.wantToLearn && s.name.toLowerCase() === name.toLowerCase());
  if (!have.length && !missing.length) return null;
  const cut = (list: string[]) => (all ? list : list.slice(0, most)), hidden = all ? 0 : Math.max(0, have.length - most) + Math.max(0, missing.length - most);
  return (
    <View style={{ gap: Spacing.two }}>
      {have.length > 0 && <Row gap={6}>
        <T size="sm" tone="soft">You can show:</T>
        {cut(have).map((n) => <Pill key={n} dot={Brand.teal} lead={<SkillIcon name={n} size={12} />}>{n}</Pill>)}
      </Row>}
      {missing.length > 0 && <Row gap={6}>
        <T size="sm" tone="soft">Not in your log:</T>
        {cut(missing).map((n) => learning(n) ? <Pill key={n} icon="check">{n}, learning</Pill> : <Pill key={n} icon="plus" label={`I want to learn ${n}`} onPress={() => start(n)}>{n}</Pill>)}
      </Row>}
      {hidden > 0 && <Row><Pill onPress={() => setAll(true)}>{hidden} more</Pill></Row>}
      {problem && <Warn>{problem}</Warn>}
    </View>
  );
}
