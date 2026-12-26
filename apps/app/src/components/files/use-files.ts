// The folders and documents on screen and everything that can be done to them. A move or a new name
// shows at once and is saved behind it; when saving fails it goes back and says so. Moves and names can
// be undone. Things are named by a key: `f:<id>` is a folder, `d:<id>` a document.
import { useEffect, useRef, useState } from 'react';

import { useDocuments, type Doc, type DocDraft, type Folder, type Listing } from '@/data/documents';
import type { FileRow } from '@/data/next';
import { lineOf, useLoad } from '@/data/use-load';
import { track } from '@/lib/analytics';

import { moveProblem, starterIn } from './rules';

export type Said = { text: string; bad?: boolean; undo?: boolean };
export const folderKey = (id: string) => `f:${id}`, docKey = (id: string) => `d:${id}`;
export const isFolder = (key: string) => key.startsWith('f:');
export const idOfKey = (key: string) => key.slice(2);
export const things = (n: number, what = 'file') => `${n} ${what}${n === 1 ? '' : 's'}`;
/** Runs `job` on every one, a few at a time, and answers what went wrong. */
async function each<X>(all: X[], job: (x: X) => Promise<unknown>, atOnce = 4): Promise<{ one: X; line: string }[]> {
  const left = [...all], bad: { one: X; line: string }[] = [];
  const worker = async () => { for (let one = left.shift(); one !== undefined; one = left.shift()) { try { await job(one); } catch (e) { bad.push({ one, line: lineOf(e) }); } } };
  await Promise.all(Array.from({ length: atOnce }, worker));
  return bad;
}

