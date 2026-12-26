// The resume editor for a phone, and for a narrow window: the same resume as the wide editor, as a
// plain list. Sections move up and down with buttons, each opens to be edited, lines are pulled from
// the log by ticking entries, and a look is picked from a short list. On the web the page itself is
// shown small on top, and it prints the same way.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Button, Card, Divider, Field, Label, Notice, Pill, Row, Screen, Segmented, T, Tick } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { ACCENTS, KINDS, KIND_SAYS, PAIRINGS, PAPERS, SECTION_KINDS, THEMES, blankDoc, bullet, companyItem, designFor, docFromLog, entriesFor, fromEntry, hasBullets, hasItems, hasLabel, hasText, isBlock, item as newItem, makeSection, pairing, plain, shapeOf, stepSection, themeOf, toYm, traceDay, usedEntries, type Bullet, type Doc, type Item, type Sec, type SectionKind, type Source } from '@/data/resume-doc';
import { useTheme } from '@/hooks/use-theme';

import { HAS_PAGE, Preview, PrintLayer, printNow, saveText } from './index';
import type { Resumes } from './use-resumes';

type Change = (fn: (doc: Doc) => void, key?: string) => void;
const PARTS = ['Content', 'Look'] as const;
const PAPER_NAMES = ['A4', 'Letter'] as const;

function Lines({ list, at, change, label }: { list: Bullet[]; at: (doc: Doc) => Bullet[] | undefined; change: Change; label?: string }) {
  return (
    <>
      {list.map((b) => (
        <View key={b.id} style={styles.line}>
          <View style={styles.flex}>
            {label && <Field value={b.label ?? ''} placeholder={label} accessibilityLabel={label} onChangeText={(text) => change((d) => { const x = at(d)?.find((y) => y.id === b.id); if (x) x.label = text; }, `label:${b.id}`)} />}
            <Field tall value={b.text} placeholder="A line in your own words" accessibilityLabel="Line" style={styles.lineInput}
              onChangeText={(text) => change((d) => { const x = at(d)?.find((y) => y.id === b.id); if (x) x.text = text.replace(/\n/g, ' '); }, `line:${b.id}`)} />
            {b.from && <T size="xs" tone="soft">from {traceDay(b.from.date)}, in your log</T>}
          </View>
          <Button quiet icon="x" label="Remove this line" onPress={() => change((d) => { const all = at(d); const i = all?.findIndex((y) => y.id === b.id) ?? -1; if (all && i >= 0) all.splice(i, 1); })} />
        </View>
      ))}
    </>
  );
}

/** The person's entries for one job or project, to tick. */
function Pull({ doc, source, sec, it, change, onDone }: { doc: Doc; source: Source; sec: Sec; it: Item; change: Change; onDone: () => void }) {
  const related = entriesFor(source, it.ref);
  const list = related.length ? related : source.entries;
  const used = usedEntries(doc);
  const [picked, setPicked] = useState<string[]>([]);
  return (
    <Card>
      <Label>Pull from your log</Label>
      <T size="sm" tone="soft">{related.length ? 'Your entries for this one.' : 'Nothing in your log is tied to this one, so here is your whole log.'} Ticked entries go in as you wrote them.</T>
      {list.length === 0 && <T size="sm" tone="soft">Your log has no entries yet.</T>}
      {list.slice(0, 40).map((e) => (
        <Tick key={e.id} on={picked.includes(e.id) || used.has(e.id)} disabled={used.has(e.id)} label={e.text} onChange={(on) => setPicked((all) => (on ? [...all, e.id] : all.filter((x) => x !== e.id)))}>
          <T size="sm">{e.text}</T><T size="xs" tone="soft">{traceDay(e.date)}{used.has(e.id) ? ' · already on this resume' : ''}</T>
        </Tick>
      ))}
      <Row>
        <Button disabled={!picked.length} onPress={() => { const lines = source.entries.filter((e) => picked.includes(e.id)).map(fromEntry); change((d) => d.sections.find((s) => s.id === sec.id)?.items.find((i) => i.id === it.id)?.bullets.push(...lines)); onDone(); }}>{picked.length ? `Add ${picked.length}` : 'Add'}</Button>
        <Button quiet onPress={onDone}>Cancel</Button>
      </Row>
    </Card>
  );
}

