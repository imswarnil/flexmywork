// What we know about one document, and where a person corrects it. Opens only when asked for.
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { DateField } from '@/components/date-field';
import { FileButton, canPickFiles } from '@/components/file-button';
import { listOf } from '@/components/forms';
import { Icon, type IconName } from '@/components/icon';
import { Drop, IconButton, MenuItem } from '@/components/popover';
import { Button, Field, Pill, Progress, Row, T, Warn } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Doc } from '@/data/documents';
import type { Company } from '@/data/live';
import { DOC_KINDS, DOC_KIND_NAME, type DocKind } from '@/data/more';
import { FILE_RULES, fileProblem, sizeText, type FileRow } from '@/data/next';
import { lineOf } from '@/data/use-load';

import { ExpiryMark, KindBadge, LOOK, dayText } from './art';
import { typeName } from './rules';
import type { FilesDesk } from './use-files';

type Draft = { name: string; kind: DocKind; companyId: string; date: string; expires: string; tags: string; note: string; link: string };
const draftOf = (d: Doc): Draft => ({ name: d.name, kind: d.kind, companyId: d.companyId ?? '', date: d.date, expires: d.expires, tags: d.tags.join(', '), note: d.note, link: d.link });
const tagsOf = (text: string) => [...new Set(listOf(text).map((t) => t.replace(/^#/, '').toLowerCase()))].slice(0, 10);

/** `onDirty` says when something is typed and not saved, so the page does not swap the panel under it. */
export function Details({ doc, file, where, companies, desk, canUpload, onDirty, onClose }: { doc: Doc; file?: FileRow; where: string; companies: Company[]; desk: FilesDesk; canUpload: boolean; onDirty: (dirty: boolean) => void; onClose?: () => void }) {
  const [f, setF] = useState<Draft>(() => draftOf(doc));
  const [busy, setBusy] = useState(false);
  const [part, setPart] = useState<number | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const was = draftOf(doc);
  const changed = (Object.keys(f) as (keyof Draft)[]).filter((k) => f[k] !== was[k]);
  const dirty = changed.length > 0;
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  const set = (patch: Partial<Draft>) => setF({ ...f, ...patch });
  const save = async () => {
    if (!f.name.trim()) { setProblem('It needs a name.'); return; }
    if (f.link.trim() && !/^https?:\/\//i.test(f.link.trim())) { setProblem('The link has to start with https:// or http://.'); return; }
    setBusy(true); setProblem(null);
    const next = { ...f, name: f.name.trim(), link: f.link.trim(), note: f.note.trim(), tags: tagsOf(f.tags) };
    const bad = await desk.saveDoc(doc.id, Object.fromEntries(changed.map((k) => [k, next[k]])));
    setBusy(false);
    if (bad) setProblem(bad); else setF({ ...next, tags: next.tags.join(', ') });
  };
  const replace = async (picked: File) => {
    const wrong = fileProblem('document', picked);
    if (wrong) { setProblem(wrong); return; }
    setProblem(null); setPart(0);
    try {
      const row = await desk.repo.upload(picked, picked.name, { onProgress: setPart });
      const bad = await desk.saveDoc(doc.id, { fileId: row.id });
      if (bad) { desk.repo.removeFile(row.id).catch(() => {}); setProblem(bad); } else desk.addFile(row);
    } catch (e) { setProblem(lineOf(e)); }
    setPart(null);
  };
  const fact = (icon: IconName, name: string, value: string) => value !== '' && <Row gap={Spacing.two} style={styles.fact}><Icon name={icon} size={13} tone="soft" /><T size="xs" tone="soft" style={styles.factName}>{name}</T><T size="xs" style={styles.flex} numberOfLines={2}>{value}</T></Row>;
  return (
    <View style={styles.all}>
      <Row style={styles.head}><KindBadge kind={f.kind} /><T bold numberOfLines={2} style={styles.flex}>{doc.name}</T>{onClose && <IconButton icon="x" size={30} label="Close details" onPress={onClose} />}</Row>
      <ExpiryMark expires={doc.expires} always />
      <View style={styles.facts}>
        {fact('file', 'File', file ? typeName(file.type) : doc.fileId ? 'A file' : doc.link ? 'A link' : 'None yet')}
        {fact('hard-drive', 'Size', file ? sizeText(file.size) : '')}
        {fact('clock', 'Added', dayText(doc.createdAt))}
        {fact('folder', 'In', where)}
      </View>
      {canUpload && (part === null
        ? <Row><FileButton name="doc-replace" quiet icon="refresh-cw" accept={FILE_RULES.document.types} disabled={!canPickFiles} onFiles={(all) => replace(all[0])}>{doc.fileId ? 'Replace the file' : 'Add a file'}</FileButton></Row>
        : <View style={styles.part}><Progress value={part} /><T size="xs" tone="soft">Sending the new file</T></View>)}
      <Field label="Name" value={f.name} onChangeText={(name) => set({ name })} maxLength={120} />
      <View style={styles.pick}>
        <T size="xs" tone="soft">Kind</T>
        <Drop icon={LOOK[f.kind].icon} hint={`Kind: ${DOC_KIND_NAME[f.kind]}`} width={220} style={styles.start} label={DOC_KIND_NAME[f.kind]} menu={(close) => DOC_KINDS.map((k) => <MenuItem key={k} icon={LOOK[k].icon} selected={f.kind === k} onPress={() => { set({ kind: k }); close(); }}>{DOC_KIND_NAME[k]}</MenuItem>)} />
      </View>
      {companies.length > 0 && <View style={styles.pick}>
        <T size="xs" tone="soft">Company</T>
        <Drop icon="briefcase" hint="Company" width={240} style={styles.start} label={companies.find((c) => c.id === f.companyId)?.name ?? 'No company'} menu={(close) => <>
          <MenuItem selected={!f.companyId} onPress={() => { set({ companyId: '' }); close(); }}>No company</MenuItem>
          {companies.map((c) => <MenuItem key={c.id} selected={f.companyId === c.id} onPress={() => { set({ companyId: c.id }); close(); }}>{c.name}</MenuItem>)}
        </>} />
      </View>}
      <DateField label="Runs out on" value={f.expires} onChange={(expires) => set({ expires })} placeholder="For a passport, visa or certificate" />
      <DateField label="Date on it" value={f.date} onChange={(date) => set({ date })} placeholder="The day it was written" />
      <Field label="Tags, with commas" value={f.tags} onChangeText={(tags) => set({ tags })} autoCapitalize="none" placeholder="visa, 2026" />
      {f.tags !== '' && <Row gap={6}>{tagsOf(f.tags).map((t) => <Pill key={t} icon="hash">{t}</Pill>)}</Row>}
      <Field label="Note" value={f.note} onChangeText={(note) => set({ note })} maxLength={1000} tall placeholder="Where the paper copy is, who sent it" />
      <Field label="Link" value={f.link} onChangeText={(link) => set({ link })} maxLength={300} autoCapitalize="none" placeholder="https://, if you also keep it elsewhere" />
      {problem && <Warn>{problem}</Warn>}
      {dirty && <Row><Button disabled={busy} onPress={save}>{busy ? 'Saving.' : 'Save'}</Button><Button quiet disabled={busy} onPress={() => { setF(was); setProblem(null); }}>Undo changes</Button></Row>}
      <Row gap={6} style={styles.lock}><Icon name="lock" size={12} tone="soft" /><T size="xs" tone="soft" style={styles.flex}>Only you can open this. The address we make to open it works for five minutes.</T></Row>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  all: { gap: Spacing.two + 4 },
  head: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  facts: { gap: 5 },
  fact: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  factName: { width: 44 },
  pick: { gap: 4 },
  start: { alignSelf: 'flex-start' },
  part: { gap: 4 },
  lock: { flexWrap: 'nowrap', alignItems: 'flex-start' },
});
