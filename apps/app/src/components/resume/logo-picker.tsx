// The logo beside a skill: found by its name, picked by hand from the ones we have, or none.
import { useState } from 'react';

import { Popover } from '@/components/popover';
import type { Bullet } from '@/data/resume-doc';
import { logos } from '@/data/skill-list';

import { skillLogo } from './marks';
import { rectOf, type Spot } from './parts';

export function LogoPicker({ b, set }: { b: Bullet; /** A logo's file name, "" for none, or nothing to find it by the name. */ set: (logo: string | undefined) => void }) {
  const [at, setAt] = useState<Spot | null>(null), src = skillLogo(b.text, b.logo), name = b.text || 'this skill';
  return (
    <>
      <button type="button" className="ol-logo" title="Change the logo" aria-label={`Logo of ${name}`} aria-expanded={!!at} onClick={(e) => setAt(rectOf(e.currentTarget))}>{src ? <img src={src} alt="" /> : <i />}</button>
      <Popover at={at} onClose={() => setAt(null)} width={260}>{at && <Choices now={b.logo} pick={(l) => { set(l); setAt(null); }} />}</Popover>
    </>
  );
}
function Choices({ now, pick }: { now?: string; pick: (logo: string | undefined) => void }) {
  const [q, setQ] = useState(''), find = q.trim().toLowerCase(), all = logos();
  const shown = (find ? [...all.filter((l) => l.name.toLowerCase().startsWith(find)), ...all.filter((l) => !l.name.toLowerCase().startsWith(find) && l.name.toLowerCase().includes(find))] : []).slice(0, 30);
  return (
    <div className="ol-pick">
      <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a logo" aria-label="Find a logo by name" />
      <div className="ol-pick-do"><button type="button" aria-pressed={now === undefined} onClick={() => pick(undefined)}>By its name</button><button type="button" aria-pressed={now === ''} onClick={() => pick('')}>No logo</button></div>
      <div className="ol-pick-all">{shown.map((l) => <button type="button" key={l.slug} title={l.name} aria-label={l.name} aria-pressed={now === l.slug} onClick={() => pick(l.slug)}><img src={`/skills/${l.slug}.svg`} alt="" /></button>)}</div>
      {!!find && !shown.length && <p>We have no logo by that name.</p>}
    </div>
  );
}
