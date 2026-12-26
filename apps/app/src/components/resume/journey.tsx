// Starting a new resume: five short questions, one to a screen, each with an answer already picked. What it is
// for, one or two columns, how long, a template that fits (drawn with real words), and what to fill it with.
// Every step can be skipped, and Back goes back, here and in the browser. Nothing is made until the last one.
import './journey.css';

import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from 'react';

import { useRoom } from '@/components/frame/use-side';
import { Icon, type IconName } from '@/components/icon';
import type { ThemeId } from '@/data/resume-doc';
import { LENGTHS, PLANS, suited } from '@/data/resume-layout';
import { FIELDS, STAGES, themeOf } from '@/data/resume-templates';

import { STEPS, answer, begin, designOf, forget, isRich, madeFrom, paperOf, showWith, suggested, themeFor, useFresh, type Fill, type Fresh, type Step } from './fresh';
import { Btn, IconBtn, Thumb, useVars, useWidth } from './parts';
import { ColumnsPicture, LengthPicture } from './pictures';
import type { Resumes } from './use-resumes';

const ASK: Record<Step, [title: string, note: string]> = {
  about: ['What is this resume for?', 'We use it to show you the templates that fit. You can change everything later.'],
  columns: ['One column or two?', 'Many companies read resumes with a program first. It reads line by line, so one plain column is the safest.'],
  length: ['How long should it be?', 'We tell you when it runs over, and can make it tighter for you.'],
  template: ['Pick a template', 'The closest to your answers come first. Your words stay the same in all of them.'],
  fill: ['What should we fill it with?', 'We only ever use your own words. We never write lines for you.'],
};
const STAGE_SAYS: Record<string, string> = { start: 'School, first jobs, internships', middle: 'A few jobs, a clear direction', senior: 'Leading people or large work', change: 'Going into something new' };

