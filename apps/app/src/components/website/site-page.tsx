// The public page, drawn for the web: what a visitor would see at the person's handle. The Website
// tab shows it in a frame at desktop or phone width. Everything on it comes from `PublicPage`; text
// is shown as text, never as markup.
import '@/components/resume/resume.css';
import './website.css';

import { useWidth } from '@/components/resume/parts';
import { showDate } from '@/data/resume-doc';
import { KIND, type Kind } from '@/data/sample';

import type { PublicPage, PublicProject } from './site';

const when = (start: string, end: string) => (start ? `${showDate(start, 'year')} to ${end ? showDate(end, 'year') : 'now'}` : '');
const day = (date: string) => { const d = new Date(`${date}T00:00:00`); return Number.isNaN(d.getTime()) ? date : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }); };

function Project({ p, card }: { p: PublicProject; card?: boolean }) {
  return (
    <li className={card ? 'ws-card' : undefined}>
      <h3>{p.name}</h3>
      {p.about && <p>{p.about}</p>}
      {p.tech.length > 0 && <ul className="ws-tech">{p.tech.map((t) => <li key={t}>{t}</li>)}</ul>}
      {p.links.map((l) => <span key={l} className="ws-link">{l}</span>)}
    </li>
  );
}

export function SitePage({ page }: { page: PublicPage }) {
  const nav = [page.experience.length && 'Work', page.projects.length && 'Projects', page.skills.length && 'Skills', page.entries.length && 'Log'].filter(Boolean) as string[];
  const bare = !page.about && !page.experience.length && !page.projects.length && !page.skills.length && !page.entries.length;
  return (
    <div className={`ws ws-t-${page.theme}`}>
      <div className="ws-top">
        <nav className="ws-wrap ws-nav" aria-label="On this page"><b>{page.name || 'Your name'}</b><ul>{nav.map((n) => <li key={n}>{n}</li>)}</ul></nav>
        <header className="ws-wrap ws-hero">
          {page.place && <p className="ws-kicker">{page.place}</p>}
          <h1>{page.name || 'Your name'}</h1>
          {page.headline && <p className="ws-lead">{page.headline}</p>}
          {page.links.length > 0 && <ul className="ws-links">{page.links.map((l) => <li key={l}>{l.replace(/^https?:\/\//, '')}</li>)}</ul>}
        </header>
      </div>
      <div className="ws-wrap">
        {bare && <p className="ws-empty">Nothing else is shown yet. Switch a section on to see it here.</p>}
        {page.about && <section className="ws-sec"><h2>About</h2><div className="ws-sec-body"><p className="ws-about">{page.about}</p></div></section>}
        {page.experience.length > 0 && (
          <section className="ws-sec">
            <h2>Work</h2>
            <div className="ws-sec-body">
              {page.experience.map((j, i) => (
                <article key={i} className="ws-job">
                  <span className="ws-when">{when(j.start, j.end)}</span>
                  <h3>{[j.role, j.company].filter(Boolean).join(', ')}</h3>
                  <p className="ws-meta">{[j.industry, j.place].filter(Boolean).join(' · ')}</p>
                  {j.projects.length > 0 && <ul className="ws-under">{j.projects.map((p, n) => <Project key={n} p={p} />)}</ul>}
                </article>
              ))}
            </div>
          </section>
        )}
        {page.projects.length > 0 && <section className="ws-sec"><h2>Projects</h2><div className="ws-sec-body"><ul className="ws-cards">{page.projects.map((p, n) => <Project key={n} p={p} card />)}</ul></div></section>}
        {page.skills.length > 0 && <section className="ws-sec"><h2>Skills</h2><div className="ws-sec-body"><ul className="ws-skills">{page.skills.map((k) => <li key={k.name}>{k.name}{k.level && <small>{k.level}</small>}</li>)}</ul></div></section>}
        {page.entries.length > 0 && (
          <section className="ws-sec">
            <h2>From the work log</h2>
            <div className="ws-sec-body">
              <ul className="ws-log">
                {page.entries.map((e, i) => (
                  <li key={i}>
                    <time>{day(e.date)}</time>
                    <div><p>{e.text}</p><small><b>{KIND[e.kind as Kind]?.label ?? e.kind}</b>{e.project && <span>{e.project}</span>}{e.tags.slice(0, 4).map((t) => <span key={t}>#{t}</span>)}</small></div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        )}
        <footer className="ws-foot"><span>{page.name}</span><span>Made from a real work log, with Flexmywork.</span></footer>
      </div>
    </div>
  );
}

const SIZES = { desktop: { w: 1180, h: 760 }, phone: { w: 390, h: 760 } } as const;
/** The page inside a browser window or a phone, scaled to fit the room it is given. */
export function SitePreview({ page, device, address, published }: { page: PublicPage; device: 'desktop' | 'phone'; address: string; published: boolean }) {
  const [ref, room] = useWidth<HTMLDivElement>();
  const size = SIZES[device];
  const scale = room > 0 ? Math.min(1, (room - (device === 'phone' ? 18 : 2)) / size.w) : 0.6;
  return (
    <div ref={ref} style={{ width: '100%' }}>
      <div className={`ws-frame${device === 'phone' ? ' is-phone' : ''}`} style={{ width: size.w * scale + (device === 'phone' ? 18 : 2) }}>
        <div className="ws-chrome">
          {device === 'desktop' && <span className="ws-dots" aria-hidden><i /><i /><i /></span>}
          <span className="ws-url">{address}</span>
          {device === 'desktop' && <span className="ws-state">{published ? 'Live' : 'Preview'}</span>}
        </div>
        <div className="ws-view" style={{ height: size.h * scale }}>
          <div className="ws-scroll" tabIndex={0} aria-label="Preview of your page" style={{ width: size.w, height: size.h, transform: `scale(${scale})` }}><SitePage page={page} /></div>
        </div>
      </div>
    </div>
  );
}
