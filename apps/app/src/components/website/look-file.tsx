// The whole look as one small file (docs/site-file.md). It is read while it is written: what is wrong is said with its
// line, and what is right shows in the preview. Nothing is kept until the person says so. The file is data only, and
// it is read by the same strict check as on our server.
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { FileButton, canPickFiles } from '@/components/file-button';
import { Button, Card, Done, Label, Row, Segmented, T, Warn } from '@/components/ui';

import { CodeBox } from './code-box';
import { canSave, copyText, saveText } from './text-file';
import { lookOf, readLook, without, writeLook, type Look } from './design';
import { isOn, PART_NAME, type Site, type SitePart } from './site';
import type { SiteDesk } from './use-site';

const KINDS = ['YAML', 'JSON'] as const;
/** Sections that are switched off under Choose. A file cannot switch those on: what is public is decided there. */
const offIn = (site: Site) => site.order.filter((p) => !isOn(site, p));
const chosenOff = (site: Site) => site.order.filter((p) => !isOn({ ...site, design: {} }, p));

export function FileRoom({ desk }: { desk: SiteDesk }) {
  const { site, change, setTrial } = desk;
  const [kind, setKind] = useState<(typeof KINDS)[number]>('YAML');
  const mine = writeLook(lookOf(site), kind === 'JSON', offIn(site));
  const [typed, setTyped] = useState<string | null>(null), [said, setSaid] = useState<string | null>(null), [go, setGo] = useState<{ line: number; n: number } | null>(null);
  const text = typed ?? mine, { look, problems, notes } = readLook(text);
  const changed = typed !== null && typed !== mine;

  // the preview follows the file while it is written, and goes back when this room is left
  const trying = changed && look ? JSON.stringify(look) : '';
  useEffect(() => { setTrial(trying ? JSON.parse(trying) as Look : null); }, [trying, setTrial]);
  useEffect(() => () => setTrial(null), [setTrial]);

  const use = () => {
    if (!look) return;
    const off = chosenOff(site), wants = off.filter((p) => look.design.sections?.[p]?.show !== false && written(text, p));
    // hidden twice is hidden once: switching it on under Choose is then enough
    change((s) => ({ ...s, ...look, design: off.reduce((d, p) => without(d, p, 'show'), look.design) }));
    setTyped(null);
    setSaid(wants.length ? `Your page looks like this now. Still not shown, because they are off under Choose: ${wants.map((p) => PART_NAME[p].toLowerCase()).join(', ')}.` : 'Your page looks like this now.');
  };
  const take = async ([file]: File[]) => {
    setSaid(null);
    if (file.size > 64 * 1024) { setTyped('# That file was too long to open. A site file is under 8 KB.\n'); return; }
    setTyped(await file.text());
  };
  return (
    <Card>
      <Label>The look, as a file</Label>
      <T size="sm" tone="soft">Everything you chose under Theme, Style and Layout, as text. Change a word and see it. Keep the file, or hand it to someone who likes your page: nothing about you is in it.</T>
      <Segmented options={KINDS} value={kind} onChange={(k) => { if (look && changed) setTyped(writeLook(look, k === 'JSON', site.order.filter((p) => look.design.sections?.[p]?.show === false))); else if (!changed) setTyped(null); setKind(k); }} />
      <CodeBox label="Site file" value={text} bad={problems.map((p) => p.line)} worth={notes.map((p) => p.line)} go={go} onChange={(v) => { setTyped(v); setSaid(null); }} />
      <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
        {problems.slice(0, 6).map((p, i) => (
          <T key={i} size="sm" accessibilityRole="button" accessibilityLabel={`Go to line ${p.line}. ${p.text}`} onPress={() => setGo((g) => ({ line: p.line, n: (g?.n ?? 0) + 1 }))}><T size="sm" bold>{`Line ${p.line}. `}</T>{p.text}</T>
        ))}
        {problems.length > 6 && <T size="xs" tone="soft">{`And ${problems.length - 6} more.`}</T>}
        {notes.map((p, i) => <Warn key={i}>{`Line ${p.line}. ${p.text}`}</Warn>)}
        {problems.length === 0 && changed && <T size="sm" tone="soft">This reads well. The preview shows it, and your page changes when you use it.</T>}
        {said && !changed && <Done>{said}</Done>}
      </View>
      <Row>
        <Button disabled={!look || !changed} onPress={use}>Use this file</Button>
        {changed && <Button quiet icon="rotate-ccw" onPress={() => { setTyped(null); setSaid(null); }}>Put mine back</Button>}
      </Row>
      <Row>
        {canPickFiles && <FileButton quiet accept={['.yml', '.yaml', '.json', '.txt']} name="site-file" onFiles={(files) => { void take(files); }}>Open a file</FileButton>}
        {canSave && <Button quiet icon="download" disabled={!look} onPress={() => saveText(kind === 'JSON' ? 'page-look.json' : 'page-look.yml', text, kind === 'JSON' ? 'application/json' : 'text/yaml')}>Download</Button>}
        {canSave && <Button quiet icon="copy" onPress={() => { void copyText(text).then((ok) => setSaid(ok ? 'Copied.' : 'We could not copy it. Select the text and copy it yourself.')); }}>Copy</Button>}
      </Row>
    </Card>
  );
}
/** The file names this section and says it shows. */
function written(text: string, part: SitePart) { return new RegExp(`(^|\\n)\\s*"?${part}"?\\s*:[^\\n]*\\n\\s*"?show"?\\s*:\\s*(yes|true)`, 'i').test(text); }
