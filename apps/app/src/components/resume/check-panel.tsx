// How strong the resume is, by plain rules, and exactly what to put right. A press goes to the place on the page.
import { useState } from 'react';

import { Icon } from '@/components/icon';
import type { CheckItem, Strength } from '@/data/resume-advice';
import type { Doc, Sel } from '@/data/resume-doc';

import { Btn, Part } from './parts';
import { Reader } from './reader';

export function CheckPanel({ doc, strong, goTo }: { doc: Doc; strong: Strength; goTo: (sel: Sel) => void }) {
  const left = strong.checks.filter((c) => !c.ok).sort((a, b) => b.weight - a.weight), fine = strong.checks.filter((c) => c.ok), [reading, setReading] = useState(false);
  return (
    <>
      <Part>
        <div className="ed-score"><b>{strong.label}</b><span>{fine.length} of {strong.checks.length} are fine</span></div>
        <div className="ed-meter" role="img" aria-label={`${strong.score} of 100`}><i style={{ width: `${strong.score}%` }} /></div>
        {left.length === 0 && <p className="ed-note">Every check passes. Read it aloud once before you send it.</p>}
      </Part>
      <Part title="What a program reads" note="Applicant systems see only the words. Look at yours the way they do."><div><Btn small icon="cpu" onPress={() => setReading(true)}>Show me</Btn></div></Part>
      {reading && <Reader doc={doc} onClose={() => setReading(false)} />}
      {left.length > 0 && <Part title="To put right">{left.map((c) => <CheckRow key={c.id} c={c} goTo={goTo} />)}</Part>}
      {fine.length > 0 && <Part title="Fine already"><ul className="ed-fine">{fine.map((c) => <li key={c.id}><Icon name="check" size={14} color="#1fa59c" />{c.title}</li>)}</ul></Part>}
    </>
  );
}
function CheckRow({ c, goTo }: { c: CheckItem; goTo: (sel: Sel) => void }) {
  const [n, setN] = useState(0), at = c.at ?? [];
  return (
    <button type="button" className="ed-check" disabled={!at.length} onClick={() => { goTo(at[n % at.length]); setN(n + 1); }}>
      <i /><span><b>{c.title}</b><span>{c.how}</span></span>{at.length > 0 && <small>{at.length > 1 ? `Show ${(n % at.length) + 1} of ${at.length}` : 'Show'}</small>}
    </button>
  );
}
