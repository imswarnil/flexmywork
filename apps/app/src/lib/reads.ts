// What the app has already read, kept in memory for this visit only (never written to the device). Going back to a page
// shows it at once: for a minute and a half without asking, after that at once too while a newer copy is fetched behind it.
// A change made here makes what it touched be read again. Two screens that want the same thing share one request.
export const FRESH_MS = 90_000, KEEP_MS = 30 * 60_000;

/** Other people write these, or an editor must start from the newest copy, or the answer is large or belongs to payments: always asked for. */
const NEVER = /^\/(notifications|support|talks|talk|site-handle|resume-doc|export|billing)(\/|\?|$)/;
/** These answers hold addresses of pictures and files that stop working after five minutes. */
const SHORT = /^\/(files|file|projects|project|tasks|me|site|docs)(\?|$)/;

/** What a write makes old: nothing, the reads that start with these, or (not listed) everything. */
const TOUCHES: Record<string, string[]> = {
  '/signal': [], '/write': ['/writer'], '/promoted-seen': [], '/search': [], '/ask': [], '/gifs': [], '/link': [], '/company-find': [], '/consent-look': [], '/import-read': [], '/file-start': [],
  '/plan-draft': [], '/notifications-read': [], '/support': [], '/support-read': [], '/talk-read': [],
  '/chat-ask': ['/chat', '/chats', '/writer'], '/chat-rename': ['/chat', '/chats'], '/chat-remove': ['/chat', '/chats'], '/chats-remove': ['/chat', '/chats'],
  '/prepare-questions': ['/prepare', '/writer'], '/jobs-find': ['/billing'], '/alert': ['/alerts'], '/alert-remove': ['/alerts'], '/alert-refresh': ['/alerts'], '/alert-save': ['/jobs', '/jobs-fit', '/journeys', '/upskill-ideas', '/project-ideas', '/plan'],
  '/interview-start': ['/interview', '/interviews'], '/interview-answer': ['/interview'], '/interview-remove': ['/interview', '/interviews'],
  '/resume-doc': ['/resume-doc', '/resumes', '/journeys'],
  '/pay': ['/pay', '/pay-points'], '/pay-remove': ['/pay', '/pay-points'], '/pay-next': ['/pay'], '/pay-offer': ['/pay'],
  '/task': ['/tasks', '/files'], '/task-remove': ['/tasks', '/files'], '/project-idea-hide': ['/project-ideas'],
  '/watch-refresh': ['/watches', '/journeys', '/upskill-ideas', '/project-ideas', '/plan', '/jobs-fit'],
};
const nameOf = (path: string) => path.split('?')[0];

type Kept = { text: string; at: number };
export function makeReads(ask: (path: string) => Promise<unknown>, now: () => number = Date.now) {
  const kept = new Map<string, Kept>(), coming = new Map<string, Promise<unknown>>(), listeners = new Set<(path: string) => void>();
  let owner = '', collector: Set<string> | null = null;

  /** One request for one thing, however many want it. Its answer is kept only when nothing made it old on the way. */
  const fetchNow = (path: string) => {
    const already = coming.get(path);
    if (already) return already;
    const run: Promise<unknown> = ask(path).then((value) => {
      if (coming.get(path) === run) kept.set(path, { text: JSON.stringify(value), at: now() });
      return value;
    }).finally(() => { if (coming.get(path) === run) coming.delete(path); });
    coming.set(path, run);
    return run;
  };
  const behind = (path: string, old: string) => {
    if (coming.has(path)) return;
    fetchNow(path).then(() => { const text = kept.get(path)?.text; if (text !== undefined && text !== old) for (const tell of [...listeners]) tell(path); }, () => {});
  };

  return {
    get(path: string): Promise<unknown> {
      collector?.add(path);
      if (NEVER.test(path)) return ask(path);
      const have = kept.get(path), age = have ? now() - have.at : Infinity;
      if (!have || age > (SHORT.test(path) ? FRESH_MS : KEEP_MS)) return fetchNow(path);
      if (age > FRESH_MS) behind(path, have.text);
      return Promise.resolve(JSON.parse(have.text));   // a copy of its own, so no page can change another's
    },
    /** After a write, whether it worked or not: it may have been saved and only the answer lost. */
    wrote(path: string) {
      const touched = TOUCHES[nameOf(path)], old = (p: string) => !touched || touched.includes(nameOf(p));
      for (const p of [...kept.keys()]) if (old(p)) kept.delete(p);
      for (const p of [...coming.keys()]) if (old(p)) coming.delete(p);
    },
    /** Another person, or nobody: nothing of the one before stays. */
    belongsTo(who: string) { if (who !== owner) { owner = who; kept.clear(); coming.clear(); } },
    /** Runs `load` and notes what it reads, so its page can be told when a newer copy arrives. */
    noting<T>(paths: Set<string>, load: () => T): T { const before = collector; collector = paths; try { return load(); } finally { collector = before; } },
    onNewer(tell: (path: string) => void) { listeners.add(tell); return () => { listeners.delete(tell); }; },
  };
}
