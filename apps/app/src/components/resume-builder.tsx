// The resume builder: one toolbar on top, the A4 page under it. All writing happens on the page
// itself (components/resume-sheet); the toolbar changes how it looks. Every change can be undone.
// Nothing is saved: the resume lives in this screen's memory until the page is reloaded.
import { useEffect, useState, type ReactNode } from 'react';
import { Modal, Platform, Pressable, StyleSheet, View } from 'react-native';

import { data } from '@/components/editable';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { Button, Pill, Row, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { ACCENTS, RESUME, SECTION_TYPES, VERSIONS, type ResumeDoc } from '@/data/sample';
import { useStore } from '@/data/store';
import { useTheme } from '@/hooks/use-theme';

import { A4, FONTS, MARGINS, ResumeSheet, SPACINGS, TEMPLATES, Thumb, newSection, type Active, type Design } from './resume-sheet';

type Snap = { doc: ResumeDoc; design: Design };
const START: Design = { template: 'Simple', accent: ACCENTS[1], font: 'Sans', size: 10, spacing: 'Normal', margin: 'Normal', sources: true };
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5];

/** The resume, its look, and the history of both. A run of typing in one place counts as one change. */
export function useBuilder() {
  const [snap, setSnap] = useState<Snap>({ doc: RESUME, design: START });
  const [past, setPast] = useState<Snap[]>([]);
  const [future, setFuture] = useState<Snap[]>([]);
  const [lastKey, setLastKey] = useState<string | null>(null);
  const [active, setActive] = useState<Active>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number | 'fit'>('fit');
  const [full, setFull] = useState(false);
  const commit = (next: Snap, key?: string) => {
    if (!key || key !== lastKey) { setPast([...past.slice(-59), snap]); setFuture([]); }
    setLastKey(key ?? null);
    setSnap(next);
  };
  return {
    ...snap, active, setActive, fresh, setFresh, zoom, setZoom, full, setFull,
    canUndo: past.length > 0, canRedo: future.length > 0,
    setDoc: (doc: ResumeDoc, key?: string) => commit({ ...snap, doc }, key),
    setDesign: (patch: Partial<Design>) => commit({ ...snap, design: { ...snap.design, ...patch } }),
    undo: () => { if (!past.length) return; setFuture([snap, ...future]); setSnap(past[past.length - 1]); setPast(past.slice(0, -1)); setLastKey(null); setActive(null); },
    redo: () => { if (!future.length) return; setPast([...past, snap]); setSnap(future[0]); setFuture(future.slice(1)); setLastKey(null); setActive(null); },
  };
}
export type Builder = ReturnType<typeof useBuilder>;

/** "Template Simple ▾": the name of a setting in grey, its value in ink. */
const tool = (name: string, value: string) => <T size="sm"><T size="xs" tone="soft">{name}  </T>{value}  <T size="xs" tone="soft">▾</T></T>;

function Step({ label, value, onLess, onMore }: { label: string; value: string; onLess: () => void; onMore: () => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.step, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>
      <Pressable onPress={onLess} accessibilityRole="button" accessibilityLabel={`${label}: less`} style={styles.stepBtn}><T size="sm" bold>−</T></Pressable>
      <T size="sm"><T size="xs" tone="soft">{label}  </T>{value}</T>
      <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={`${label}: more`} style={styles.stepBtn}><T size="sm" bold>+</T></Pressable>
    </View>
  );
}

function Icon({ children, onPress, off, hint }: { children: ReactNode; onPress: () => void; off?: boolean; hint: string }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityLabel={hint} style={[styles.icon, { borderColor: theme.line, backgroundColor: theme.backgroundElement }, off && styles.off]}>
      <T size="sm">{children}</T>
    </Pressable>
  );
}

