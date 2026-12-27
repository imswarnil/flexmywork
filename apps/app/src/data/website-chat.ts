// What people do on the person's public page: the talks with those who wrote, and the plain counts
// (services/app/API.md, "Talks from the website"). `live` is a signed-in person's own; the made-up set
// is kept in this tab's memory and sends nothing. Everyone in it is invented.
import { api, ApiError } from '@/lib/api';
import { useLive } from '@/lib/session';

import { sampleDays, sampleTotals } from './website-sample-stats';

export const TALK_STATES = ['open', 'closed', 'blocked', 'reported'] as const;
export type TalkState = (typeof TALK_STATES)[number];
export type TalkMessage = { id: string; at: string; from: 'person' | 'visitor'; text: string };
export type TalkHead = { id: string; name: string; email: string; company: string; /** Who they said they are, if they did. */ as?: '' | Who; state: TalkState; unread: boolean; lastAt: string; createdAt: string; /** The person has answered at least once. */ answered: boolean; count: number; last: { from: TalkMessage['from']; text: string } };
export type Talk = TalkHead & { messages: TalkMessage[]; full: boolean };
export type Talks = { /** Off until the chat has been switched on for everyone. */ on: boolean; /** The other side is told of an answer by email. */ mail: boolean; talks: TalkHead[]; unread: number };
export type Unanswered = { id: string; q: string; n: number; lastAt: string };
export type Who = 'recruiter' | 'manager' | 'other';
export const WHO_NAME: Record<Who, string> = { recruiter: 'Recruiter', manager: 'Hiring manager', other: 'Someone else' };
/** A name to how often. The names are the fixed ones in services/app/src/sitestats.mjs, or ids of the person's own projects. */
export type Counts = Record<string, number>;
export type Totals = {
  visits: number; /** Different visitors each day, added up. */ visitors: number; asks: number; unanswered: number; talks: number; steps: { opened: number; chatted: number; wrote: number };
  from: Counts; device: Counts; saw: Counts; open: Counts; projects: Counts; topics: Counts; askedProjects: Counts; askedSkills: Counts; askers: Counts; writers: Counts;
};
export type StatDay = { day: string; visits: number; visitors: number; asks: number; talks: number };
export const SPANS = [1, 7, 30, 90] as const;
export type Span = (typeof SPANS)[number];
/** `days` holds only days with a count, in UTC. `since` is the first of them, the days before to compare with included. */
export type SiteStats = { on: boolean; span: Span; today: string; start: string; since: string; days: StatDay[]; now: Totals; before: Totals; unanswered: Unanswered[] };

export interface WebsiteChat {
  talks(): Promise<Talks>;
  talk(id: string): Promise<Talk>;
  reply(id: string, text: string): Promise<{ talk: Talk; mailed: boolean }>;
  setState(id: string, state: TalkState): Promise<{ talk: Talk; told?: boolean }>;
  markRead(id: string): Promise<void>;
  remove(id: string): Promise<void>;
  stats(days?: Span): Promise<SiteStats>;
  removeQuestion(id: string): Promise<void>;
}

const live: WebsiteChat = {
  talks: () => api.get<Talks>('/talks'),
  talk: async (id) => (await api.get<{ talk: Talk }>(`/talk?id=${encodeURIComponent(id)}`)).talk,
  reply: (id, text) => api.post('/talk-reply', { id, text }),
  setState: (id, state) => api.post('/talk-state', { id, state }),
  markRead: async (id) => { await api.post('/talk-read', { id }); },
  remove: async (id) => { await api.post('/talk-remove', { id }); },
  stats: (days = 30) => api.get<SiteStats>(`/site-stats?days=${days}`),
  removeQuestion: async (id) => { await api.post('/site-question-remove', { id }); },
};

