// What Claude may see and do, for the Connect page: the settings, the names replaced, and a few entries
// as Claude gets them (services/app/API.md, "The Claude connector"). For a signed-in person all of it
// comes from the server, preview included, so the page shows what the connector really does. A guest gets
// the made-up person, kept in memory: nothing is sent, and names are replaced here by a small copy of the
// same rule (whole words, whatever the capitals, longest first).
import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import { ENTRIES } from './sample';
import { lineOf } from './use-load';

export const AREAS = ['log', 'projects', 'learning', 'jobs', 'resumes'] as const;
export type Area = (typeof AREAS)[number];
export type HideKind = 'client' | 'person' | 'project' | 'other';
export type Hidden = { word: string; as: string; kind: HideKind };
export type ClaudeSettings = { areas: Record<Area, boolean>; write: boolean; private: boolean; money: boolean; hide: Hidden[] };
export type SettingsChange = { areas?: Partial<Record<Area, boolean>>; write?: boolean; private?: boolean; money?: boolean; hide?: { word: string; as?: string; kind: HideKind }[] };
type Words = { text: string; project: string; tags: string[] };
export type Seen = { id: string; date: string; private: boolean; leftOut: boolean; changed: boolean; own: Words; seen: Words | null };
export type ClaudeInfo = { settings: ClaudeSettings; confidential: { kind: 'company' | 'project'; name: string; as: string }[]; usage: { lastUsed: string; today: number; perDay: number } };
type State = ClaudeInfo & { entries: Seen[] };

// ---- The made-up person ----
const LABEL: Record<HideKind, string> = { client: 'Client', person: 'Person', project: 'Project', other: 'Name' };
const SAMPLE: ClaudeInfo = {
  settings: { areas: { log: true, projects: true, learning: true, jobs: true, resumes: true }, write: true, private: false, money: false, hide: [{ word: 'Tracking API', as: 'Project 1', kind: 'project' }, { word: 'Pagewatch', as: 'Side project', kind: 'project' }] },
  confidential: [{ kind: 'company', name: 'Bluekettle Studio', as: 'a small software studio' }, { kind: 'project', name: 'Retail order portal', as: 'Project A1' }],
  usage: { lastUsed: '', today: 0, perDay: 2000 },
};
const literal = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function sampleSeen({ settings, confidential }: ClaudeInfo): Seen[] {
  const names = [...confidential.map((c) => ({ word: c.name, as: c.as })), ...settings.hide].sort((a, b) => b.word.length - a.word.length);
  const find = names.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${names.map((n) => literal(n.word)).join('|')})(?![\\p{L}\\p{N}])`, 'giu') : null;
  const mask = (t: string) => (find ? t.replace(find, (m) => names.find((n) => n.word.toLowerCase() === m.toLowerCase())?.as ?? m) : t);
  return ['e12', 'e9', 'e6', 'e5', 'e3'].flatMap((id) => ENTRIES.find((e) => e.id === id) ?? []).map((e) => {
    const own = { text: e.text, project: e.project ?? '', tags: e.tags }, seen = { text: mask(own.text), project: mask(own.project), tags: own.tags.map(mask) };
    const leftOut = !settings.areas.log || (!!e.sensitive && !settings.private);
    return { id: e.id, date: new Date(Date.now() - e.daysAgo * 86400000).toISOString().slice(0, 10), private: !!e.sensitive, leftOut, changed: JSON.stringify(own) !== JSON.stringify(seen), own, seen: leftOut ? null : seen };
  });
}
function sampleSave(now: ClaudeInfo, change: SettingsChange): ClaudeInfo {
  const hide = change.hide?.reduce<Hidden[]>((out, h) => {
    if (h.word.trim().length < 2) throw new Error('A word to hide needs at least two characters.');
    if (out.some((o) => o.word.toLowerCase() === h.word.trim().toLowerCase())) throw new Error('The same word is on the list twice.');
    let as = h.as?.trim() ?? '';
    for (let n = 1; !as; n += 1) { const next = `${LABEL[h.kind]} ${n}`; if (![...out, ...now.settings.hide].some((o) => o.as === next)) as = next; }
    if (out.some((o) => o.as.toLowerCase() === as.toLowerCase())) throw new Error(`Two words share the stand-in "${as}". Give each its own.`);
    return [...out, { word: h.word.trim(), as, kind: h.kind }];
  }, []);
  return { ...now, settings: { ...now.settings, ...change, areas: { ...now.settings.areas, ...change.areas }, hide: hide ?? now.settings.hide } };
}

/** The settings with the preview that follows from them. A change is shown once the server has it. */
export function useClaude() {
  const live = useLive();
  const [state, setState] = useState<State | null>(null);
  const [failed, setFailed] = useState<string | null>(null);   // loading did not work
  const [error, setError] = useState<string | null>(null);     // a change did not work
  const [busy, setBusy] = useState(false);
  const mine = useRef(0);

  const load = useCallback(async () => {
    const turn = (mine.current += 1);
    setFailed(null);
    try {
      const next = live ? await Promise.all([api.get<ClaudeInfo>('/claude-settings'), api.get<{ entries: Seen[] }>('/claude-preview')]).then(([s, p]) => ({ ...s, entries: p.entries })) : { ...SAMPLE, entries: sampleSeen(SAMPLE) };
      if (turn === mine.current) setState(next);
    } catch (e) { if (turn === mine.current) setFailed(lineOf(e)); }
  }, [live]);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- a new load starts
  useEffect(() => { load(); }, [load]);

  /** True when it was saved. */
  const save = async (change: SettingsChange): Promise<boolean> => {
    if (!state || busy) return false;
    setBusy(true); setError(null);
    try {
      if (live) {
        const s = await api.post<ClaudeInfo>('/claude-settings', change);
        const p = await api.get<{ entries: Seen[] }>('/claude-preview');
        setState({ ...s, entries: p.entries });
      } else { const s = sampleSave(state, change); setState({ ...s, entries: sampleSeen(s) }); }
      return true;
    } catch (e) { setError(lineOf(e)); return false; }
    finally { setBusy(false); }
  };
  return { live, state, failed, error, busy, reload: load, save };
}