function SectionCard({ s, doc, source, change, open, setOpen }: { s: Sec; doc: Doc; source: Source; change: Change; open: boolean; setOpen: (id: string | null) => void }) {
  const theme = useTheme();
  const [pulling, setPulling] = useState<string | null>(null);
  const find = (d: Doc) => d.sections.find((x) => x.id === s.id);
  const two = themeOf(doc.design.theme).columns === 2;
  const what = [KINDS[s.kind].ph.title ?? 'Title', KINDS[s.kind].ph.org ?? 'Where'];
  const shape = shapeOf(s);
  const second = { groups: 'Group', rows: 'How well', links: 'Name', tiles: 'What it counts', facts: 'Fact' } as Record<string, string>;
  const companies = s.kind === 'experience' ? source.companies.filter((c) => !s.items.some((i) => i.ref?.id === c.id)) : [];
  return (
    <Card style={s.hidden && styles.hidden}>
      <Row style={styles.between}>
        <Pressable onPress={() => setOpen(open ? null : s.id)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={styles.flex}>
          <T bold>{isBlock(s.kind) ? KINDS[s.kind].title : plain(s.title) || 'Untitled section'}</T><T size="xs" tone="soft">{s.hidden ? 'Hidden. ' : ''}{KIND_SAYS[s.kind]}</T>
        </Pressable>
        <Row gap={Spacing.one}>
          <Button quiet icon="arrow-up" label={`Move ${s.title} up`} onPress={() => change((d) => stepSection(d, s.id, -1, two))} />
          <Button quiet icon="arrow-down" label={`Move ${s.title} down`} onPress={() => change((d) => stepSection(d, s.id, 1, two))} />
          <Button quiet icon={s.hidden ? 'eye-off' : 'eye'} label={s.hidden ? 'Show on the resume' : 'Hide from the resume'} onPress={() => change((d) => { const x = find(d); if (x) x.hidden = !x.hidden; })} />
        </Row>
      </Row>
      {open && (
        <View style={styles.body}>
          {!isBlock(s.kind) && <Field label="Section name" value={s.title} onChangeText={(text) => change((d) => { const x = find(d); if (x) x.title = text; }, `title:${s.id}`)} />}
          {two && <Segmented options={['Main column', 'Side column'] as const} value={s.column === 'main' ? 'Main column' : 'Side column'} onChange={(v) => change((d) => { const x = find(d); if (x) x.column = v === 'Main column' ? 'main' : 'side'; })} />}
          {hasText(s.kind) && <Field tall label="Text" value={s.text} placeholder="In your own words." onChangeText={(text) => change((d) => { const x = find(d); if (x) x.text = text; }, `text:${s.id}`)} />}
          {hasItems(s.kind) && s.items.map((it) => {
            const one = (d: Doc) => find(d)?.items.find((x) => x.id === it.id);
            const set = (key: 'title' | 'org' | 'place' | 'start' | 'end') => (text: string) => change((d) => { const x = one(d); if (x) x[key] = text; }, `${key}:${it.id}`);
            const tidy = (key: 'start' | 'end') => () => { if (toYm(it[key]) !== it[key]) change((d) => { const x = one(d); if (x) x[key] = toYm(x[key]); }); };
            return (
              <View key={it.id} style={[styles.item, { borderColor: theme.line }]}>
                <Field label={what[0]} value={it.title} onChangeText={set('title')} />
                <Field label={what[1]} value={it.org} onChangeText={set('org')} />
                <Row>
                  <Field label="Start" value={it.start} placeholder="2024-05" onChangeText={set('start')} onBlur={tidy('start')} box={styles.flex} />
                  <Field label="End" value={it.end} placeholder="Empty means now" onChangeText={set('end')} onBlur={tidy('end')} box={styles.flex} />
                </Row>
                <Lines list={it.bullets} at={(d) => one(d)?.bullets} change={change} />
                {pulling === it.id
                  ? <Pull doc={doc} source={source} sec={s} it={it} change={change} onDone={() => setPulling(null)} />
                  : (
                    <Row>
                      <Button quiet icon="book-open" onPress={() => setPulling(it.id)}>Pull from your log</Button>
                      <Button quiet icon="plus" onPress={() => change((d) => one(d)?.bullets.push(bullet()))}>Line</Button>
                      <Button quiet danger icon="trash-2" label="Remove this one" onPress={() => change((d) => { const x = find(d); if (x) x.items = x.items.filter((y) => y.id !== it.id); })} />
                    </Row>
                  )}
              </View>
            );
          })}
          {hasItems(s.kind) && (
            <Row>
              {companies.map((c) => <Pill key={c.id} icon="plus" onPress={() => change((d) => find(d)?.items.push(companyItem(c)))}>{c.name}</Pill>)}
              <Pill icon="plus" onPress={() => change((d) => find(d)?.items.push(newItem()))}>An empty one</Pill>
            </Row>
          )}
          {hasBullets(s.kind) && (
            <>
              <Lines list={s.bullets} at={(d) => find(d)?.bullets} change={change} label={shape && hasLabel(shape) ? second[shape] : undefined} />
              <Row><Button quiet icon="plus" onPress={() => change((d) => find(d)?.bullets.push(bullet()))}>{shape === 'lines' ? 'Line' : s.kind === 'skills' ? 'Skill' : 'Row'}</Button></Row>
              {s.kind === 'skills' && <Row>{source.skills.filter((x) => !s.bullets.some((b) => b.text.toLowerCase() === x.toLowerCase())).map((x) => <Pill key={x} icon="plus" onPress={() => change((d) => find(d)?.bullets.push(bullet(x)))}>{x}</Pill>)}</Row>}
            </>
          )}
          <Divider />
          <Row><Button quiet danger icon="trash-2" onPress={() => { setOpen(null); change((d) => { d.sections = d.sections.filter((x) => x.id !== s.id); }); }}>Remove this section</Button></Row>
        </View>
      )}
    </Card>
  );
}

export function ListEditor({ r }: { r: Resumes }) {
  const { doc, store, state, source, live } = r;
  const [part, setPart] = useState<(typeof PARTS)[number]>('Content');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const fresh = (
    <Card>
      <Label>New resume</Label>
      <T size="sm" tone="soft">It is built from what you have saved here. Nothing is made up.</T>
      <Row>
        <Button icon="book-open" onPress={() => { store.add(docFromLog(source)); setAdding(false); }}>Start from my log</Button>
        <Button quiet icon="file" onPress={() => { store.add(blankDoc(source)); setAdding(false); }}>Start fresh</Button>
        {doc && <Button quiet onPress={() => setAdding(false)}>Cancel</Button>}
      </Row>
    </Card>
  );
  if (!doc) return <Screen title="Resumes" lede="Made from your own log, in your own words."><Notice icon="file-text" title="No resume yet">Start one below.</Notice>{fresh}</Screen>;
  const change = store.change;
  const g = doc.design;
  return (
    <Screen title="Resumes" lede={!live ? 'The sample person. Kept until you reload.' : state.conflict ? 'This resume was changed in another tab or on another device.' : state.sync === 'saved' ? 'Saved to your account as you type.' : state.sync === 'offline' || state.sync === 'error' ? 'Saved on this device. We will send it when your account can be reached.' : 'Saved as you type.'}>
      <Card>
        <Row>
          {state.list.map((d) => <Pill key={d.id} selected={d.id === doc.id} onPress={() => store.open(d.id)}>{d.name || 'Untitled resume'}</Pill>)}
          <Pill icon="plus" onPress={() => setAdding(true)}>New</Pill>
        </Row>
        <Field label="Name" value={doc.name} onChangeText={(text) => store.rename(doc.id, text)} />
        <Row>
          <Button quiet icon="rotate-ccw" disabled={!state.canUndo} onPress={store.undo}>Undo</Button>
          <Button quiet icon="rotate-cw" disabled={!state.canRedo} onPress={store.redo}>Redo</Button>
          <Button quiet icon="copy" onPress={() => store.duplicate(doc.id)}>Duplicate</Button>
          <Button quiet danger icon="trash-2" onPress={() => store.remove(doc.id)}>Delete</Button>
        </Row>
      </Card>
      {live && state.conflict && (
        <Card>
          <T size="sm">Nothing was overwritten. Load the other one to see it, or keep this one and save it over the other.</T>
          <Row><Button quiet onPress={() => store.resolve('theirs')}>Load the other one</Button><Button onPress={() => store.resolve('mine')}>Keep this one</Button></Row>
        </Card>
      )}
      {adding && fresh}
      {HAS_PAGE && (
        <>
          <Preview doc={doc} />
          <Row style={styles.center}>
            <Button icon="printer" onPress={printNow}>Print or save as PDF</Button>
            <Button quiet icon="download" onPress={() => saveText(doc)}>Text</Button>
          </Row>
          <T size="xs" tone="soft" style={styles.centerText}>On a wider window you can write on the page itself and drag things around.</T>
          <PrintLayer doc={doc} />
        </>
      )}
      <Segmented options={PARTS} value={part} onChange={setPart} />
      {part === 'Look' ? (
        <>
          <Card>
            <Label>Layout</Label>
            <Row>{THEMES.map((t) => <Pill key={t.id} selected={g.theme === t.id} onPress={() => change((d) => { d.design = designFor(t.id, d.design); })}>{t.name}</Pill>)}</Row>
            <T size="sm" tone="soft">{themeOf(g.theme).says}</T>
          </Card>
          <Card>
            <Label>Fonts</Label>
            <Row>{PAIRINGS.map((p) => <Pill key={p.id} selected={g.fonts === p.id} onPress={() => change((d) => { d.design.fonts = p.id; })}>{p.name}</Pill>)}</Row>
            <T size="sm" tone="soft">{pairing(g.fonts).says}</T>
          </Card>
          <Card>
            <Label>Colour</Label>
            <Row>{ACCENTS.map((c) => <Pressable key={c} onPress={() => change((d) => { d.design.accent = c; })} accessibilityRole="button" accessibilityLabel={`Colour ${c}`} accessibilityState={{ selected: g.accent === c }} style={[styles.swatch, { backgroundColor: c }, g.accent === c && styles.swatchOn]} />)}</Row>
            <Label>Paper</Label>
            <Segmented options={PAPER_NAMES} value={PAPERS[g.paper].label as (typeof PAPER_NAMES)[number]} onChange={(v) => change((d) => { d.design.paper = v === 'A4' ? 'a4' : 'letter'; })} />
          </Card>
        </>
      ) : (
        <>
          <Card>
            <Label>Header</Label>
            <Field label="Name" value={doc.header.name} onChangeText={(text) => change((d) => { d.header.name = text; }, 'h:name')} />
            <Field label="What you do, in one line" value={doc.header.title} onChangeText={(text) => change((d) => { d.header.title = text; }, 'h:title')} />
            <Lines list={doc.header.contact} at={(d) => d.header.contact} change={change} />
            <Row><Button quiet icon="plus" onPress={() => change((d) => { d.header.contact.push(bullet()); })}>Contact line</Button></Row>
          </Card>
          {doc.sections.map((s) => <SectionCard key={s.id} s={s} doc={doc} source={source} change={change} open={open === s.id} setOpen={setOpen} />)}
          <Card>
            <Label>Add a section</Label>
            <Row>{SECTION_KINDS.map((k: SectionKind) => <Pill key={k} icon="plus" onPress={() => { const s = makeSection(k, source); change((d) => { d.sections.push(s); }); setOpen(s.id); }}>{KINDS[k].title}</Pill>)}</Row>
          </Card>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { justifyContent: 'space-between', flexWrap: 'nowrap' },
  body: { gap: Spacing.two + 2 },
  item: { borderWidth: 1, borderRadius: 14, padding: Spacing.two + 4, gap: Spacing.two },
  line: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.two },
  lineInput: { minHeight: 44 },
  hidden: { opacity: 0.6 },
  center: { justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  swatchOn: { borderWidth: 3, borderColor: '#fff', ...({ boxShadow: '0 0 0 2px #14161a' } as object) },
});
