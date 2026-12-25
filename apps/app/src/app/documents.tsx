// Documents in folders. A document here is a name, a kind, a note and a link to wherever the person
// keeps the file: nothing is uploaded. Folders go two levels deep. Removing a folder never removes a
// document. A signed-in person's are saved through the API; a guest's are made up and kept in memory.
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Choice, FormBar, RemoveAsk, formStyles, listOf } from '@/components/forms';
import { Icon, type IconName } from '@/components/icon';
import { Drop, MenuItem, MenuLabel } from '@/components/popover';
import { DateField } from '@/components/date-field';
import { Button, Card, Field, Label, Notice, Outside, Pill, Row, Screen, Segmented, Split, T, Warn } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { DOC_KINDS, DOC_KIND_NAME, useMore, type Doc, type DocKind, type Folder } from '@/data/more';
import { lineOf, useLoad } from '@/data/use-load';
import { useWork } from '@/data/work';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';
import { useLive } from '@/lib/session';

const SORTS = ['Newest', 'Name', 'Kind'] as const;
const KIND_ICON: Record<DocKind, IconName> = { offer: 'mail', payslip: 'dollar-sign', certificate: 'award', letter: 'file-text', review: 'star', id: 'credit-card', resume: 'user', contract: 'edit-3', other: 'file' };
const KIND_TONE: Record<DocKind, string> = { offer: Brand.orange, payslip: Brand.teal, certificate: Brand.sun, letter: '#2456c9', review: '#7a3fb0', id: '#5d616b', resume: Brand.orange, contract: '#2456c9', other: '#5d616b' };
const NONE = '__none';
const day = (iso: string) => (iso ? new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

type Draft = { id?: string; name: string; kind: DocKind; folderId: string; link: string; date: string; companyId: string; tags: string; note: string };
const blank = (folderId = ''): Draft => ({ name: '', kind: 'other', folderId, link: '', date: '', companyId: '', tags: '', note: '' });

function DocForm({ start, folders, onSave, onCancel }: { start: Draft; folders: Folder[]; onSave: (d: Draft) => Promise<string | null>; onCancel: () => void }) {
  const work = useWork();
  const [f, setF] = useState(start);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setF({ ...f, ...patch });
  const save = async () => {
    if (!f.name.trim()) return setProblem('Give the document a name.');
    if (f.link.trim() && !/^https?:\/\//i.test(f.link.trim())) return setProblem('The link has to start with https:// or http://.');
    setSaving(true); setProblem(null);
    const said = await onSave(f);
    if (said) { setProblem(said); setSaving(false); }
  };
  const folderName = folders.find((x) => x.id === f.folderId)?.name ?? 'No folder';
  const companyName = work.companies.find((c) => c.id === f.companyId)?.name ?? 'No company';
  return (
    <Card>
      <Label>{f.id ? 'Change this document' : 'Add a document'}</Label>
      <View style={formStyles.grid}>
        <Field label="Name" value={f.name} onChangeText={(name) => set({ name })} maxLength={120} placeholder="Like: Offer letter, 2026" autoFocus box={formStyles.half} />
        <Field label="Link to the file (optional)" value={f.link} onChangeText={(link) => set({ link })} maxLength={300} autoCapitalize="none" placeholder="https://" box={formStyles.half} />
      </View>
      <Choice label="Kind" options={DOC_KINDS} value={f.kind} onChange={(k) => set({ kind: k || 'other' })} names={(k) => DOC_KIND_NAME[k]} />
      <Row>
        <Drop icon="folder" hint="Folder" width={260} label={folderName} menu={(close) => <>
          <MenuItem selected={!f.folderId} onPress={() => { set({ folderId: '' }); close(); }}>No folder</MenuItem>
          {folders.map((x) => <MenuItem key={x.id} selected={f.folderId === x.id} onPress={() => { set({ folderId: x.id }); close(); }}>{x.name}</MenuItem>)}
        </>} />
        {work.companies.length > 0 && <Drop icon="briefcase" hint="Company" width={260} label={companyName} menu={(close) => <>
          <MenuItem selected={!f.companyId} onPress={() => { set({ companyId: '' }); close(); }}>No company</MenuItem>
          {work.companies.map((c) => <MenuItem key={c.id} selected={f.companyId === c.id} onPress={() => { set({ companyId: c.id }); close(); }}>{c.name}</MenuItem>)}
        </>} />}
      </Row>
      <View style={formStyles.grid}>
        <DateField label="Its date (optional)" value={f.date} onChange={(date) => set({ date })} box={formStyles.third} />
        <Field label="Tags, with commas (optional)" value={f.tags} onChangeText={(tags) => set({ tags })} autoCapitalize="none" placeholder="visa, 2026" box={formStyles.half} />
      </View>
      <Field label="Note (optional)" value={f.note} onChangeText={(note) => set({ note })} maxLength={1000} tall placeholder="What it is, where the paper copy is, when it runs out" />
      <FormBar onSave={save} onCancel={onCancel} saving={saving} problem={problem} saveLabel={f.id ? 'Save' : 'Add document'} />
    </Card>
  );
}

export default function Documents() {
  const theme = useTheme();
  const more = useMore();
  const isLive = useLive();
  const work = useWork();
  const { data, setData, loading, error, reload } = useLoad(() => more.docs());
  const [folder, setFolder] = useState<string | null>(null);     // null: all, NONE: in no folder
  const [kind, setKind] = useState<DocKind | null>(null);
  const [sort, setSort] = useState<(typeof SORTS)[number]>('Newest');
  const [form, setForm] = useState<Draft | null>(null);
  const [naming, setNaming] = useState<{ id?: string; parentId?: string; name: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const folders = data?.folders ?? [];
  const docs = data?.docs ?? [];
  const tops = folders.filter((f) => !f.parentId || !folders.some((x) => x.id === f.parentId));
  const inside = (id: string) => folders.filter((f) => f.parentId === id);
  const picked = folders.find((f) => f.id === folder);
  const under = (id: string) => [id, ...inside(id).map((f) => f.id)];
  const shown = docs
    .filter((d) => (folder === null ? true : folder === NONE ? !d.folderId : under(folder).includes(d.folderId ?? '')) && (!kind || d.kind === kind))
    .sort((a, b) => (sort === 'Name' ? a.name.localeCompare(b.name) : sort === 'Kind' ? a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name) : (b.date || b.createdAt).localeCompare(a.date || a.createdAt)));
  const kinds = DOC_KINDS.filter((k) => docs.some((d) => d.kind === k));

  const saveDoc = async (f: Draft) => {
    try {
      const one = await more.saveDoc({ id: f.id, name: f.name.trim(), kind: f.kind, folderId: f.folderId, link: f.link.trim(), date: f.date, companyId: isLive ? f.companyId : undefined, tags: listOf(f.tags).map((t) => t.replace(/^#/, '').toLowerCase()).slice(0, 10), note: f.note.trim() });
      setData({ folders, docs: f.id ? docs.map((d) => (d.id === one.id ? one : d)) : [one, ...docs] });
      track('doc_saved', { is_new: !f.id, kind: one.kind, with_link: !!one.link });
      setForm(null);
      return null;
    } catch (e) { return lineOf(e); }
  };
  const moveDoc = async (d: Doc, to: string) => {
    setProblem(null);
    try { const one = await more.saveDoc({ id: d.id, folderId: to }); setData({ folders, docs: docs.map((x) => (x.id === one.id ? one : x)) }); track('doc_saved', { is_new: false, kind: one.kind, with_link: !!one.link }); }
    catch (e) { setProblem(lineOf(e)); }
  };
  const removeDoc = async (d: Doc) => {
    try { await more.removeDoc(d.id); setData({ folders, docs: docs.filter((x) => x.id !== d.id) }); track('doc_removed'); return null; }
    catch (e) { return lineOf(e); }
  };
  const saveFolder = async () => {
    if (!naming) return;
    const name = naming.name.trim();
    if (!name) return setNaming(null);
    setProblem(null);
    try {
      const one = await more.saveFolder(naming.id ? { id: naming.id, name } : { name, parentId: naming.parentId });
      setData({ folders: (naming.id ? folders.map((f) => (f.id === one.id ? one : f)) : [...folders, one]).sort((a, b) => a.name.localeCompare(b.name)), docs });
      track('folder_saved', { is_new: !naming.id });
      if (!naming.id) setFolder(one.id);
      setNaming(null);
    } catch (e) { setProblem(lineOf(e)); }
  };
  const removeFolder = async (id: string) => {
    try {
      await more.removeFolder(id);
      setData({ folders: folders.filter((f) => f.id !== id).map((f) => (f.parentId === id ? { ...f, parentId: undefined } : f)), docs: docs.map((d) => (d.folderId === id ? { ...d, folderId: undefined } : d)) });
      track('folder_removed'); setFolder(null);
      return null;
    } catch (e) { return lineOf(e); }
  };

  const row = (id: string | null, name: string, n: number, icon: IconName, deep?: boolean) => (
    <Pressable key={id ?? 'all'} onPress={() => { setFolder(id); setNaming(null); }} accessibilityRole="button" accessibilityState={{ selected: folder === id }}
      style={({ hovered }: { pressed: boolean; hovered?: boolean }) => [styles.folder, deep && styles.deep, (folder === id || hovered) && { backgroundColor: theme.backgroundSelected }]}>
      <Icon name={icon} size={15} tone={folder === id ? 'text' : 'soft'} /><T size="sm" bold={folder === id} style={styles.flex} numberOfLines={1}>{name}</T><T size="xs" tone="soft">{n}</T>
    </Pressable>
  );
  const title = folder === null ? 'All documents' : folder === NONE ? 'In no folder' : picked?.name ?? 'All documents';

  return (
    <Screen title="Documents" lede="Offer letters, payslips and certificates, sorted into folders and ready when a new job asks for them."
      action={<Row><Button quiet icon="folder-plus" onPress={() => setNaming({ name: '' })}>New folder</Button><Button icon="plus" onPress={() => setForm(blank(picked?.id))}>Add a document</Button></Row>}>
      {loading && !data ? <Notice loading>Loading your documents.</Notice> : error && !data ? <Notice error={error} onRetry={reload} /> : (
        <Split sideWidth={300}
          side={<>
            <Card>
              <Label>Folders</Label>
              <View>
                {row(null, 'All documents', docs.length, 'layers')}
                {tops.map((f) => [row(f.id, f.name, docs.filter((d) => under(f.id).includes(d.folderId ?? '')).length, folder === f.id ? 'folder-minus' : 'folder'), ...inside(f.id).map((c) => row(c.id, c.name, docs.filter((d) => d.folderId === c.id).length, 'corner-down-right', true))])}
                {docs.some((d) => !d.folderId) && row(NONE, 'In no folder', docs.filter((d) => !d.folderId).length, 'inbox')}
              </View>
              {naming && (
                <Row style={styles.nowrap}>
                  <Field accessibilityLabel="Folder name" value={naming.name} onChangeText={(name) => setNaming({ ...naming, name })} onSubmitEditing={saveFolder} maxLength={80} placeholder={naming.parentId ? 'Name of the folder inside' : 'Folder name'} autoFocus box={styles.flex} />
                  <Button onPress={saveFolder}>Save</Button>
                </Row>
              )}
              {picked && !naming && (
                <Row>
                  <Pill icon="edit-2" onPress={() => setNaming({ id: picked.id, name: picked.name })}>Rename</Pill>
                  {!picked.parentId && <Pill icon="folder-plus" onPress={() => setNaming({ parentId: picked.id, name: '' })}>Folder inside</Pill>}
                </Row>
              )}
              {picked && !naming && <RemoveAsk key={picked.id} what={`the folder ${picked.name}`} note="Its documents are kept and move out of the folder." onRemove={() => removeFolder(picked.id)} />}
              {folders.length === 0 && !naming && <T size="xs" tone="soft">No folders yet. Make one for each kind of paper you keep.</T>}
            </Card>
            <Card>
              <Row gap={6}><Icon name="link" size={14} tone="soft" /><Label>Names and links, not files</Label></Row>
              <T size="sm" tone="soft">Nothing is uploaded here. A document is its name, a note and a link to where you keep the file, so you can find it in a minute. Only you see this list.</T>
            </Card>
          </>}>
          {form && <DocForm key={form.id ?? 'new'} start={form} folders={folders} onSave={saveDoc} onCancel={() => setForm(null)} />}
          {problem && <Warn>{problem}</Warn>}
          <Row style={styles.between}>
            <View><T size="lg" bold>{title}</T><T size="xs" tone="soft">{shown.length} {shown.length === 1 ? 'document' : 'documents'}{kind ? `, ${DOC_KIND_NAME[kind].toLowerCase()} only` : ''}</T></View>
            <Segmented options={SORTS} value={sort} onChange={setSort} />
          </Row>
          {kinds.length > 1 && <Row><Pill selected={!kind} onPress={() => setKind(null)}>Every kind</Pill>{kinds.map((k) => <Pill key={k} icon={KIND_ICON[k]} selected={kind === k} onPress={() => setKind(kind === k ? null : k)}>{DOC_KIND_NAME[k]}</Pill>)}</Row>}
          {shown.length === 0 ? (
            docs.length === 0
              ? <Notice icon="folder" title="No documents yet." action={<Button icon="plus" onPress={() => setForm(blank(picked?.id))}>Add a document</Button>}>Add the first one: its name, what kind it is and a link to where the file lives.</Notice>
              : <Notice icon="inbox" title="Nothing here." action={<Button quiet onPress={() => { setFolder(null); setKind(null); }}>Show every document</Button>}>No document is in this folder with that kind.</Notice>
          ) : (
            <View style={styles.grid}>
              {shown.map((d) => {
                const where = folders.find((f) => f.id === d.folderId);
                const company = work.companies.find((c) => c.id === d.companyId);
                return (
                  <Card key={d.id} style={styles.doc}>
                    <Row style={styles.docHead} gap={Spacing.two + 2}>
                      <View style={[styles.badge, { backgroundColor: KIND_TONE[d.kind] }]}><Icon name={KIND_ICON[d.kind]} size={16} color="#fff" /></View>
                      <View style={styles.flex}><T bold numberOfLines={2}>{d.name}</T><T size="xs" tone="soft" numberOfLines={1}>{[DOC_KIND_NAME[d.kind], day(d.date), company?.name].filter(Boolean).join(' · ')}</T></View>
                    </Row>
                    {d.note !== '' && <T size="sm" tone="soft" numberOfLines={3}>{d.note}</T>}
                    {d.tags.length > 0 && <Row>{d.tags.map((t) => <Pill key={t} icon="hash">{t}</Pill>)}</Row>}
                    <View style={styles.grow} />
                    <Row gap={6} style={styles.nowrap}><Icon name="folder" size={12} tone="soft" /><T size="xs" tone="soft" numberOfLines={1} style={styles.flex}>{where?.name ?? 'In no folder'}</T></Row>
                    <Row>
                      {d.link !== '' && <Outside href={d.link}>Open</Outside>}
                      <View style={styles.grow} />
                      <Drop bare hint={`Move ${d.name}`} width={240} label={<Pill icon="corner-up-right">Move</Pill>} menu={(close) => <>
                        <MenuLabel>Move to</MenuLabel>
                        {d.folderId && <MenuItem icon="inbox" onPress={() => { close(); moveDoc(d, ''); }}>No folder</MenuItem>}
                        {folders.filter((f) => f.id !== d.folderId).map((f) => <MenuItem key={f.id} icon="folder" onPress={() => { close(); moveDoc(d, f.id); }}>{f.name}</MenuItem>)}
                        {folders.length === 0 && <T size="xs" tone="soft" style={styles.menuNote}>Make a folder first.</T>}
                      </>} />
                      <Pill icon="edit-2" label={`Change ${d.name}`} onPress={() => setForm({ id: d.id, name: d.name, kind: d.kind, folderId: d.folderId ?? '', link: d.link, date: d.date, companyId: d.companyId ?? '', tags: d.tags.join(', '), note: d.note })}>Edit</Pill>
                    </Row>
                    <RemoveAsk what={d.name} onRemove={() => removeDoc(d)} />
                  </Card>
                );
              })}
            </View>
          )}
        </Split>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  grow: { flex: 1 },
  nowrap: { flexWrap: 'nowrap' },
  between: { justifyContent: 'space-between', gap: Spacing.three },
  folder: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: 7, paddingHorizontal: Spacing.two, borderRadius: 10 },
  deep: { marginLeft: Spacing.three },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three },
  doc: { flexGrow: 1, flexBasis: 260, maxWidth: 420 },
  docHead: { flexWrap: 'nowrap', alignItems: 'flex-start' },
  badge: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  menuNote: { padding: Spacing.two + 2 },
});
