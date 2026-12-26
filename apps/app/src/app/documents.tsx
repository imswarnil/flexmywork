// Documents: a file manager for the papers of a working life. Folders are tiles in the middle, with
// their files under them; the tree is on the left of a wide window, details open on the right only
// when asked for. Files are dropped anywhere. The parts are in `components/files/`; the data is
// `data/documents` (the API for a signed-in person, made-up files for a guest, who sends nothing).
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Linking, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';

import '@/components/files/files.css';
import { FileButton, canPickFiles } from '@/components/file-button';
import { FolderBadge, today } from '@/components/files/art';
import { focusKey, useDesk, type Point } from '@/components/files/desk';
import { Details } from '@/components/files/details';
import { download } from '@/components/files/download';
import { DocItem, FolderItem, ListHead, Shelf, StarterItem, type FolderInfo, type Hands } from '@/components/files/items';
import { QuickLook } from '@/components/files/look';
import { ActionMenu, Ask, MoveWindow, NameWindow, type Action } from '@/components/files/menu';
import { ALL, SOON, SORTS, childrenOf, expiryOf, fileNameFor, guessKind, matches, missingStarters, pathOf, sortDocs, starterIn, starterOf, starterPlace, under } from '@/components/files/rules';
import { Crumbs, SpaceUsed, Tree } from '@/components/files/side';
import { TransferPanel } from '@/components/files/transfers';
import { docKey, folderKey, idOfKey, isFolder, things, useFiles } from '@/components/files/use-files';
import { useKept } from '@/components/files/use-kept';
import { useTransfers } from '@/components/files/use-transfers';
import { Icon } from '@/components/icon';
import { Drop, IconButton, MenuItem, Sheet } from '@/components/popover';
import { Button, Card, Field, Label, Notice, Pill, Row, Screen, Segmented, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Doc } from '@/data/documents';
import { DOC_KINDS, DOC_KIND_NAME, type DocKind } from '@/data/more';
import { FILE_RULES, useWorkData } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { useLive } from '@/lib/session';

const VIEWS = ['Grid', 'List'] as const;
const ORDER = { Newest: 'Newest first', Name: 'By name', Kind: 'By kind', Size: 'Largest first' } as const;
const SHOWN = ['yes', 'no'] as const;
const NONE: never[] = [];
const still = { dataSet: { still: '' } } as object;   // beside the files: no selection starts here
type Open = { what: 'folder'; into: string; moving?: string[] } | { what: 'link'; into: string } | { what: 'move'; keys: string[] } | { what: 'remove'; keys: string[] };

