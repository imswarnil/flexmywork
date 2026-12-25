// The public page at flexmywork.com/<handle>, drawn as a one-page personal site. The person picks a
// theme, a hero and which sections show, in what order. Private entries and contact details never
// appear here. The pictures are drawn, since sample data has no uploads.
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';

import { Fonts } from '@/constants/theme';
import { PERSON, PROJECT_INFO, RESUME_SKILLS, SITE, WORK } from '@/data/sample';

type Face = 'sans' | 'serif' | 'mono' | 'rounded';
export type SiteTheme = { id: string; note: string; bg: string; card: string; text: string; soft: string; line: string; accent: string; on: string; head: Face; body: Face; radius: number; border: number; caps: boolean };
export const SITE_THEMES: SiteTheme[] = [
  { id: 'Paper', note: 'Warm and light', bg: '#f6f4ee', card: '#fffdf8', text: '#14161a', soft: '#5d616b', line: '#dedad0', accent: '#ff5a1f', on: '#ffffff', head: 'sans', body: 'sans', radius: 18, border: 1, caps: false },
  { id: 'Ink', note: 'Dark, yellow accent', bg: '#14161a', card: '#1f2228', text: '#f6f4ee', soft: '#a9adb6', line: '#2c3038', accent: '#f2b705', on: '#14161a', head: 'sans', body: 'sans', radius: 18, border: 1, caps: false },
  { id: 'Editorial', note: 'White, serif, sharp', bg: '#ffffff', card: '#ffffff', text: '#111111', soft: '#666666', line: '#111111', accent: '#b5461c', on: '#ffffff', head: 'serif', body: 'serif', radius: 0, border: 1, caps: true },
  { id: 'Terminal', note: 'Dark green, typewriter', bg: '#0c1410', card: '#111c17', text: '#d7f5e6', soft: '#7fae98', line: '#1f3329', accent: '#3ddc97', on: '#0c1410', head: 'mono', body: 'mono', radius: 4, border: 1, caps: true },
  { id: 'Sunrise', note: 'Playful, bold outlines', bg: '#fff1e6', card: '#ffffff', text: '#2b1608', soft: '#8a5a3c', line: '#2b1608', accent: '#ff5a1f', on: '#ffffff', head: 'rounded', body: 'rounded', radius: 22, border: 2, caps: false },
  { id: 'Ocean', note: 'Deep blue, teal accent', bg: '#0e1f3a', card: '#152a4c', text: '#eaf2ff', soft: '#9db4d6', line: '#24406e', accent: '#35d0c5', on: '#0e1f3a', head: 'sans', body: 'sans', radius: 14, border: 1, caps: false },
];
export const HEROES = ['Big name', 'Split with picture', 'One line', 'Card with stats'] as const;
export type Hero = (typeof HEROES)[number];
export const SITE_SECTIONS = ['About', 'Work experience', 'Projects', 'Skills', 'Certifications', 'Side projects', 'Contact button'] as const;
export type SiteSection = (typeof SITE_SECTIONS)[number];

const face = (f: Face) => Fonts?.[f];
const jobs = WORK.filter((w) => w.role);
const projects = PROJECT_INFO.filter((p) => p.type === 'Company project').slice(0, 6);

/** A drawn picture for a project: a small chart, different for each card. */
function Cover({ n, t }: { n: number; t: SiteTheme }) {
  const kind = n % 4;
  return (
    <View style={[styles.cover, { backgroundColor: `${t.accent}26`, borderBottomWidth: t.border, borderColor: t.line }]}>
      {kind === 0 && <View style={styles.bars}>{[34, 52, 28, 64, 46, 72].map((h, i) => <View key={i} style={{ width: 14, height: h, borderRadius: 3, backgroundColor: i === 5 ? t.accent : `${t.accent}77` }} />)}</View>}
      {kind === 1 && <View style={styles.funnel}>{[150, 118, 86, 54].map((w, i) => <View key={i} style={{ width: w, height: 13, borderRadius: 4, backgroundColor: i === 3 ? t.accent : `${t.accent}77` }} />)}</View>}
      {kind === 2 && <View style={styles.tiles}>{[0, 1, 2].map((i) => <View key={i} style={[styles.tile, { backgroundColor: t.card, borderColor: `${t.accent}77` }]}><View style={{ width: 22, height: 6, borderRadius: 3, backgroundColor: t.accent }} /><View style={{ width: 34, height: 4, borderRadius: 2, backgroundColor: `${t.accent}66` }} /></View>)}</View>}
      {kind === 3 && <View style={styles.ringRow}><View style={[styles.ring, { borderColor: `${t.accent}66`, borderTopColor: t.accent, borderRightColor: t.accent }]} /><View style={styles.legend}>{[46, 62, 34].map((w, i) => <View key={i} style={{ width: w, height: 6, borderRadius: 3, backgroundColor: i === 0 ? t.accent : `${t.accent}66` }} />)}</View></View>}
    </View>
  );
}

