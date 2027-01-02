// After the interview: how it went, written into the log as a private entry unless the person says otherwise.
import { useRouter } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Done, Field, Row, T, Toggle, Warn } from '@/components/ui';
import type { Prepare } from '@/data/more';
import { useStore } from '@/data/store';

import type { SaveNote } from './note';

export function After({ prep: p, onSave }: { prep: Prepare; onSave: SaveNote }) {
  const { add, error } = useStore(), router = useRouter();
  const [text, setText] = useState(''), [hidden, setHidden] = useState(true), [busy, setBusy] = useState(false), [problem, setProblem] = useState<string | null>(null);
  const save = async () => {
    setBusy(true); setProblem(null);
    const at = [p.job.title, p.job.company].filter(Boolean).join(', ');
    if (await add(`Interview for ${at}: ${text.trim()}`, 'learned', ['interview'], undefined, hidden)) { setProblem(await onSave('after', [p.after, text.trim()].filter(Boolean).join('\n').slice(0, 2000))); setText(''); }
    else setProblem(error ?? 'It was not saved. Try again.');
    setBusy(false);
  };
  return (
    <Card>
      <T tone="soft">Write it the same day. It is the best preparation for the next one.</T>
      {p.after !== '' && <><Done>In your log.</Done><T>{p.after}</T></>}
      <Field label={p.after ? 'Anything more' : 'How did it go?'} tall value={text} onChangeText={setText} maxLength={1500} placeholder="What they asked, what you answered well, what you would say next time" />
      <Toggle icon="lock" on={hidden} onChange={setHidden}>Personal: only you see this entry</Toggle>
      {problem && <Warn>{problem}</Warn>}
      <Row><Button icon="check" disabled={busy || !text.trim()} onPress={save}>{busy ? 'Saving' : 'Write it to my log'}</Button><Button quiet iconAfter="arrow-right" onPress={() => router.navigate('/jobs')}>Move the job on</Button></Row>
    </Card>
  );
}