export default function Documents() {
  const theme = useTheme();
  const isLive = useLive();
  const width = useWindowDimensions().width;
  const narrow = width < 640, treeFits = width >= 1080, panelFits = width >= 1280;
  const desk = useFiles();
  const up = useTransfers(desk);
  const { companies } = useWorkData();
  const [place, setPlace] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [anchor, setAnchor] = useState<string>();
  const [picking, setPicking] = useState(false);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<DocKind | null>(null);
  const [view, setView] = useKept('fmw-files-view', VIEWS, 'Grid');
  const [sort, setSort] = useKept('fmw-files-sort', SORTS, 'Newest');
  const [ideas, setIdeas] = useKept('fmw-files-ideas', SHOWN, 'yes');
  const [flip, setFlip] = useState(false);
  const [menu, setMenu] = useState<{ at: Point; key: string | null } | null>(null);
  const [open, setOpen] = useState<Open | null>(null);
  const [look, setLook] = useState<string | null>(null);
  const [details, setDetails] = useState<string | null>(null);
  const dirty = useRef(false);
  const [onDirty] = useState(() => (d: boolean) => { dirty.current = d; });
  const [hover, setHover] = useState<{ into: string | null } | null>(null);
  const root = useRef<ComponentRef<typeof View>>(null);
  const focused = useIsFocused();

  const folders = desk.data?.folders ?? NONE, docs = desk.data?.docs ?? NONE;
  const files = useMemo(() => new Map((desk.data?.files ?? []).map((f) => [f.id, f])), [desk.data?.files]);
  const canUpload = desk.data?.on !== false;
  const row = narrow || view === 'List';

  // ---- Where we are, and what is here ----
  // A placeholder that has become a real folder, or a folder that is gone, is read as what it is now.
  const starter = starterIn(place);
  const real = starter ? folders.find((f) => f.name.trim().toLowerCase() === starter.name.toLowerCase()) : undefined;
  const here = real ? real.id : place.startsWith('*') || folders.some((f) => f.id === place) ? place : '';
  const ghost = real ? undefined : starter;
  const nameOf = (id?: string) => (id ? folders.find((f) => f.id === id)?.name : undefined) ?? 'Documents';
  const hereName = ghost?.name ?? (here === ALL ? 'All files' : here === SOON ? 'Runs out soon' : nameOf(here));
  const into = here === ALL || here === SOON ? '' : ghost ? starterPlace(ghost.name) : here;
  const companyOf = (d: Doc) => companies.find((c) => c.id === d.companyId)?.name ?? '';
  const isSoon = (d: Doc) => { const e = expiryOf(d.expires, today()); return !!e && e.state !== 'later'; };
  const sizeOf = (d: Doc) => files.get(d.fileId ?? '')?.size ?? 0;
  const inOrder = (all: Doc[]) => sortDocs(all, sort, flip, sizeOf);
  const finding = q.trim() !== '' || kind !== null;
  const scope = here.startsWith('*') || !here ? null : under(folders, here);
  const infoOf = (folder: FolderInfo['folder'], where?: string): FolderInfo => ({ folder, where, files: docs.filter((d) => d.folderId === folder.id).length, folders: childrenOf(folders, folder.id).length });
  const nice = (a: FolderInfo['folder'], b: FolderInfo['folder']) => a.name.localeCompare(b.name, undefined, { numeric: true });

  let shownFolders: FolderInfo[] = [];
  const sections: { title: string; docs: Doc[]; where?: boolean }[] = [];
  if (finding) {
    const inScope = docs.filter((d) => (!kind || d.kind === kind) && (here === SOON ? isSoon(d) : !scope || scope.includes(d.folderId ?? '')) && !ghost);
    sections.push({ title: 'Found', where: true, docs: inOrder(inScope.filter((d) => matches(d, q, `${DOC_KIND_NAME[d.kind]} ${companyOf(d)} ${nameOf(d.folderId)} ${files.get(d.fileId ?? '')?.name ?? ''}`))) });
    if (!kind && here !== SOON) shownFolders = folders.filter((f) => f.id !== here && (!scope || scope.includes(f.id)) && matches({ name: f.name, note: '', tags: [] }, q)).sort(nice).map((f) => infoOf(f, `In ${nameOf(f.parentId)}`));
  } else if (here === ALL) sections.push({ title: 'All files', where: true, docs: inOrder(docs) });
  else if (here === SOON) sections.push({ title: 'Runs out soon', where: true, docs: [...docs].filter(isSoon).sort((a, b) => a.expires.localeCompare(b.expires)) });
  else if (!ghost) {
    shownFolders = childrenOf(folders, here).sort(nice).map((f) => infoOf(f));
    const loose = docs.filter((d) => (here ? d.folderId === here : !d.folderId || !folders.some((f) => f.id === d.folderId)));
    if (loose.length) sections.push({ title: here ? 'Files' : 'Not in a folder', docs: inOrder(loose) });
    // At the top, the newest from every folder too, so a file added yesterday is one step away.
    const recent = here ? [] : sortDocs(docs.filter((d) => !loose.includes(d)), 'Newest', false, sizeOf).slice(0, 6);
    if (recent.length) sections.push({ title: 'Recently added', docs: recent, where: true });
  }
  const starters = !here && !ghost && !finding && ideas === 'yes' ? missingStarters(folders) : [];
  // In the grid the placeholders stand beside the real folders. In a list with files they go last, so the files stay near.
  const ideasLast = row && sections.length > 0;
  const shownDocs = sections.flatMap((s) => s.docs);
  const order = [...shownFolders.map((f) => folderKey(f.folder.id)), ...shownDocs.map((d) => docKey(d.id))];
  const chosen = picked.filter((k) => order.includes(k));
  const pickedSet = new Set(chosen);
  const soonCount = docs.filter(isSoon).length;
  const empty = !finding && order.length === 0;

  // ---- Doing things ----
  const go = (to: string) => { setPlace(to); setPicked([]); setPicking(false); setRenaming(null); setQ(''); setKind(null); };
  const docOf = (key: string) => (isFolder(key) ? undefined : docs.find((d) => d.id === idOfKey(key)));
  const nameOfKey = (key: string) => docOf(key)?.name ?? nameOf(idOfKey(key));
  const say = (text: string, bad = false) => desk.setSaid({ text, bad });
  const pick = (keys: string[]) => {
    setPicked(keys);
    const one = keys.length === 1 ? docOf(keys[0]) : undefined;
    if (one && details && panelFits && !dirty.current) setDetails(one.id);   // the open panel follows the selection
  };
  const openKey = (key: string) => {
    if (isFolder(key)) { go(idOfKey(key)); return; }
    const d = docOf(key);
    if (!d) return;
    if (!d.fileId && d.link) Linking.openURL(d.link).catch(() => {}); else setLook(d.id);
  };
  const save = async (some: Doc[]) => {
    let bad: string | null = null;
    for (const d of some.filter((x) => x.fileId)) {
      const f = files.get(d.fileId!);
      try { await download(await desk.repo.fileUrl(d.fileId!), fileNameFor(d.name, f?.type ?? '', f?.name)); } catch (e) { bad = lineOf(e); }
    }
    if (bad) say(bad, true);
  };
  const copyLink = async (d: Doc) => {
    try { await navigator.clipboard.writeText(d.link); say('Link copied.'); } catch { say('The browser did not let us copy it. Open the details and copy it from there.', true); }
  };
  const addFiles = (list: File[], to: string | null, left = 0) => {
    if (!canUpload) { say('Files are not switched on yet. You can add a link for now.', true); return; }
    if (left) say('Whole folders cannot be added yet. Open the folder and drop the files in it.', true);
    if (list.length) up.start(list, to ?? into);
  };
  const finishRename = (key: string, name: string | null) => { setRenaming(null); if (name !== null) desk.rename(key, name); if (Platform.OS === 'web') setTimeout(() => focusKey(key), 30); };
  const tick = (key: string) => { setPicking(true); setAnchor(key); pick(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]); };

  /** The same actions for the right click, the "more" button, the phone's sheet and the bar over a selection. */
  const actionsFor = (keys: string[]): Action[] => {
    const some = keys.map(docOf).filter((d): d is Doc => !!d), one = keys.length === 1 ? keys[0] : null, d = some[0];
    const out: Action[] = [];
    if (one) out.push({ label: 'Open', icon: d ? (d.fileId ? 'eye' : 'external-link') : 'folder', run: () => openKey(one) });
    if (some.some((x) => x.fileId)) out.push({ label: keys.length > 1 ? 'Download the files' : 'Download', icon: 'download', run: () => { save(some); } });
    if (one) out.push({ label: 'Rename', icon: 'edit-2', run: () => setRenaming(one) });
    out.push({ label: 'Move to', icon: 'corner-up-right', run: () => setOpen({ what: 'move', keys }) });
    if (one && !d) out.push({ label: 'New folder inside', icon: 'folder-plus', run: () => setOpen({ what: 'folder', into: idOfKey(one) }) });
    if (one && d?.link) out.push({ label: 'Copy link', icon: 'link', run: () => { copyLink(d); } });
    if (one && d) out.push({ label: 'Details', icon: 'info', run: () => setDetails(d.id) });
    out.push({ label: 'Remove', icon: 'trash-2', danger: true, run: () => setOpen({ what: 'remove', keys }) });
    return out;
  };
  const pageActions: Action[] = [
    { label: 'New folder', icon: 'folder-plus', run: () => setOpen({ what: 'folder', into }) },
    { label: 'Add a link', icon: 'link', run: () => setOpen({ what: 'link', into }) },
    ...(order.length ? [{ label: narrow ? 'Select' : 'Select all', icon: 'check-square' as const, run: () => { setPicking(true); if (!narrow) pick(order); } }] : []),
    // On a phone the order lives in this menu, so the line above the files stays one line.
    ...(narrow && docs.length > 1 ? SORTS.map((k) => ({ label: `Order: ${ORDER[k].toLowerCase()}`, icon: k === sort ? 'check' as const : 'bar-chart-2' as const, run: () => { setSort(k); setFlip(false); } })) : []),
    { label: ideas === 'yes' ? 'Hide suggested folders' : 'Show suggested folders', icon: ideas === 'yes' ? 'eye-off' : 'eye', run: () => setIdeas(ideas === 'yes' ? 'no' : 'yes') },
  ];

  const step = (key: string, extend: boolean) => {
    if (!extend || !anchor) { setAnchor(key); pick([key]); return; }
    const a = order.indexOf(anchor), b = order.indexOf(key);
    pick(a < 0 ? [key] : order.slice(Math.min(a, b), Math.max(a, b) + 1));
  };
  const last = chosen.at(-1);
  useDesk(root, {
    on: focused && !open && !look && !menu && !renaming,
    selected: chosen,
    onClick: (key, how) => {
      if (how.touch && !picking) { openKey(key); return; }
      if (how.flip || how.touch) { setAnchor(key); pick(chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]); return; }
      if (how.span) { step(key, true); return; }
      if (isFolder(key)) { openKey(key); return; }
      setAnchor(key); setPicking(false); pick([key]);
    },
    onOpen: openKey, onHold: tick, onBox: pick, onClear: () => { pick([]); setPicking(false); },
    can: (keys, to) => !desk.cannotMove(keys, to) && !keys.includes(folderKey(to)),
    liftText: (keys) => (keys.length === 1 ? nameOfKey(keys[0]) : `${keys.length} selected`),
    onMove: (keys, to) => { desk.move(keys, to); pick([]); },
    onHover: setHover, onFiles: addFiles,
    onMenu: (key, at) => { if (key && !chosen.includes(key)) { setAnchor(key); pick([key]); } setMenu({ at, key }); },
    onStep: step,
    onKey: (what) => {
      if (what === 'all') { pick(order); return; }
      if (what === 'undo') { desk.undo(); return; }
      if (what === 'escape') { if (chosen.length || picking) { pick([]); setPicking(false); } else if (details) setDetails(null); return; }
      if (!last) return;
      if (what === 'open') openKey(last);
      if (what === 'rename' && chosen.length === 1) setRenaming(last);
      if (what === 'remove') setOpen({ what: 'remove', keys: chosen });
    },
  });
  // What was said goes away by itself; something with an undo stays a little longer.
  const { said, setSaid } = desk;
  useEffect(() => { if (!said) return; const t = setTimeout(() => setSaid(null), said.undo || said.bad ? 9000 : 4000); return () => clearTimeout(t); }, [said, setSaid]);

  const hands: Hands = { picked: pickedSet, reach: last ?? order[0], picking, renaming, narrow, onTick: tick, onRenamed: finishRename, onOpen: openKey, onHold: tick, onMore: (key, at) => setMenu({ at, key }) };
  const uploadButton = (words: string, name: string, quiet = false) => <FileButton name={name} multiple quiet={quiet} accept={FILE_RULES.document.types} disabled={!canUpload || !canPickFiles || !desk.data} onFiles={(all) => addFiles(all, null)}>{words}</FileButton>;
  const shown = details ? docs.find((d) => d.id === details) : undefined;
  const whereOf = (d: Doc) => pathOf(folders, d.folderId ?? '').map((f) => f.name).join(' / ') || 'Documents';
  const panel = shown && <Details key={`${shown.id}|${shown.name}|${shown.kind}`} doc={shown} file={files.get(shown.fileId ?? '')} where={whereOf(shown)} companies={companies} desk={desk} canUpload={canUpload} onDirty={onDirty} onClose={panelFits ? () => setDetails(null) : undefined} />;
  const looked = look ? docs.find((d) => d.id === look) : undefined;
  const lookList = looked && !shownDocs.some((d) => d.id === looked.id) ? [looked] : shownDocs.filter((d) => d.fileId || d.id === look);
  const space = desk.data?.space;
  const guestNote = isLive ? undefined : 'Guest mode: what you add stays in this tab and is sent nowhere.';
  const asked = open?.what === 'remove' ? open.keys : NONE as string[];
  const askedDocs = asked.map(docOf).filter((d): d is Doc => !!d), askedFolders = asked.filter(isFolder);
  const hoverName = hover ? (hover.into === null ? hereName === 'All files' || hereName === 'Runs out soon' ? 'Documents' : hereName : starterIn(hover.into)?.name ?? nameOf(hover.into)) : '';

  const dropArea = (title: string, text: string, icon: ReactNode) => (
    <View style={[styles.drop, narrow && styles.dropNarrow, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>
      {icon}
      <T bold size="lg" style={styles.center}>{title}</T>
      <T size="sm" tone="soft" style={[styles.center, styles.tip]}>{text}</T>
      <Row style={styles.dropRow}>{uploadButton('Choose files', 'doc-empty')}<Button quiet icon="link" onPress={() => setOpen({ what: 'link', into })}>Add a link</Button></Row>
      <T size="xs" tone="soft" style={styles.center}>{canUpload ? `${canPickFiles && !narrow ? 'Or drop them here. ' : ''}${FILE_RULES.document.says}.` : 'Files are not switched on yet. You can add links for now.'}</T>
    </View>
  );
  const ideasHead = (text: string) => <Row style={styles.between}><Label>{text}</Label><Pill icon="eye-off" label="Hide the suggested folders" onPress={() => setIdeas('no')}>Hide suggestions</Pill></Row>;
  const starterItems = starters.map((s) => <StarterItem key={s.name} starter={s} row={row} onOpen={() => go(starterPlace(s.name))} />);
  const kindsHere = DOC_KINDS.filter((k) => docs.some((d) => d.kind === k));

  return (
    <View ref={root} style={styles.page} {...({ dataSet: picking ? { picking: '' } : {} } as object)}>
      <Screen title="Documents" lede={narrow ? 'Your papers, private and in one place.' : 'Offer letters, payslips, certificates and IDs. Private, in one place, ready when a new job asks for them.'}
        action={<Row>
          <Button quiet icon="folder-plus" onPress={() => setOpen({ what: 'folder', into })} disabled={!desk.data}>New folder</Button>
          {uploadButton('Upload files', 'doc-files')}
        </Row>}>
        {desk.loading && !desk.data ? <Notice loading>Loading your documents.</Notice> : desk.error && !desk.data ? <Notice error={desk.error} onRetry={desk.reload} /> : (
          <View style={styles.columns} {...({ dataSet: { canvas: '' } } as object)}>
            {treeFits && <View style={styles.side} {...still}>
              <Card pad={false} style={styles.treeCard}><Tree folders={folders} place={here} soon={soonCount} all={docs.length} count={(id) => { const deep = under(folders, id); return docs.filter((d) => deep.includes(d.folderId ?? '')).length; }} onGo={go} /></Card>
              {space && <SpaceUsed space={space} note={guestNote} />}
            </View>}
            <View style={styles.main}>
              <Row style={styles.bar} gap={Spacing.two + 2}>
                <View style={[styles.crumbs, narrow && styles.whole]}><Crumbs folders={folders} place={ghost ? place : here} onGo={go} /></View>
                {chosen.length > 0 || picking ? (
                  // The path stays where it is, so things can still be dropped on it while they are picked.
                  <Row gap={Spacing.two} style={[styles.picked, narrow && styles.whole, { backgroundColor: theme.backgroundSelected }]}>
                    <IconButton icon="x" size={30} label="Clear the selection" onPress={() => { pick([]); setPicking(false); }} />
                    <T size="sm" bold style={narrow && styles.flex} accessibilityLiveRegion="polite">{chosen.length} selected</T>
                    {chosen.length < order.length && <Pill onPress={() => pick(order)}>Select all</Pill>}
                    {chosen.length > 0 && actionsFor(chosen).filter((a) => /^(Move|Download|Remove|Details)/.test(a.label)).map((a) => (width < 1280 || panel || chosen.length === 1 ? <IconButton key={a.label} icon={a.icon} size={32} label={a.label} onPress={a.run} /> : <Button key={a.label} quiet danger={a.danger} icon={a.icon} onPress={a.run}>{a.label.replace(' the files', '')}</Button>))}
                  </Row>
                ) : (
                  <>
                  <View style={[styles.search, narrow && styles.searchNarrow]}>
                    <View style={styles.searchIcon} pointerEvents="none"><Icon name="search" size={14} tone="soft" /></View>
                    <Field accessibilityLabel={`Search in ${hereName}`} value={q} onChangeText={setQ} placeholder={narrow ? 'Search' : here && !here.startsWith('*') ? `Search in ${hereName}` : 'Search documents'} maxLength={80} style={styles.searchBox} onKeyPress={(e) => { if (e.nativeEvent.key === 'Escape') setQ(''); }} />
                    {q !== '' && <View style={styles.searchClear}><IconButton icon="x" size={26} label="Clear the search" onPress={() => setQ('')} /></View>}
                  </View>
                  {kindsHere.length > 1 && <Drop icon="filter" width={210} hint={`Kind: ${kind ? DOC_KIND_NAME[kind] : 'every kind'}`} label={kind ? DOC_KIND_NAME[kind] : 'Every kind'} menu={(close) => <>
                    <MenuItem selected={!kind} onPress={() => { setKind(null); close(); }}>Every kind</MenuItem>
                    {kindsHere.map((k) => <MenuItem key={k} selected={kind === k} onPress={() => { setKind(k); setPicked([]); close(); }}>{DOC_KIND_NAME[k]}</MenuItem>)}
                  </>} />}
                  {docs.length > 1 && !narrow && <Drop icon="bar-chart-2" width={190} hint={`Order: ${sort}${flip ? ', turned round' : ''}`} label={ORDER[sort]} menu={(close) => <>
                    {SORTS.map((s) => <MenuItem key={s} selected={sort === s} onPress={() => { setSort(s); setFlip(false); close(); }}>{ORDER[s]}</MenuItem>)}
                    <MenuItem icon="repeat" onPress={() => { setFlip(!flip); close(); }}>Turn the order round</MenuItem>
                  </>} />}
                  {!narrow && <Segmented options={VIEWS} value={view} onChange={setView} icons={{ Grid: 'grid', List: 'list' }} compact />}
                  <Drop bare hint="More for this page" width={230} label={<View style={styles.dots}><Icon name="more-horizontal" size={18} tone="soft" /></View>} menu={(close) => pageActions.map((a) => <MenuItem key={a.label} icon={a.icon} onPress={() => { close(); a.run(); }}>{a.label}</MenuItem>)} />
                  </>
                )}
              </Row>

              {empty && !here && !ghost && dropArea(narrow ? 'Add your first papers' : 'Drop your first papers here', starters.length ? 'We name and sort each one from its file, and you can change it. Or start with a folder below.' : 'Offer letters, payslips, certificates, IDs. Only you can open them.', <Icon name="upload-cloud" size={30} tone="soft" />)}

              {(shownFolders.length > 0 || (starters.length > 0 && !ideasLast)) && <View style={styles.section}>
                {starters.length > 0 && !ideasLast ? ideasHead(shownFolders.length ? 'Folders' : 'Folders to start with') : <Label>Folders</Label>}
                <Shelf row={row} label="Folders" after={ideasLast || !starters.length ? undefined : starterItems}>{shownFolders.length ? shownFolders.map((f) => <FolderItem key={f.folder.id} info={f} hands={hands} row={row} />) : undefined}</Shelf>
              </View>}

              {sections.filter((s) => s.docs.length > 0).map((s, i) => <View key={s.title} style={styles.section}>
                <Row style={styles.between}><Label>{finding ? `${things(s.docs.length)} found` : s.title}</Label></Row>
                {row && !narrow && i === 0 && !(sections.length > 1 && !here) && here !== SOON && <ListHead sort={sort} flip={flip} onSort={(k) => { if (k === sort) setFlip(!flip); else { setSort(k); setFlip(false); } }} />}
                <Shelf row={row} label={s.title}>{s.docs.map((d) => <DocItem key={d.id} doc={d} file={files.get(d.fileId ?? '')} where={s.where ? nameOf(d.folderId) : undefined} hands={hands} row={row} />)}</Shelf>
              </View>)}

              {empty && (ghost || (here && !here.startsWith('*'))) && dropArea(ghost ? ghost.name : `${hereName} is empty`, (ghost ?? starterOf(hereName))?.tip ?? 'Add files to it, or drag some here from another folder.', <FolderBadge name={hereName} size={52} starter={!!ghost} />)}
              {empty && here === ALL && <Notice icon="layers" title="No files yet." action={uploadButton('Upload files', 'doc-all')}>Everything you add shows up here, whichever folder it is in.</Notice>}
              {empty && here === SOON && <Notice icon="clock" title="Nothing runs out soon.">Set the day a passport, visa or certificate runs out in its details, and it shows up here three months before.</Notice>}
              {finding && order.length === 0 && <Notice icon="search" title="Nothing found." action={<Button quiet onPress={() => { setQ(''); setKind(null); }}>Show everything here</Button>}>{q.trim() ? `No document or folder in ${hereName} matches “${q.trim()}”${kind ? ` with the kind ${DOC_KIND_NAME[kind]}` : ''}.` : `There is no ${DOC_KIND_NAME[kind!].toLowerCase()} in ${hereName}.`}</Notice>}

              {ideasLast && starters.length > 0 && <View style={styles.section}>{ideasHead('More folders you may want')}<Shelf row={row} label="Folders" after={starterItems} /></View>}
              {!treeFits && space && <SpaceUsed space={space} note={guestNote} />}
            </View>
            {panelFits && panel && <View style={styles.panel} {...still}><Card>{panel}</Card></View>}
          </View>
        )}
      </Screen>

      {hover && <View pointerEvents="none" style={[styles.over, { borderColor: '#ff5a1f' }]}><View style={[styles.overSays, { backgroundColor: theme.text }]}><Icon name="upload-cloud" size={16} color={theme.background} /><T size="sm" bold style={{ color: theme.background }}>Drop to add to {hoverName}</T></View></View>}
      {said && <View {...({ dataSet: { rise: '' } } as object)} role={said.bad ? 'alert' : 'status'} style={[styles.said, up.items.length > 0 && (narrow ? styles.saidHigh : styles.saidLeft), { backgroundColor: theme.text }]}>
        <Icon name={said.bad ? 'alert-triangle' : 'check'} size={15} color={theme.background} />
        <T size="sm" style={[styles.saidText, { color: theme.background }]}>{said.text}</T>
        {said.undo && <T size="sm" bold accessibilityRole="button" onPress={() => { desk.undo(); }} style={[styles.undo, { color: theme.background }]}>Undo</T>}
        <T size="sm" accessibilityRole="button" accessibilityLabel="Close this message" onPress={() => setSaid(null)}><Icon name="x" size={14} color={theme.background} /></T>
      </View>}
      <TransferPanel up={up} desk={desk} narrow={narrow} />

      <ActionMenu at={menu?.at ?? null} sheet={narrow} onClose={() => setMenu(null)} title={menu?.key ? (chosen.length > 1 && chosen.includes(menu.key) ? `${chosen.length} selected` : nameOfKey(menu.key)) : undefined} actions={menu ? (menu.key ? actionsFor(chosen.length > 1 && chosen.includes(menu.key) ? chosen : [menu.key]) : pageActions) : []} />
      {!panelFits && panel && <Sheet open onClose={() => setDetails(null)} title="Details" icon="info" width={380}><View style={styles.sheetPad}>{panel}</View></Sheet>}
      {open?.what === 'folder' && <NameWindow sheet={narrow} title={open.into && !open.into.startsWith('*') ? `New folder in ${nameOf(open.into)}` : 'New folder'} yes={open.moving ? 'Make it and move here' : 'Make folder'} placeholder="Like: Visa papers" onClose={() => setOpen(null)}
        run={async (name) => { const one = await desk.newFolder(name, open.into); if (typeof one === 'string') return one; if (open.moving) { await desk.move(open.moving, one.id); pick([]); } else say(`Made ${one.name}.`); return null; }} />}
      {open?.what === 'link' && <NameWindow sheet={narrow} link title="Add a link" yes="Add it" placeholder="Like: Reference letter" onClose={() => setOpen(null)}
        run={async (name, link) => { try { await desk.addDoc({ name, link, kind: guessKind(name, hereName) }, open.into); say('Added.'); return null; } catch (e) { return lineOf(e); } }} />}
      {open?.what === 'move' && <MoveWindow sheet={narrow} title={open.keys.length === 1 ? `Move ${nameOfKey(open.keys[0])}` : `Move ${open.keys.length} to`} folders={folders} onClose={() => setOpen(null)}
        from={fromOf(open.keys)} problem={(to) => desk.cannotMove(open.keys, to)} onMove={(to) => { desk.move(open.keys, to); pick([]); }} onNew={() => setOpen({ what: 'folder', into: '', moving: open.keys })} />}
      {open?.what === 'remove' && <Ask sheet={narrow} title={asked.length === 1 ? `Remove ${nameOfKey(asked[0])}?` : `Remove ${askedFolders.length === 0 ? things(asked.length) : askedDocs.length === 0 ? things(asked.length, 'folder') : `these ${asked.length}`}?`} yes="Remove" busyText="Removing."
        text={[askedDocs.some((d) => d.fileId) && (askedDocs.length === 1 ? 'The file is deleted for good. This cannot be undone.' : `${things(askedDocs.length)} ${askedDocs.length === 1 ? 'is' : 'are'} deleted for good. This cannot be undone.`), askedDocs.length > 0 && !askedDocs.some((d) => d.fileId) && 'Only our note of it goes. What it links to stays where it is.', askedFolders.length > 0 && `${askedFolders.length === 1 ? 'The folder goes' : 'The folders go'}. What is inside is kept and moves up one step.`].filter(Boolean).join(' ')}
        run={() => desk.remove(asked)} onClose={() => { setOpen(null); }} />}
      {looked && <QuickLook docs={lookList} id={looked.id} files={files} fileUrl={desk.repo.fileUrl} narrow={narrow} onGo={(id) => { setLook(id); if (!narrow) { pick([docKey(id)]); setAnchor(docKey(id)); } }} onClose={() => { setLook(null); if (Platform.OS === 'web') setTimeout(() => focusKey(docKey(looked.id)), 30); }} onDownload={(d) => { save([d]); }} onDetails={(d) => { setLook(null); setDetails(d.id); }} />}
    </View>
  );

  /** The one folder all of these are in, or a mark that fits none. */
  function fromOf(keys: string[]) {
    const all = new Set(keys.map((k) => (isFolder(k) ? folders.find((f) => f.id === idOfKey(k))?.parentId : docOf(k)?.folderId) ?? ''));
    return all.size === 1 ? [...all][0] : '*many';
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  page: { flex: 1, minHeight: 0 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: Spacing.three + 4 },
  side: { width: 226, gap: Spacing.two + 4 },
  treeCard: { padding: 6 },
  main: { flex: 1, minWidth: 0, gap: Spacing.three + 4, minHeight: 480, paddingBottom: Spacing.five },
  panel: { width: 292 },
  bar: { minHeight: 46, alignItems: 'center' },
  picked: { borderRadius: 14, paddingHorizontal: Spacing.two, paddingVertical: 4, minHeight: 42 },
  crumbs: { flexGrow: 1, flexShrink: 1, minWidth: 140 },
  whole: { flexBasis: '100%' },
  search: { width: 200, justifyContent: 'center' },
  searchNarrow: { flexGrow: 1, width: 150 },
  searchIcon: { position: 'absolute', left: 12, zIndex: 1 },
  searchBox: { paddingLeft: 34, paddingRight: 32, paddingVertical: 7, borderRadius: 999, fontSize: 13 },
  searchClear: { position: 'absolute', right: 6 },
  dots: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  section: { gap: Spacing.two + 4 },
  between: { justifyContent: 'space-between' },
  drop: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: 20, alignItems: 'center', gap: Spacing.two + 2, paddingVertical: 28, paddingHorizontal: Spacing.four },
  dropNarrow: { paddingVertical: Spacing.four },
  dropRow: { justifyContent: 'center', paddingVertical: 4 },
  tip: { maxWidth: 440 },
  center: { textAlign: 'center' },
  over: { ...StyleSheet.absoluteFill, margin: 8, borderWidth: 2, borderStyle: 'dashed', borderRadius: 18, justifyContent: 'flex-end', alignItems: 'center', paddingBottom: Spacing.four, zIndex: 35 },
  overSays: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, borderRadius: 999, paddingVertical: 10, paddingHorizontal: Spacing.three + 4 },
  said: { position: 'absolute', bottom: Spacing.three, alignSelf: 'center', maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, borderRadius: 14, paddingVertical: 10, paddingHorizontal: Spacing.three, zIndex: 32 },
  saidLeft: { alignSelf: 'flex-start', left: Spacing.three, maxWidth: '50%' },
  saidHigh: { bottom: undefined, top: Spacing.two },
  saidText: { flexShrink: 1 },
  undo: { textDecorationLine: 'underline' },
  sheetPad: { flex: 1, padding: Spacing.three, ...({ overflowY: 'auto' } as object) },
});
