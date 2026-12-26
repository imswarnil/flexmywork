// What may reach this person's Flexmywork from outside: tools they allowed, their own API keys, and apps
// they are building (docs/integrations.md). A secret comes back once, when it is made, and is never kept here.
import { useState } from 'react';

import { api } from '@/lib/api';
import { useLive } from '@/lib/session';

import { lineOf, useLoad } from './use-load';

export type Scope = 'read' | 'write';
export type Connection = { id: string; name: string; kind: 'claude' | 'app' | 'other'; scopes: Scope[]; createdAt: string; lastUsedAt?: string };
export type ApiKey = { id: string; name: string; scopes: Scope[]; createdAt: string; lastUsedAt?: string; expiresAt?: string; end: string };
export type DevApp = { clientId: string; name: string; redirectUris: string[]; createdAt: string; end: string };
export type Integrations = { on: boolean; connections: Connection[]; keys: ApiKey[]; apps: DevApp[]; limits: { keys: number; apps: number } };
/** A secret just made, to show once. */
export type Fresh = { what: 'key' | 'app'; name: string; secret: string; clientId?: string };

const ago = (days: number) => new Date(Date.now() - days * 86400000).toISOString();
const SAMPLE: Integrations = {
  on: true,
  connections: [{ id: 'c1', name: 'Claude', kind: 'claude', scopes: ['read', 'write'], createdAt: ago(12), lastUsedAt: ago(0) }],
  keys: [{ id: 'k1', name: 'Friday report', scopes: ['read'], createdAt: ago(30), lastUsedAt: ago(2), end: 'x7Qe' }],
  apps: [], limits: { keys: 10, apps: 5 },
};

export function useIntegrations() {
  const live = useLive();
  const { data, setData, loading, error, reload } = useLoad<Integrations>(() => (live ? api.get<Integrations>('/connections') : Promise.resolve(SAMPLE)), live ? 'live' : 'sample');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [fresh, setFresh] = useState<Fresh | null>(null);
  /** One change: ask the server, then load the lists again. A guest's changes are refused with a plain line. */
  const run = async (work: () => Promise<Fresh | void>) => {
    if (busy) return false;
    setBusy(true); setProblem(null);
    try {
      const made = await work();
      if (made) setFresh(made);
      setData(await api.get<Integrations>('/connections'));
      return true;
    } catch (e) { setProblem(lineOf(e)); return false; } finally { setBusy(false); }
  };
  return {
    data, loading, error, reload, busy, problem, fresh, forget: () => setFresh(null),
    disconnect: (id: string) => run(async () => { await api.post('/connection-remove', { id }); }),
    addKey: (name: string, scopes: Scope[], days?: number) => run(async () => { const r = await api.post<{ secret: string }>('/key', { name, scopes, ...(days ? { days } : {}) }); return { what: 'key', name, secret: r.secret }; }),
    removeKey: (id: string) => run(async () => { await api.post('/key-remove', { id }); }),
    addApp: (name: string, redirectUris: string[]) => run(async () => { const r = await api.post<{ app: DevApp; secret: string }>('/dev-app', { name, redirectUris }); return { what: 'app', name, secret: r.secret, clientId: r.app.clientId }; }),
    newSecret: (app: DevApp) => run(async () => { const r = await api.post<{ secret: string }>('/dev-app-secret', { clientId: app.clientId }); return { what: 'app', name: app.name, secret: r.secret, clientId: app.clientId }; }),
    removeApp: (clientId: string) => run(async () => { await api.post('/dev-app-remove', { clientId }); }),
  };
}

// ---- A tool asks to connect (components/door/authorize) ----
export const ASK_FIELDS = ['client_id', 'redirect_uri', 'response_type', 'scope', 'state', 'code_challenge', 'code_challenge_method', 'resource'] as const;
export type Ask = Partial<Record<(typeof ASK_FIELDS)[number], string>>;
export type Asked = { client: { name: string; host: string; kind: Connection['kind']; known: boolean }; scopes: Scope[] };
export const lookAt = (ask: Ask) => api.post<Asked>('/consent-look', ask);
export const answerTo = (ask: Ask, allow: boolean, scopes?: Scope[]) => api.post<{ to: string }>('/consent-answer', { ...ask, allow, ...(scopes ? { scopes } : {}) });