// ---- The same, on made-up data ----
const ago = (minutes: number) => new Date(Date.now() - minutes * 60000).toISOString();
const HOUR = 60, DAY = 1440;
type Kept = Omit<TalkHead, 'lastAt' | 'answered' | 'count' | 'last'> & { messages: TalkMessage[] };
function makeSample(): WebsiteChat {
  let n = 0;
  const said = (from: TalkMessage['from'], minutes: number, text: string): TalkMessage => ({ id: `s${++n}`, at: ago(minutes), from, text });
  let talks: Kept[] = [
    { id: 't1', name: 'Mira Holt', email: 'mira.holt@example.com', company: 'Sample SaaS Co', as: 'manager', state: 'open', unread: true, createdAt: ago(95), messages: [
      said('visitor', 95, 'Hello Asha. We are hiring a staff engineer for our platform team, and the Postgres move on your page is close to what we have ahead of us.\n\nThe role is described at https://careers.example.com/jobs/staff-engineer-platform. Would you have half an hour next week?')] },
    { id: 't2', name: 'Tomas Lindgren', email: 'tomas@example.com', company: 'Sample Cloud Co', as: 'recruiter', state: 'open', unread: false, createdAt: ago(3 * DAY), messages: [
      said('visitor', 3 * DAY, 'Your page says you led the shipment list fix. Was that mostly query work, or did you change the API as well?'),
      said('person', 3 * DAY - 5 * HOUR, 'Mostly the query: one request was asking the database once per shipment. The API kept its shape, so no customer had to change anything.'),
      said('visitor', 2 * DAY, 'Thank you, that is clear. We wrote it up the same way here: https://blog.example.com/one-query-per-row')] },
    { id: 't3', name: 'Priyanka D.', email: 'priyanka@example.com', company: '', state: 'closed', unread: false, createdAt: ago(20 * DAY), messages: [
      said('visitor', 20 * DAY, 'Is Pagewatch open to contributions? I would like to add an alert by email.'),
      said('person', 19 * DAY, 'Yes, please do. Open an issue first so we can agree on the settings.')] },
  ];
  let unanswered: Unanswered[] = [{ id: 'q1', q: 'What is your experience with Kubernetes?', n: 4, lastAt: ago(5 * HOUR) }, { id: 'q2', q: 'What salary do you expect?', n: 3, lastAt: ago(DAY) }, { id: 'q3', q: 'Would you consider a contract?', n: 1, lastAt: ago(6 * DAY) }];
  const head = (t: Kept): TalkHead => { const { messages, ...rest } = t, last = messages[messages.length - 1]; return { ...rest, lastAt: last.at, answered: messages.some((m) => m.from === 'person'), count: messages.length, last: { from: last.from, text: last.text } }; };
  const whole = (t: Kept): Talk => ({ ...head(t), messages: t.messages, full: false });
  const find = (id: string) => { const t = talks.find((x) => x.id === id); if (!t) throw new ApiError('That talk is no longer here.'); return t; };
  const put = (id: string, change: Partial<Kept>) => { const one = { ...find(id), ...change }; talks = talks.map((t) => (t.id === id ? one : t)); return one; };
  return {
    talks: async () => ({ on: true, mail: true, talks: talks.map(head).sort((a, b) => b.lastAt.localeCompare(a.lastAt)), unread: talks.filter((t) => t.unread).length }),
    talk: async (id) => whole(find(id)),
    reply: async (id, text) => { const t = find(id); return { talk: whole(put(id, { unread: false, messages: [...t.messages, said('person', 0, text)] })), mailed: false }; },
    setState: async (id, state) => ({ talk: whole(put(id, { state, unread: false })), told: state === 'reported' }),
    markRead: async (id) => { put(id, { unread: false }); },
    remove: async (id) => { talks = talks.filter((t) => t.id !== id); },
    stats: async (span = 30) => {
      const all = sampleDays(2 * span), now = all.slice(span), before = all.slice(0, span);
      return { on: true, span, today: now[span - 1].day, start: now[0].day, since: before[0].day, days: now.filter((d) => d.visits), now: sampleTotals(now), before: sampleTotals(before), unanswered };
    },
    removeQuestion: async (id) => { unanswered = unanswered.filter((q) => q.id !== id); },
  };
}
let sample: WebsiteChat | null = null;
export const useWebsiteChat = (): WebsiteChat => { const isLive = useLive(); return isLive ? live : (sample ??= makeSample()); };
