// The Tailor panel: one job, saved or pasted, held against the resume. What it asks for that is on the
// page, what the log could back up, and what is not there. Lines are added by a press, in the person's own
// words, or in the ones we suggest when they ask for that (suggest.tsx); a skill is added only when they say they have it. The version is kept under the job's name.
import { useEffect, useMemo, useState } from 'react';

import { Icon } from '@/components/icon';
import { live, type Job } from '@/data/live';
import { matchJob, placesOf, type Term } from '@/data/resume-advice';
import { bullet, fromEntry, section, versionFor, type Doc, type ForJob, type Sel, type Source } from '@/data/resume-doc';
import { closedTo } from '@/data/resume-fit';
import { OPENINGS } from '@/data/sample';
import { messageOf } from '@/lib/api';

import { FitToJob } from './suggest';
import { EntryLine } from './log-panel';
import { Btn, Part } from './parts';
import { homeFor } from './related';

type Change = (fn: (doc: Doc) => void, key?: string) => void;

export function TailorPanel({ doc, source, isLive, change, add, goTo, drag }: { doc: Doc; source: Source; isLive: boolean; change: Change; add: (doc: Doc) => void; goTo: (sel: Sel) => void; /** The page is beside it, so an entry can be dragged there. */ drag?: boolean }) {
  const [job, setJob] = useState<ForJob | null>(doc.job ?? null);
  if (!job) return <PickJob isLive={isLive} pick={setJob} />;
  return <Against doc={doc} source={source} job={job} change={change} goTo={goTo} drag={drag} other={() => setJob(null)} own={doc.job?.title === job.title && doc.job?.company === job.company} make={() => add(versionFor(doc, job))} />;
}

function PickJob({ isLive, pick }: { isLive: boolean; pick: (j: ForJob) => void }) {
  const [jobs, setJobs] = useState<Job[] | null>(null), [failed, setFailed] = useState(''), [busy, setBusy] = useState('');
  const [text, setText] = useState(''), [title, setTitle] = useState(''), [company, setCompany] = useState('');
  useEffect(() => {
    if (!isLive) return;
    let gone = false;
    live.jobs().then((all) => { if (!gone) setJobs(all); }, (e) => { if (!gone) { setFailed(messageOf(e)); setJobs([]); } });
    return () => { gone = true; };
  }, [isLive]);
  const choose = async (j: Job) => {
    setBusy(j.id); setFailed('');
    try { const whole = j.hasText && !j.text ? await live.job(j.id) : j; pick({ id: j.id, title: j.title, company: j.company, text: [whole.text ?? '', ...whole.requirements].join('\n'), asks: whole.requirements }); }
    catch (e) { setFailed(messageOf(e)); }
    setBusy('');
  };
  const rows = isLive ? (jobs ?? []).map((j) => ({ key: j.id, title: j.title, company: j.company, go: () => choose(j) })) : OPENINGS.map((o) => ({ key: o.title + o.company, title: o.title, company: o.company, go: () => pick({ title: o.title, company: o.company, text: o.asks.join('\n'), asks: o.asks }) }));
  return (
    <>
      <Part title="Your saved jobs" note="Pick the job you are applying for. We hold its words against your resume.">
        {isLive && jobs === null && <p className="ed-note">Reading your jobs.</p>}
        {rows.map((r) => <button type="button" className="ed-job" key={r.key} disabled={!!busy} onClick={r.go}><b>{r.title}</b><span>{r.company}</span></button>)}
        {isLive && jobs?.length === 0 && !failed && <p className="ed-note">You have no saved jobs yet. Paste one below.</p>}
        {failed && <p className="ed-warn">{failed}</p>}
      </Part>
      <Part title="Or paste one" note="The text stays with this version of your resume.">
        <input className="ed-input" value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder="Job title" aria-label="Job title" />
        <input className="ed-input" value={company} onChange={(e) => setCompany(e.target.value.slice(0, 120))} placeholder="Company" aria-label="Company" />
        <textarea className="ed-input" rows={8} value={text} onChange={(e) => setText(e.target.value.slice(0, 12000))} placeholder="Paste the text of the job here" aria-label="Text of the job" />
        <Btn small main icon="crosshair" disabled={text.trim().length < 30} onPress={() => pick({ title: title.trim() || 'Pasted job', company: company.trim(), text })}>Compare</Btn>
      </Part>
    </>
  );
}