export function useFiles() {
  const repo = useDocuments();
  const { data, setData, loading, error, reload } = useLoad(() => repo.list());
  const now = useRef<Listing | null>(null);
  useEffect(() => { now.current = data; }, [data]);
  const [said, setSaid] = useState<Said | null>(null);
  const undos = useRef<{ text: string; run: () => Promise<string | null> }[]>([]);
  const making = useRef(new Map<string, Promise<string>>());

  // Every change goes through here, so two in a row never lose one another.
  const change = (f: (l: Listing) => Listing) => { if (!now.current) return; now.current = f(now.current); setData(now.current); };
  const setDoc = (id: string, patch: Partial<Doc>) => change((l) => ({ ...l, docs: l.docs.map((d) => (d.id === id ? { ...d, ...patch } : d)) }));
  const setFolder = (id: string, patch: Partial<Folder>) => change((l) => ({ ...l, folders: l.folders.map((f) => (f.id === id ? { ...f, ...patch } : f)) }));
  const remember = (text: string, run: () => Promise<string | null>) => { undos.current = [...undos.current.slice(-19), { text, run }]; setSaid({ text, undo: true }); };

  const placeAll = async (docs: { id: string; to: string }[], folders: { id: string; to: string }[]) => {
    const l = now.current!;
    const was = new Map([...docs.map((d) => [docKey(d.id), l.docs.find((x) => x.id === d.id)?.folderId ?? ''] as const), ...folders.map((f) => [folderKey(f.id), l.folders.find((x) => x.id === f.id)?.parentId ?? ''] as const)]);
    docs.forEach((d) => setDoc(d.id, { folderId: d.to || undefined }));
    folders.forEach((f) => setFolder(f.id, { parentId: f.to || undefined }));
    // Folders one after another: the API checks each against where the others are.
    const bad = [
      ...(await each(folders, (f) => repo.saveFolder({ id: f.id, parentId: f.to }), 1)).map((b) => { setFolder(b.one.id, { parentId: was.get(folderKey(b.one.id)) || undefined }); return b.line; }),
      ...(await each(docs, (d) => repo.saveDoc({ id: d.id, folderId: d.to }))).map((b) => { setDoc(b.one.id, { folderId: was.get(docKey(b.one.id)) || undefined }); return b.line; }),
    ];
    return { was, bad };
  };

  /** The real folder for a place: a starter folder is made the first time it is used. */
  const ensure = async (place: string): Promise<string> => {
    const starter = starterIn(place);
    if (!starter) return place.startsWith('*') ? '' : place;
    const have = now.current?.folders.find((f) => f.name.trim().toLowerCase() === starter.name.toLowerCase());
    if (have) return have.id;
    const busy = making.current.get(starter.name);
    if (busy) return busy;
    const one = repo.saveFolder({ name: starter.name }).then((f) => { change((l) => ({ ...l, folders: [...l.folders, f] })); track('folder_saved', { is_new: true }); return f.id; });
    making.current.set(starter.name, one);
    one.finally(() => making.current.delete(starter.name)).catch(() => {});
    return one;
  };

  /** Null when the move may start, or why not. */
  const cannotMove = (keys: string[], to: string) => (now.current ? moveProblem(now.current.folders, keys.filter(isFolder).map(idOfKey), to.startsWith('*') ? '' : to) : 'Still loading.');

  const move = async (keys: string[], place: string) => {
    const problem = cannotMove(keys, place);
    if (problem) { setSaid({ text: problem, bad: true }); return; }
    let to = '';
    try { to = await ensure(place); } catch (e) { setSaid({ text: lineOf(e), bad: true }); return; }
    const l = now.current!;
    const docs = keys.filter((k) => !isFolder(k)).map(idOfKey).filter((id) => l.docs.some((d) => d.id === id && (d.folderId ?? '') !== to));
    const folders = keys.filter(isFolder).map(idOfKey).filter((id) => id !== to && l.folders.some((f) => f.id === id && (f.parentId ?? '') !== to));
    const count = docs.length + folders.length;
    if (!count) return;
    const { was, bad } = await placeAll(docs.map((id) => ({ id, to })), folders.map((id) => ({ id, to })));
    if (docs.length) track('doc_saved', { is_new: false, kind: 'moved', with_link: false });
    if (bad.length === count) { setSaid({ text: bad[0], bad: true }); return; }
    const where = now.current!.folders.find((f) => f.id === to)?.name ?? 'Documents';
    const what = count === 1 ? (docs.length ? now.current!.docs.find((d) => d.id === docs[0])?.name : now.current!.folders.find((f) => f.id === folders[0])?.name) ?? 'it' : docs.length === count ? things(count) : folders.length === count ? things(count, 'folder') : things(count, 'thing');
    remember(`Moved ${what} to ${where}.${bad.length ? ` ${bad.length} could not be moved.` : ''}`, async () => {
      const back = await placeAll(docs.map((id) => ({ id, to: was.get(docKey(id)) ?? '' })), folders.map((id) => ({ id, to: was.get(folderKey(id)) ?? '' })));
      return back.bad[0] ?? null;
    });
  };

  const setName = async (key: string, name: string): Promise<string | null> => {
    const id = idOfKey(key), folder = isFolder(key);
    const old = (folder ? now.current?.folders : now.current?.docs)?.find((x) => x.id === id)?.name ?? '';
    if (folder) setFolder(id, { name }); else setDoc(id, { name });
    try { if (folder) { await repo.saveFolder({ id, name }); track('folder_saved', { is_new: false }); } else await repo.saveDoc({ id, name }); return null; }
    catch (e) { if (folder) setFolder(id, { name: old }); else setDoc(id, { name: old }); return lineOf(e); }
  };
  const rename = async (key: string, to: string) => {
    const name = to.trim();
    const old = (isFolder(key) ? now.current?.folders : now.current?.docs)?.find((x) => x.id === idOfKey(key))?.name;
    if (!name || old === undefined || name === old) return;
    const bad = await setName(key, name);
    if (bad) setSaid({ text: bad, bad: true });
    else remember(`Renamed to ${name}.`, () => setName(key, old));
  };

  const undo = async () => {
    const last = undos.current.pop();
    if (!last) return;
    const bad = await last.run();
    setSaid(bad ? { text: bad, bad: true } : { text: 'Undone.' });
  };

  const newFolder = async (name: string, place: string): Promise<Folder | string> => {
    try {
      const parentId = await ensure(place);
      const one = await repo.saveFolder({ name: name.trim(), parentId: parentId || undefined });
      change((l) => ({ ...l, folders: [...l.folders, one] }));
      track('folder_saved', { is_new: true });
      return one;
    } catch (e) { return lineOf(e); }
  };

  const addDoc = async (d: DocDraft, place: string): Promise<Doc> => {
    const folderId = await ensure(place);
    const one = await repo.saveDoc({ ...d, folderId: folderId || undefined });
    change((l) => ({ ...l, docs: [one, ...l.docs] }));
    track('doc_saved', { is_new: true, kind: one.kind, with_link: !!one.link, with_file: !!one.fileId });
    return one;
  };
  const addFile = (row: FileRow) => change((l) => ({ ...l, files: [row, ...l.files], space: l.space && { ...l.space, used: l.space.used + row.size } }));
  const dropFile = (id?: string) => change((l) => { const f = l.files.find((x) => x.id === id); return f ? { ...l, files: l.files.filter((x) => x.id !== id), space: l.space && { ...l.space, used: Math.max(0, l.space.used - f.size) } } : l; });

  /** Changes the details of one document. Answers null, or why it was not saved (and then nothing changed). */
  const saveDoc = async (id: string, patch: DocDraft): Promise<string | null> => {
    try {
      const old = now.current?.docs.find((d) => d.id === id)?.fileId;
      const one = await repo.saveDoc({ ...patch, id });
      setDoc(id, one);
      track('doc_saved', { is_new: false, kind: one.kind, with_link: !!one.link, with_file: !!one.fileId });
      // The file it held before is not needed any more.
      if (patch.fileId !== undefined && old && old !== one.fileId) repo.removeFile(old).then(() => dropFile(old), () => {});
      return null;
    } catch (e) { return lineOf(e); }
  };

  /** Documents go for good, with their files. Folders go too, and what was in them moves up. Answers null, or a line. */
  const remove = async (keys: string[]): Promise<string | null> => {
    const l = now.current!;
    const docs = l.docs.filter((d) => keys.includes(docKey(d.id))), folders = keys.filter(isFolder).map(idOfKey);
    const bad = [
      ...(await each(docs, async (d) => { await repo.removeDoc(d); dropFile(d.fileId); change((x) => ({ ...x, docs: x.docs.filter((y) => y.id !== d.id) })); track('doc_removed'); }, 3)),
      ...(await each(folders, async (id) => {
        await repo.removeFolder(id);
        change((x) => { const up = x.folders.find((f) => f.id === id)?.parentId; return { ...x, folders: x.folders.filter((f) => f.id !== id).map((f) => (f.parentId === id ? { ...f, parentId: up } : f)), docs: x.docs.map((d) => (d.folderId === id ? { ...d, folderId: up } : d)) }; });
        track('folder_removed');
      }, 1)),
    ];
    if (bad.length === keys.length) return bad[0].line;
    undos.current = [];   // what an older undo would touch may be gone
    setSaid({ text: bad.length ? `${bad.length} could not be removed. ${bad[0].line}` : keys.length === 1 ? 'Removed.' : `Removed ${keys.length}.`, bad: bad.length > 0 });
    return null;
  };

  return { data, loading, error, reload, repo, now, said, setSaid, cannotMove, move, rename, undo, canUndo: () => undos.current.length > 0, newFolder, addDoc, addFile, dropFile, saveDoc, remove };
}
export type FilesDesk = ReturnType<typeof useFiles>;
