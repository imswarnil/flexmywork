// Skills that the words of an entry name. They are looked for here, in the browser, while the person writes, and go on the entry
// only when they say yes. What was not answered before saving is asked once more about the saved entry.
import { useEffect, useMemo, useState } from 'react';

import { Flexa } from '@/components/flexa';
import { SkillIcon } from '@/components/skill-icon';
import { Button, Pill, Row, T } from '@/components/ui';
import { skillsIn } from '../../../../../services/app/src/propose.mjs';

const same = (a: string) => (b: string) => a.toLowerCase() === b.toLowerCase();
/** What the words name and the entry does not have yet, a moment after the last key. */
export function useNoticed(text: string, own: string[], chosen: string[]) {
  const key = own.join('\n'), read = useMemo(() => skillsIn(key ? key.split('\n') : []), [key]);
  const [found, setFound] = useState<string[]>([]), [no, setNo] = useState<string[]>([]);
  useEffect(() => { const t = setTimeout(() => setFound(text.length < 3 ? [] : read(text).slice(0, 10)), 450); return () => clearTimeout(t); }, [text, read]);
  return { names: found.filter((n) => !chosen.some(same(n)) && !no.some(same(n))).slice(0, 5), refuse: (names: string[]) => setNo((all) => [...all, ...names]), clear: () => { setFound([]); setNo([]); } };
}

export function Noticed({ names, says, iconOf, onAdd, onNo }: { names: string[]; says: string; iconOf: (name: string) => string | undefined; onAdd: (names: string[]) => void; onNo: () => void }) {
  if (!names.length) return null;
  return (
    <Row gap={6} accessibilityLabel={says} accessibilityLiveRegion="polite">
      <Flexa still size={17} /><T size="sm" tone="soft">{says}</T>
      {names.map((n) => <Pill key={n} label={`Add ${n}`} lead={<SkillIcon name={n} icon={iconOf(n)} size={13} />} onPress={() => onAdd([n])}>{n}</Pill>)}
      {names.length > 1 && <Button quiet icon="check" onPress={() => onAdd(names)}>Add all</Button>}
      <Button quiet icon="x" label="No, leave these skills out" onPress={onNo} />
    </Row>
  );
}
