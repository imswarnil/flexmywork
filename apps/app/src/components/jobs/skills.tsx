// What a job asks for against the log: what you can show, and what you cannot yet, with one press to put it on Upskill with
// this job as the reason.
import { useState } from 'react';
import { View } from 'react-native';

import { SkillIcon } from '@/components/skill-icon';
import { Pill, Row, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { useUpskill, type Reason } from '@/data/upskill';
import { lineOf } from '@/data/use-load';

export function JobSkills({ have, missing, reason, most = 6 }: { have: string[]; missing: string[]; reason: Reason; most?: number }) {
  const upskill = useUpskill();
  const [added, setAdded] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const learn = async (name: string) => {
    setProblem(null);
    try { await upskill.save({ name, reasons: [reason] }); setAdded((a) => [...a, name]); } catch (e) { setProblem(lineOf(e)); }
  };
  if (!have.length && !missing.length) return null;
  const cut = (list: string[]) => (all ? list : list.slice(0, most)), hidden = all ? 0 : Math.max(0, have.length - most) + Math.max(0, missing.length - most);
  return (
    <View style={{ gap: Spacing.two }}>
      {missing.length > 0 && <Row gap={6}>
        <T size="sm" tone="soft">Not in your log:</T>
        {cut(missing).map((n) => added.includes(n) ? <Pill key={n} icon="check">{n}, on Upskill</Pill> : <Pill key={n} icon="plus" label={`Put ${n} on Upskill`} onPress={() => learn(n)}>{n}</Pill>)}
      </Row>}
      {have.length > 0 && <Row gap={6}>
        <T size="sm" tone="soft">You can show:</T>
        {cut(have).map((n) => <Pill key={n} dot={Brand.teal} lead={<SkillIcon name={n} size={12} />}>{n}</Pill>)}
        {hidden > 0 && <Pill onPress={() => setAll(true)}>{hidden} more</Pill>}
      </Row>}
      {problem && <Warn>{problem}</Warn>}
    </View>
  );
}