export function ResumeBuilder({ b, top, version, setVersion, onTailor }: { b: Builder; top?: ReactNode; version: string; setVersion: (id: string) => void; onTailor: () => void }) {
  const theme = useTheme();
  const { entries } = useStore();
  const [room, setRoom] = useState(0);
  const [printing, setPrinting] = useState(false);
  const { doc, design } = b;
  const fit = room ? Math.max(0.3, Math.min(1, (room - 64) / A4.w)) : 1;
  const zoom = b.zoom === 'fit' ? fit : b.zoom;
  const v = VERSIONS.find((x) => x.id === version) ?? VERSIONS[0];
  const web = Platform.OS === 'web';

  useEffect(() => {
    if (!printing || Platform.OS !== 'web') return;
    const timer = setTimeout(() => { window.print(); setPrinting(false); }, 300);
    return () => clearTimeout(timer);
  }, [printing]);

  const moveSection = (i: number, by: number) => {
    const to = i + by;
    if (to < 0 || to >= doc.sections.length) return;
    const sections = [...doc.sections];
    [sections[i], sections[to]] = [sections[to], sections[i]];
    b.setDoc({ ...doc, sections });
  };

  const toolbar = (
    <View style={[styles.toolbar, { borderColor: theme.line, backgroundColor: theme.background }]}>
      <Row gap={6} style={styles.tools}>
        <Drop width={300} hint="Which resume" label={tool('Resume', v.name)} menu={(close) => <>
          <MenuLabel>Your resumes</MenuLabel>
          {VERSIONS.map((x) => <MenuItem key={x.id} selected={x.id === version} note={`${x.forJob} · ${x.note}`} onPress={() => { setVersion(x.id); close(); }}>{x.name}</MenuItem>)}
          <MenuItem onPress={() => { onTailor(); close(); }} note="Written from your log for one job">Tailor a new one for a job →</MenuItem>
        </>} />
        <View style={[styles.sep, { backgroundColor: theme.line }]} />
        <Drop width={332} hint="Template" label={tool('Template', design.template)} menu={(close) => (
          <View style={styles.templates}>
            {TEMPLATES.map((t) => (
              <Pressable key={t.id} onPress={() => { b.setDesign({ template: t.id, font: t.font }); close(); }} accessibilityRole="button" accessibilityLabel={`Template ${t.id}`} style={[styles.template, { borderColor: design.template === t.id ? theme.text : 'transparent' }]}>
                <Thumb id={t.id} accent={design.accent} />
                <T size="sm" bold>{t.id}</T>
                <T size="xs" tone="soft" style={styles.center}>{t.note}</T>
              </Pressable>
            ))}
          </View>
        )} />
        <Drop width={236} hint="Accent colour" label={<Row gap={6}><View style={[styles.dot, { backgroundColor: design.accent }]} /><T size="sm">Colour  <T size="xs" tone="soft">▾</T></T></Row>} menu={() => (
          <View style={styles.swatches}>
            {ACCENTS.map((c) => <Pressable key={c} onPress={() => b.setDesign({ accent: c })} accessibilityRole="button" accessibilityLabel={`Colour ${c}`} style={[styles.swatch, { backgroundColor: c, borderColor: c === design.accent ? theme.text : theme.backgroundElement }]} />)}
          </View>
        )} />
        <Drop width={200} hint="Font" label={tool('Font', design.font)} menu={(close) => FONTS.map((f) => <MenuItem key={f} selected={design.font === f} onPress={() => { b.setDesign({ font: f }); close(); }}>{f}</MenuItem>)} />
        <Step label="Size" value={`${design.size} pt`} onLess={() => b.setDesign({ size: Math.max(8, design.size - 0.5) })} onMore={() => b.setDesign({ size: Math.min(13, design.size + 0.5) })} />
        <Drop width={200} hint="Spacing between lines and sections" label={tool('Spacing', design.spacing)} menu={(close) => SPACINGS.map((s) => <MenuItem key={s} selected={design.spacing === s} onPress={() => { b.setDesign({ spacing: s }); close(); }}>{s}</MenuItem>)} />
        <Drop width={200} hint="Page margins" label={tool('Margins', design.margin)} menu={(close) => MARGINS.map((m) => <MenuItem key={m} selected={design.margin === m} onPress={() => { b.setDesign({ margin: m }); close(); }}>{m}</MenuItem>)} />
        <Drop width={340} hint="Show, hide and reorder sections" label={tool('Sections', `${doc.sections.filter((s) => !s.hidden).length}`)} menu={(close) => <>
          <MenuLabel>On the page, top to bottom</MenuLabel>
          {doc.sections.map((s, i) => (
            <View key={s.id} style={styles.secRow}>
              <Pressable onPress={() => b.setDoc({ ...doc, sections: doc.sections.map((x) => (x.id === s.id ? { ...x, hidden: !x.hidden } : x)) })} accessibilityRole="checkbox" accessibilityState={{ checked: !s.hidden }} accessibilityLabel={`Show ${s.title}`}
                style={[styles.box, { borderColor: s.hidden ? theme.line : Brand.teal, backgroundColor: s.hidden ? 'transparent' : Brand.teal }]}>{!s.hidden && <T size="xs" bold style={styles.white}>✓</T>}</Pressable>
              <Pressable style={styles.flex} onPress={() => { b.setActive({ sec: s.id }); close(); }}><T size="sm" tone={s.hidden ? 'soft' : 'text'} numberOfLines={1}>{s.title || s.type}</T></Pressable>
              <Pill onPress={() => moveSection(i, -1)}>↑</Pill>
              <Pill onPress={() => moveSection(i, 1)}>↓</Pill>
            </View>
          ))}
          {doc.sections.length === 0 && <T size="sm" tone="soft" style={styles.pad}>No sections yet. Add one below.</T>}
          <MenuLabel>Add a section</MenuLabel>
          <Row style={styles.pad} gap={5}>{SECTION_TYPES.map((type) => <Pill key={type} dot={Brand.teal} onPress={() => { const fresh = newSection(type); b.setDoc({ ...doc, sections: [...doc.sections, fresh] }); b.setActive({ sec: fresh.id }); }}>{type}</Pill>)}</Row>
        </>} />
        <Pill selected={design.sources} onPress={() => b.setDesign({ sources: !design.sources })}>✎ Mark lines from your log</Pill>
      </Row>
      <Row gap={6} style={styles.tools}>
        <Icon hint="Undo" off={!b.canUndo} onPress={b.undo}>↶ Undo</Icon>
        <Icon hint="Redo" off={!b.canRedo} onPress={b.redo}>↷</Icon>
        <View style={[styles.sep, { backgroundColor: theme.line }]} />
        <View style={[styles.step, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>
          <Pressable onPress={() => b.setZoom(Math.max(0.3, Math.round((zoom - 0.1) * 10) / 10))} accessibilityRole="button" accessibilityLabel="Zoom out" style={styles.stepBtn}><T size="sm" bold>−</T></Pressable>
          <Drop bare width={160} hint="Zoom" label={<T size="sm">{Math.round(zoom * 100)}%  <T size="xs" tone="soft">▾</T></T>} menu={(close) => <>
            <MenuItem selected={b.zoom === 'fit'} onPress={() => { b.setZoom('fit'); close(); }}>Fit the width</MenuItem>
            {ZOOMS.map((z) => <MenuItem key={z} selected={b.zoom === z} onPress={() => { b.setZoom(z); close(); }}>{z * 100}%</MenuItem>)}
          </>} />
          <Pressable onPress={() => b.setZoom(Math.min(2, Math.round((zoom + 0.1) * 10) / 10))} accessibilityRole="button" accessibilityLabel="Zoom in" style={styles.stepBtn}><T size="sm" bold>+</T></Pressable>
        </View>
        <Icon hint={b.full ? 'Leave full screen' : 'Full screen'} onPress={() => b.setFull(!b.full)}>{b.full ? '⤡ Leave full screen' : '⤢ Full screen'}</Icon>
        <Button quiet onPress={() => { b.setFull(false); onTailor(); }}>Tailor for a job</Button>
        <Button onPress={() => setPrinting(true)}>Download PDF</Button>
      </Row>
    </View>
  );

  const body = (
    <View style={styles.fill}>
      {toolbar}
      <View style={[styles.canvas, { backgroundColor: theme.backgroundSelected }]} onLayout={(e) => setRoom(e.nativeEvent.layout.width)}>
        <View style={styles.stage}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => b.setActive(null)} accessibilityLabel="Click away from the page" />
          <T size="xs" tone="soft" style={styles.hint}>Click any text on the page and type. Enter starts a new bullet. A dark bar above the part you are on moves, adds and removes.</T>
          <View style={web ? ({ zoom } as object) : undefined}>
            <ResumeSheet doc={doc} design={design} edit={{ active: b.active, setActive: b.setActive, setDoc: b.setDoc, fresh: b.fresh, setFresh: b.setFresh, entries, zoom }} />
          </View>
          <T size="xs" tone="soft" style={styles.hint}>A4 page · {design.template} · {v.name}{v.match > 0 ? ` · ${v.match}% of the job found in your log` : ''} · sample, nothing is saved</T>
        </View>
      </View>
    </View>
  );

  return (
    <>
      {b.full
        ? <Modal visible animationType="none" onRequestClose={() => b.setFull(false)}><View style={[styles.fill, { backgroundColor: theme.background }]}>{body}</View></Modal>
        : <View style={styles.fill}>{top}{body}</View>}
      {printing && (
        <Modal visible animationType="none" onRequestClose={() => setPrinting(false)}>
          <View style={styles.print} {...data({ printsheet: '1' })}><ResumeSheet doc={doc} design={design} /></View>
        </Modal>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minHeight: 0 },
  flex: { flex: 1, minWidth: 0 },
  white: { color: '#fff' },
  center: { textAlign: 'center' },
  pad: { paddingHorizontal: 10, paddingVertical: 6 },
  toolbar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.two, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three, borderTopWidth: 1, borderBottomWidth: 1 },
  tools: { rowGap: 6, flexShrink: 1 },
  sep: { width: 1, height: 22, marginHorizontal: 2 },
  step: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 999, paddingHorizontal: 3 },
  stepBtn: { width: 26, height: 30, alignItems: 'center', justifyContent: 'center' },
  icon: { borderWidth: 1, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 12 },
  off: { opacity: 0.4 },
  dot: { width: 14, height: 14, borderRadius: 7 },
  templates: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, padding: 4 },
  template: { width: 100, alignItems: 'center', gap: 3, padding: 6, borderWidth: 1.5, borderRadius: 10 },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 8 },
  swatch: { width: 28, height: 28, borderRadius: 14, borderWidth: 3 },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4, paddingHorizontal: 10 },
  box: { width: 18, height: 18, borderRadius: 6, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  canvas: { flex: 1, minHeight: 0, ...({ overflow: 'auto' } as object) },
  stage: { alignSelf: 'flex-start', minWidth: '100%', minHeight: '100%', alignItems: 'center', padding: Spacing.four, paddingBottom: Spacing.six, gap: Spacing.two + 2, ...({ width: 'fit-content' } as object) },
  hint: { textAlign: 'center', maxWidth: 620 },
  print: { backgroundColor: '#fff', alignItems: 'center' },
});
