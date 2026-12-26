// Colours and letters over a theme. Whatever is chosen, the page keeps its words readable: a colour that is too close
// to its ground is moved until it reads (public/p/design.js), and we say so here.
import { useState } from 'react';

import { Select } from '@/components/picker';
import { Card, Label, Pill, Row, Segmented, T, Warn } from '@/components/ui';

import { ColourField } from './colour-field';
import { CHOICES, hardToRead, put, putColour, say, type Colours } from './design';
import { ACCENT_COLOR, SITE_ACCENTS } from './site';
import { swatch } from './themes';
import type { SiteDesk } from './use-site';

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const SIDES = ['Light', 'Dark'] as const;
const options = (names: readonly string[]) => names.map((id) => ({ id, label: say(id) }));

/** A few choices in a row. The first is what happens by itself. */
export function Choice({ label, names, value, onChange }: { label: string; names: readonly string[]; value?: string; onChange: (name: string) => void }) {
  return (<><Label>{label}</Label><Row>{names.map((n) => <Pill key={n} label={`${label}: ${say(n)}`} selected={(value ?? names[0]) === n} onPress={() => onChange(n)}>{say(n)}</Pill>)}</Row></>);
}

export function StyleRoom({ desk }: { desk: SiteDesk }) {
  const { site, change } = desk, { design } = site;
  const [side, setSide] = useState<(typeof SIDES)[number]>('Light');
  const key = side === 'Dark' ? 'dark' as const : 'colours' as const, own: Colours = design[key] ?? {}, [ground, ink, accent] = swatch(site.theme, design.variation);
  const set = (next: (d: typeof design) => typeof design) => change((s) => ({ ...s, design: next(s.design) }));
  const colour = (name: keyof Colours) => (value: string) => change((s) => ({ ...s, ...(name === 'accent' && key === 'colours' ? { accent: 'theme' as const } : {}), design: putColour(s.design, key, name, value) }));
  // the older, single font of a page is the same as choosing it for both
  const old = site.font === 'theme' ? undefined : site.font;
  const letters = (name: 'headings' | 'text') => (value: string) => change((s) => {
    const both = s.font === 'theme' ? s.design : { ...s.design, headings: s.design.headings ?? s.font, text: s.design.text ?? s.font };
    return { ...s, font: 'theme', design: put(both, name, value) };
  });
  const hard = hardToRead(site, key);
  return (
    <>
      <Card>
        <Label>Colours</Label>
        <Segmented options={SIDES} value={side} onChange={setSide} />
        <T size="xs" tone="soft">{side === 'Light' ? 'For readers whose screen is light, and for a page that is always one way.' : 'For readers whose screen is dark. What you leave empty follows the theme.'}</T>
        {side === 'Light' && <Row>{SITE_ACCENTS.map((id) => <Pill key={id} label={`Accent: ${id === 'theme' ? 'from the theme' : id}`} dot={id === 'theme' ? accent : ACCENT_COLOR[id]} selected={site.accent === id && !own.accent} onPress={() => change((s) => ({ ...s, accent: id, design: putColour(s.design, 'colours', 'accent', '') }))}>{id === 'theme' ? 'From the theme' : cap(id)}</Pill>)}</Row>}
        <ColourField key={`a${key}`} label="Accent" value={own.accent ?? ''} base={site.accent === 'theme' || key === 'dark' ? accent : ACCENT_COLOR[site.accent]} onChange={colour('accent')} />
        <ColourField key={`b${key}`} label="Background" value={own.background ?? ''} base={key === 'dark' ? '#14161a' : ground} onChange={colour('background')} />
        <ColourField key={`t${key}`} label="Text" value={own.text ?? ''} base={key === 'dark' ? '#f2f2ee' : ink} onChange={colour('text')} />
        {hard !== null && <Warn>{`This text is hard to read on that background (${hard.toFixed(1)} to 1, and it takes 4.5). On your page we change it until it reads.`}</Warn>}
        <Choice label="Light or dark" names={CHOICES.mode} value={design.mode} onChange={(v) => set((d) => put(d, 'mode', v))} />
      </Card>
      <Card>
        <Select label="Letters of names and titles" value={design.headings ?? old ?? 'theme'} options={options(CHOICES.headings)} onChange={letters('headings')} />
        <Select label="Letters of the text" value={design.text ?? old ?? 'theme'} options={options(CHOICES.text)} onChange={letters('text')} />
        <Choice label="Size" names={CHOICES.size} value={design.size} onChange={(v) => set((d) => put(d, 'size', v))} />
        <Choice label="Corners" names={CHOICES.corners} value={design.corners} onChange={(v) => set((d) => put(d, 'corners', v))} />
      </Card>
    </>
  );
}