/** One answer out of a few. Real radio buttons under the drawing, so the arrow keys work and it is read out as a choice. */
function Pick<V extends string | number>({ name, label, value, options, onChange, className = '' }: { name: string; label: string; value: V | null; options: { id: V; title: string; says?: string; good?: string; picture?: ReactNode; off?: boolean }[]; onChange: (v: V) => void; className?: string }) {
  return (
    <div className={`jo-pick ${className}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.id} className={o.off ? 'is-off' : undefined}>
          <input type="radio" name={name} checked={value === o.id} disabled={o.off} onChange={() => onChange(o.id)} />
          {o.picture}
          <span><b>{o.title}</b>{o.says && <small>{o.says}</small>}{o.good && <em><Icon name="check" size={12} color="currentColor" />{o.good}</em>}</span>
        </label>
      ))}
    </div>
  );
}

export function Journey({ r, step, go, home, open, importOne }: { r: Resumes; step: Step; go: (step: Step, back?: boolean) => void; home: () => void; open: (id: string) => void; importOne: () => void }) {
  const vars = useVars(), f = useFresh(), at = STEPS.findIndex((s) => s.id === step), first = at === 0, last = at === STEPS.length - 1, [title, note] = ASK[step];
  const head = useRef<HTMLHeadingElement>(null), body = useRef<HTMLDivElement>(null), rich = isRich(r.source), defaults = suggested(r.source);
  useRoom();
  // Nothing begun, or already made (the browser's Back after the last step): there is nothing to go on with.
  const begun = useEffectEvent(() => { if (f.stage) return; if (first) begin(r.source); else home(); });
  useEffect(() => { begun(); }, [step]);
  useEffect(() => { body.current?.scrollTo({ top: 0 }); head.current?.focus({ preventScroll: true }); }, [step]);
  const fill: Fill = f.fill ?? (rich ? 'log' : 'empty');
  const finish = (how: Fill) => {
    if (how === 'upload') { answer({ fill: how, away: true }); importOne(); return; }
    const doc = madeFrom({ ...f, fill: how }, r.source, paperOf(r));
    r.store.add(doc); forget(); open(doc.id);
  };
  const next = () => { if (last) finish(fill); else go(STEPS[at + 1].id); };
  // Skipping a question takes the answer we would give, not one picked a moment ago.
  const skip = () => {
    if (step === 'about') answer({ field: null, stage: defaults.stage, theme: null });
    else if (step === 'columns') answer({ columns: defaults.columns, theme: null });
    else if (step === 'length') answer({ pages: suggested(r.source).pages, theme: null });
    else if (step === 'template') answer({ theme: null });
    else { finish('empty'); return; }
    go(STEPS[at + 1].id);
  };
  return (
    <div className="ed jo" style={vars}>
      <header className="jo-top">
        <b>New resume</b>
        <ol aria-label="Steps">{STEPS.map((s, n) => <li key={s.id} className={n < at ? 'is-done' : n === at ? 'is-now' : undefined} aria-current={n === at ? 'step' : undefined}><button type="button" disabled={n >= at} onClick={() => go(s.id, true)}>{s.label}</button></li>)}</ol>
        <span className="jo-count">Step {at + 1} of {STEPS.length}</span>
        <IconBtn icon="x" label="Leave without making one" onPress={home} />
      </header>
      <div className="jo-body" ref={body}>
        <div className={`jo-in is-${step}`} key={step}>
          <h1 ref={head} tabIndex={-1}>{title}</h1>
          <p className="jo-lede">{note}</p>
          {step === 'about' && <>
            <h2>The kind of work</h2>
            <Pick name="field" className="is-chips" label="The kind of work" value={f.field ?? 'any'} options={[{ id: 'any', title: 'Any kind' }, ...FIELDS.map((x) => ({ id: x.id as string, title: x.label }))]} onChange={(v) => answer({ field: FIELDS.find((x) => x.id === v)?.id ?? null, theme: null })} />
            <h2>Where you are in it</h2>
            <Pick name="stage" className="is-cards" label="Where you are in your work" value={f.stage} options={STAGES.map((s) => ({ id: s.id, title: s.label, says: STAGE_SAYS[s.id] }))} onChange={(stage) => answer({ stage, theme: null, pages: stage === 'senior' ? 2 : 1 })} />
          </>}
          {step === 'columns' && <Pick name="columns" className="is-pictures" label="Columns" value={f.columns} options={PLANS.map((p) => ({ id: p.id, title: p.label, says: p.says, good: p.plain ? 'Reads best in applicant systems' : undefined, picture: <ColumnsPicture plan={p.id} /> }))} onChange={(columns) => answer({ columns, theme: null })} />}
          {step === 'length' && <Pick name="pages" className="is-pictures is-three" label="Length" value={f.pages} options={LENGTHS.map((l) => ({ id: l.id, title: l.label, says: l.says, picture: <LengthPicture pages={l.id} /> }))} onChange={(pages) => answer({ pages, theme: null })} />}
          {step === 'template' && <Templates r={r} f={f} />}
          {step === 'fill' && <FillWith r={r} f={f} fill={fill} rich={rich} change={() => go('template', true)} />}
        </div>
      </div>
      <footer className="jo-foot">
        <div>
          <Btn icon="arrow-left" onPress={() => (first ? home() : go(STEPS[at - 1].id, true))}>Back</Btn>
          <i className="ed-push" />
          <button type="button" className="ed-link" onClick={skip}>{last ? 'Start empty' : 'Skip this'}</button>
          <Btn main after={last ? undefined : 'arrow-right'} onPress={next}>{last ? (fill === 'upload' ? 'Bring in my resume' : 'Make my resume') : 'Next'}</Btn>
        </div>
      </footer>
    </div>
  );
}

const Facts = ({ id, f }: { id: ThemeId; f: Fresh }) => { const t = themeOf(id); return t.plain && f.columns === 'one' ? <em><Icon name="check" size={12} color="currentColor" />Reads best in applicant systems</em> : null; };

function Templates({ r, f }: { r: Resumes; f: Fresh }) {
  const { live, source } = r, [every, setEvery] = useState(false), [box, width] = useWidth<HTMLDivElement>(), paper = paperOf(r), { own, docFor } = useMemo(() => showWith(live, source, paper), [live, source, paper]);
  const { all, best } = useMemo(() => suited(f), [f]), on = themeFor(f), shown = every || all.findIndex((x) => x.t.id === on) >= best ? all : all.slice(0, best);
  const draw = (id: ThemeId) => ({ doc: docFor(id), design: designOf(f, id, paper) });
  const wide = width >= 940, t = themeOf(on);
  return (
    <div className={`jo-templates${wide ? ' is-wide' : ''}`} ref={box}>
      <div>
        <div className="jo-gallery" role="radiogroup" aria-label="Templates">
          {shown.map(({ t: x }) => (
            <label key={x.id}>
              <input type="radio" name="theme" checked={on === x.id} onChange={() => answer({ theme: x.id })} aria-label={`${x.name}. ${x.forWhom}`} />
              <span className="jo-page"><Thumb {...draw(x.id)} /></span>
              <b>{x.name}</b><small>{x.forWhom}</small><Facts id={x.id} f={f} />
            </label>
          ))}
        </div>
        <p className="ed-note">{own ? 'Shown with your own work.' : 'Shown with made-up people.'}{f.columns !== 'one' && ' All of them are set in the columns you picked.'} {!every && shown.length < all.length && <button type="button" className="ed-link" onClick={() => setEvery(true)}>Show all twelve</button>}</p>
      </div>
      {wide && <aside aria-label={`${t.name}, larger`}><Thumb key={on} {...draw(on)} /><b>{t.name}</b><p>{t.says}</p></aside>}
    </div>
  );
}

function FillWith({ r, f, fill, rich, change }: { r: Resumes; f: Fresh; fill: Fill; rich: boolean; change: () => void }) {
  const { live, source } = r, id = themeFor(f), t = themeOf(id), paper = paperOf(r), jobs = source.companies.length, notes = source.entries.length;
  const doc = useMemo(() => madeFrom({ ...f, fill }, source, paper), [f, fill, source, paper]), sample = useMemo(() => showWith(live, source, paper).docFor(id), [live, source, paper, id]);
  const ways: { id: Fill; icon: IconName; title: string; says: string; off?: boolean }[] = [
    { id: 'log', icon: 'edit-3', title: 'My work log', off: !rich, says: rich ? `Your ${jobs === 1 ? 'job' : `${jobs} jobs`} and ${notes === 1 ? 'the one entry' : `the best of your ${notes} entries`}, word for word.` : 'There is not enough in it yet. Add a job and an entry first.' },
    { id: 'upload', icon: 'upload', title: 'A resume I have', says: 'You check what we read from it, then come back here. We keep your answers.' },
    { id: 'empty', icon: 'file', title: 'Nothing, start empty', says: 'The usual sections with short prompts. The prompts never print.' },
  ];
  return (
    <div className="jo-fill">
      <Pick name="fill" className="is-rows" label="What to fill it with" value={fill} options={ways.map((w) => ({ id: w.id, title: w.title, says: w.says, off: w.off, picture: <i><Icon name={w.icon} size={18} /></i> }))} onChange={(v) => answer({ fill: v })} />
      <aside>
        <Thumb doc={fill === 'log' ? doc : sample} design={designOf(f, id, paper)} />
        <div><b>{t.name}</b><small>{PLANS.find((p) => p.id === f.columns)!.label}. {LENGTHS.find((l) => l.id === f.pages)!.label}.</small>{fill !== 'log' && <small>{fill === 'empty' ? 'Shown filled in. Yours starts empty.' : 'Shown with other words. Yours go in after.'}</small>}<button type="button" className="ed-link" onClick={change}>Change template</button></div>
      </aside>
    </div>
  );
}