function Against({ doc, source, job, change, goTo, drag, other, own, make }: { goTo: (sel: Sel) => void; drag?: boolean; doc: Doc; source: Source; job: ForJob; change: Change; other: () => void; own: boolean; make: () => void }) {
  const m = useMemo(() => matchJob(job, doc, source.entries, source.skills), [job, doc, source]);
  const where = (id: string) => { const at = homeFor(doc, id, source), it = at && doc.sections.find((s) => s.id === at.sec)?.items.find((i) => i.id === at.item); return { at, name: it ? it.org || it.title : '' }; };
  const support = [...new Map(m.support.flatMap((t) => t.entries).map((e) => [e.id, e])).values()];
  const skill = (t: Term) => change((d) => { let s = d.sections.find((x) => x.kind === 'skills' && !x.hidden); if (!s) { s = section('skills'); d.sections.push(s); } s.bullets = s.bullets.filter((b) => b.text.trim() || b.label); if (s.variant === 'groups' && s.bullets.length) s.bullets[s.bullets.length - 1].text += `, ${t.term}`; else s.bullets.push(bullet(t.term)); });
  const said = (list: Term[]) => { const a = list.filter((t) => t.asked), b = list.filter((t) => !t.asked); return [...a, ...b]; };
  return (
    <>
      <Part title={job.title || 'This job'} note={job.company} action={<button type="button" className="ed-link" onClick={other}>Another job</button>}>
        <div className="ed-meter" role="img" aria-label={`${m.covered.length} covered`}><i style={{ width: `${m.percent}%` }} /></div>
        <p className="ed-note">{m.covered.length} of {m.covered.length + m.support.length + m.missing.length} things it asks for are on your resume.</p>
        {own ? <p className="ed-note">This version is kept for this job.</p> : <Btn small main icon="copy" onPress={make}>Make a version for this job</Btn>}
      </Part>
      <FitToJob key={job.title + job.company} doc={doc} closed={closedTo(source)} job={job} entries={support} where={(id) => where(id).at ?? null} change={change} />
      {m.support.length > 0 && (
        <Part title="You could add" note="Your log or your skills speak of these.">
          {said(m.support).map((t) => { const s = t as (typeof m.support)[number]; return (
            <div className="ed-term" key={s.term}>
              <header><b>{s.term}</b>{(s.known || s.entries.length > 0) && <button type="button" className="ed-link" onClick={() => skill(s)}>Add to skills</button>}</header>
              {s.entries.map((e) => { const w = where(e.id); return <EntryLine key={e.id} e={e} on={false} drop={drag ? change : undefined} under={w.name && `goes to ${w.name}`} add={() => w.at && change((d) => { d.sections.find((x) => x.id === w.at!.sec)?.items.find((i) => i.id === w.at!.item)?.bullets.push(fromEntry(e)); })} />; })}
            </div>
          ); })}
        </Part>
      )}
      {m.missing.length > 0 && (
        <Part title="Not on your resume or in your log" note="Leave these out unless they are true. If you do have one, add it.">
          <div className="ed-chips">{said(m.missing).map((t) => <Btn small key={t.term} icon="plus" label={`I have ${t.term}, add it to my skills`} onPress={() => skill(t)}>{t.term}</Btn>)}</div>
        </Part>
      )}
      {m.covered.length > 0 && <Part title="On your resume" note="Press one to go to where it stands.">{said(m.covered).map((t) => <Stands key={t.term} term={t.term} doc={doc} goTo={goTo} />)}</Part>}
    </>
  );
}

/** Where a word of the job stands. One that is only named in a list is said so: a line that shows it is what gets believed. */
function Stands({ term, doc, goTo }: { term: string; doc: Doc; goTo: (sel: Sel) => void }) {
  const [n, setN] = useState(0), all = placesOf(doc, term), names = [...new Set(all.map((p) => p.name))], shown = all.some((p) => p.shown);
  return (
    <button type="button" className="ed-where" disabled={!all.length} onClick={() => { goTo(all[n % all.length].at); setN(n + 1); }}>
      <Icon name={shown ? 'check' : 'minus'} size={14} color={shown ? 'var(--ed-ok)' : 'var(--ed-soft)'} />
      <span><b>{term}</b><small>{!names.length ? 'In your words' : shown ? names.slice(0, 3).join(', ') + (names.length > 3 ? ` and ${names.length - 3} more` : '') : `Only named under ${names[0]}. A line that shows it says more.`}</small></span>
    </button>
  );
}