/** The picture in the hero: initials on a block of colour. A photo goes here in the real page. */
function Portrait({ t, size }: { t: SiteTheme; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: t.radius * 1.4, backgroundColor: t.accent, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: t.border, borderColor: t.line }}>
      <View style={{ position: 'absolute', width: size * 0.9, height: size * 0.9, borderRadius: size, right: -size * 0.3, top: -size * 0.3, backgroundColor: 'rgba(255,255,255,0.18)' }} />
      <View style={{ position: 'absolute', width: size * 0.5, height: size * 0.5, borderRadius: size, left: -size * 0.15, bottom: -size * 0.15, backgroundColor: 'rgba(0,0,0,0.12)' }} />
      <Text style={{ fontFamily: face(t.head), fontSize: size * 0.36, fontWeight: '700', color: t.on, letterSpacing: -1 }}>{PERSON.initials}</Text>
    </View>
  );
}

export function PortfolioSite({ theme: t, hero, sections, phone, handle }: { theme: SiteTheme; hero: Hero; sections: SiteSection[]; phone: boolean; handle: string }) {
  const tx = (size: number, more: TextStyle = {}): TextStyle => ({ fontFamily: face(t.body), fontSize: size, lineHeight: Math.round(size * 1.5), color: t.text, ...more });
  const hd = (size: number, more: TextStyle = {}): TextStyle => ({ fontFamily: face(t.head), fontSize: size, lineHeight: Math.round(size * 1.12), color: t.text, fontWeight: '700', letterSpacing: t.head === 'mono' ? 0 : -size * 0.025, ...more });
  const soft = tx(14, { color: t.soft });
  const pad = phone ? 20 : 44;
  const card = { backgroundColor: t.card, borderWidth: t.border, borderColor: t.line, borderRadius: t.radius };
  const button = (label: string, quiet?: boolean) => (
    <View style={{ backgroundColor: quiet ? 'transparent' : t.accent, borderWidth: t.border, borderColor: quiet ? t.line : t.accent, borderRadius: t.radius > 8 ? 999 : t.radius, paddingVertical: 9, paddingHorizontal: 18 }}>
      <Text style={tx(14, { color: quiet ? t.text : t.on, fontWeight: '700' })}>{label}</Text>
    </View>
  );
  const pill = (label: string) => <View key={label} style={{ borderWidth: t.border, borderColor: t.line, borderRadius: t.radius > 8 ? 999 : t.radius, paddingVertical: 3, paddingHorizontal: 10 }}><Text style={tx(12.5)}>{label}</Text></View>;
  const contact = sections.includes('Contact button');
  const buttons = <View style={[styles.row, hero === 'Big name' && styles.centerRow]}>{contact && button('Get in touch')}{sections.includes('Projects') && button('See my work', true)}</View>;
  const stats = (
    <View style={styles.stats}>
      {SITE.stats.map(([n, label]) => <View key={label} style={[card, styles.stat]}><Text style={hd(phone ? 24 : 30, { color: t.accent })}>{n}</Text><Text style={soft}>{label}</Text></View>)}
    </View>
  );

  const heroes: Record<Hero, ReactNode> = {
    'Big name': (
      <View style={{ alignItems: 'center', gap: 14, paddingVertical: phone ? 36 : 72 }}>
        <Text style={tx(13, { color: t.accent, fontWeight: '700', letterSpacing: 2, textTransform: 'uppercase' })}>{PERSON.role}</Text>
        <Text style={hd(phone ? 46 : 84, { textAlign: 'center' })}>{PERSON.name}</Text>
        <Text style={tx(phone ? 16 : 19, { color: t.soft, textAlign: 'center', maxWidth: 560 })}>{SITE.oneLine}</Text>
        {buttons}
      </View>
    ),
    'Split with picture': (
      <View style={{ flexDirection: phone ? 'column-reverse' : 'row', alignItems: phone ? 'flex-start' : 'center', gap: phone ? 20 : 40, paddingVertical: phone ? 28 : 56 }}>
        <View style={{ flex: phone ? undefined : 1, gap: 12 }}>
          <Text style={tx(13, { color: t.accent, fontWeight: '700', letterSpacing: 2, textTransform: 'uppercase' })}>Hello, I am</Text>
          <Text style={hd(phone ? 38 : 56)}>{PERSON.name}</Text>
          <Text style={tx(phone ? 16 : 18, { color: t.soft })}>{PERSON.role}. {SITE.oneLine}</Text>
          {buttons}
        </View>
        <Portrait t={t} size={phone ? 120 : 230} />
      </View>
    ),
    'One line': (
      <View style={{ gap: 18, paddingVertical: phone ? 32 : 80 }}>
        <Text style={hd(phone ? 32 : 58, { maxWidth: 760 })}>{SITE.oneLine}</Text>
        <Text style={tx(phone ? 15 : 17, { color: t.soft })}>{PERSON.name} · {PERSON.role} · {PERSON.company}</Text>
        {buttons}
      </View>
    ),
    'Card with stats': (
      <View style={{ gap: 14, paddingVertical: phone ? 24 : 44 }}>
        <View style={[card, { padding: phone ? 18 : 28, flexDirection: phone ? 'column' : 'row', alignItems: phone ? 'flex-start' : 'center', gap: 20 }]}>
          <Portrait t={t} size={phone ? 72 : 104} />
          <View style={{ flex: phone ? undefined : 1, gap: 6 }}>
            <Text style={hd(phone ? 28 : 38)}>{PERSON.name}</Text>
            <Text style={tx(16, { color: t.accent, fontWeight: '700' })}>{PERSON.role}</Text>
            <Text style={soft}>{SITE.oneLine}</Text>
          </View>
          {buttons}
        </View>
        {stats}
      </View>
    ),
  };

  const title = (label: string) => (
    <View style={styles.title}>
      <Text style={t.caps ? tx(12.5, { fontWeight: '700', letterSpacing: 2.4, textTransform: 'uppercase', color: t.accent }) : hd(phone ? 24 : 30)}>{label}</Text>
      {t.caps && <View style={{ flex: 1, height: t.border, backgroundColor: t.line }} />}
    </View>
  );
  const blocks: Record<SiteSection, ReactNode> = {
    About: <>{title('About')}<Text style={tx(phone ? 15 : 17, { maxWidth: 720 })}>{SITE.about}</Text></>,
    'Work experience': <>{title('Work experience')}
      <View style={[card, { overflow: 'hidden' }]}>
        {jobs.map((w, i) => (
          <View key={w.name} style={{ flexDirection: phone ? 'column' : 'row', gap: phone ? 2 : 20, padding: phone ? 14 : 18, borderTopWidth: i ? t.border : 0, borderColor: t.line }}>
            <Text style={tx(13, { color: t.soft, width: phone ? undefined : 150 })}>{w.years}</Text>
            <View style={{ flex: phone ? undefined : 1, gap: 2 }}>
              <Text style={tx(16, { fontWeight: '700' })}>{w.role}</Text>
              <Text style={tx(14, { color: t.accent })}>{w.confidential ? w.alias : w.name} <Text style={{ color: t.soft }}>· {w.place}</Text></Text>
              <Text style={soft}>{w.projects.join(' · ')}</Text>
            </View>
          </View>
        ))}
      </View></>,
    Projects: <>{title('Projects')}
      <View style={styles.grid}>
        {projects.map((p, i) => (
          <View key={p.name} style={[card, styles.project, { flexBasis: phone ? '100%' : 250 }]}>
            <Cover n={i} t={t} />
            <View style={styles.projectBody}>
              <Text style={tx(16, { fontWeight: '700' })}>{p.name}</Text>
              <Text style={tx(12.5, { color: t.accent })}>{p.company} · {p.dates}</Text>
              <Text style={soft}>{p.what}</Text>
              <View style={styles.pills}>{p.tech.map(pill)}</View>
            </View>
          </View>
        ))}
      </View></>,
    Skills: <>{title('Skills')}<View style={styles.pills}>{RESUME_SKILLS.slice(0, 21).map(pill)}</View></>,
    Certifications: <>{title('Training and awards')}
      <View style={{ gap: 8 }}>{SITE.certifications.map((c) => <View key={c} style={styles.row}><Text style={tx(15, { color: t.accent, fontWeight: '700' })}>✓</Text><Text style={tx(15, { flex: 1 })}>{c}</Text></View>)}</View></>,
    'Side projects': <>{title('Side projects')}
      <View style={styles.grid}>
        {SITE.side.map((s) => <View key={s.name} style={[card, { flexGrow: 1, flexBasis: phone ? '100%' : 280, padding: 18, gap: 6 }]}><Text style={tx(17, { fontWeight: '700' })}>{s.name}</Text><Text style={soft}>{s.what}</Text><Text style={tx(13.5, { color: t.accent, fontWeight: '700' })}>↗ {s.link}</Text></View>)}
      </View></>,
    'Contact button': (
      <View style={{ backgroundColor: t.accent, borderRadius: t.radius, padding: phone ? 22 : 36, alignItems: 'center', gap: 12 }}>
        <Text style={hd(phone ? 24 : 32, { color: t.on, textAlign: 'center' })}>Have a role or a project in mind?</Text>
        <View style={{ backgroundColor: t.on, borderRadius: t.radius > 8 ? 999 : t.radius, paddingVertical: 10, paddingHorizontal: 22 }}><Text style={tx(15, { color: t.accent, fontWeight: '700' })}>Get in touch</Text></View>
        <Text style={tx(12.5, { color: t.on, opacity: 0.8, textAlign: 'center' })}>Your message goes through this page. No email or phone number is shown.</Text>
      </View>
    ),
  };

  return (
    <View style={{ backgroundColor: t.bg, paddingHorizontal: pad, paddingBottom: 28 }}>
      <View style={[styles.nav, { borderBottomWidth: t.border, borderColor: t.line }]}>
        <Text style={hd(16)}>{PERSON.name}</Text>
        {!phone && <View style={styles.row}>{sections.filter((s) => s !== 'Contact button').slice(0, 4).map((s) => <Text key={s} style={tx(13, { color: t.soft })}>{s}</Text>)}</View>}
        {phone && <Text style={tx(18)}>≡</Text>}
      </View>
      {heroes[hero]}
      {hero !== 'Card with stats' && sections.includes('About') && <View style={{ marginBottom: 8 }}>{stats}</View>}
      {sections.map((s) => <View key={s} style={{ marginTop: phone ? 30 : 48, gap: 14 }}>{blocks[s]}</View>)}
      {sections.length === 0 && <Text style={[soft, { textAlign: 'center', paddingVertical: 24 }]}>Every section is switched off. Turn one on in the panel.</Text>}
      <Text style={tx(12, { color: t.soft, textAlign: 'center', marginTop: 40 })}>flexmywork.com/{handle || 'your-handle'} · made with Flexmywork</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 12 },
  centerRow: { justifyContent: 'center' },
  nav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14 },
  title: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  stats: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  stat: { flexGrow: 1, flexBasis: 110, padding: 14, gap: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14 },
  project: { flexGrow: 1, maxWidth: 520, overflow: 'hidden' },
  projectBody: { padding: 16, gap: 6 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cover: { height: 104, alignItems: 'center', justifyContent: 'center' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, height: 76 },
  funnel: { alignItems: 'center', gap: 5 },
  tiles: { flexDirection: 'row', gap: 8 },
  tile: { width: 58, height: 50, borderRadius: 8, borderWidth: 1, padding: 8, gap: 6, justifyContent: 'center' },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  ring: { width: 62, height: 62, borderRadius: 31, borderWidth: 11 },
  legend: { gap: 7 },
});
