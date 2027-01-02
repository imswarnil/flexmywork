// Analytics for the app. Production web build only, on the app's own address: nothing runs in local
// development, and nothing loads on iOS or Android yet.
//
// The app shows private work logs, so this is deliberately small. Only the NAME of something that
// happened is sent, from the one list below, with at most the harmless details typed beside it.
// NEVER send entry text, a name, an email address, a tag, a link, a file name or an id. There is no
// autocapture, no session recording, and the person is never identified: PostHog's own script is
// not loaded at all, each event is one small POST that we write ourselves.
//
// Until the person presses Allow: PostHog only, no cookie and nothing stored in the browser (the
// visitor id lives in memory and is new on every load). After Allow: the id is remembered, so one
// person counts once, Google Analytics is loaded too, and the steps of the visit are kept with the
// person's email address on our side (signals.ts). Without a yes, Google gets nothing and no steps are kept.
// The two values below are public identifiers, the same ones the public site uses; not secrets.
// If what is collected changes, change the privacy page on the public site too.
import { Platform } from 'react-native';

import { config } from './config';
import { actionDone, finishForgetting, forgetMe, pageSeen, watchTab } from './signals';

const POSTHOG_KEY = 'phc_oQ5a9VTZgzd4NoADLdQDXPhogjis2kAHhVVCnzJq6q7p';
const POSTHOG_URL = 'https://us.i.posthog.com/i/v0/e/';
const GA_ID = 'G-F728YY46JH';
// A new name since December 2026: the question now covers more. An old "no" is still a no; an old "yes" is asked again.
const KEY = 'fmw-consent', OLD_KEY = 'fmw-analytics';      // 'yes' | 'no'
const WHO = 'fmw-analytics-id';   // kept only after a yes

/** The pages of the app. A page view carries one of these, never the address itself. */
export const ROUTES = ['/', '/log', '/ask', '/resume', '/jobs', '/learn', '/documents', '/you', '/companies', '/projects', '/skills', '/roadmap', '/goals', '/import', '/search', '/connect', '/integrations', '/plan-billing', '/boost', '/dream', '/discover', '/next', '/tailor', '/prepare', '/interview', '/pay', '/website', '/inbox'] as const;
export type RouteName = (typeof ROUTES)[number] | 'other';
type Mode = 'guest' | 'account' | 'sample';

/** Every event the app can send, with the only details each may carry. Add new ones here and nowhere else. */
export type Events = {
  app_opened: { mode: Mode };
  signed_in: undefined;
  signed_up: undefined;
  guest_started: undefined;
  page_viewed: { route: RouteName; mode: Mode };
  skills_noticed: { added: number };
  entry_added: { kind: 'worked' | 'learned' | 'challenge'; with_gif: boolean; with_project: boolean; is_private: boolean };
  entry_edited: undefined;
  entry_undone: undefined;
  // Help with writing: which job was asked for or taken, never a word of it.
  /** An ending taken while writing: one of our fixed ones, or one that was written. Never its words. */
  ending_used: { from: 'rules' | 'model' };
  /** The rest of a word or phrase taken from one's own log, counted once in an entry. */
  ghost_used: undefined;
  /** One of the ways to begin, from the empty box. Never which. */
  start_used: undefined;
  writing_asked: { task: 'finish' | 'resume' | 'entry' | 'line' | 'project' | 'steps' | 'answer' | 'summary' | 'tailor' | 'roadmap' | 'review' | 'letter' | 'story' | 'cards' | 'questions' | 'ideas' | 'group' | 'goal' };
  writing_taken: { task: 'finish' | 'resume' | 'entry' | 'line' | 'project' | 'steps' | 'answer' | 'summary' | 'tailor' | 'roadmap' | 'review' | 'letter' | 'story' | 'cards' | 'questions' | 'ideas' | 'group' | 'goal' };
  entry_removed: undefined;
  voice_used: undefined;
  /** How a dream company was named: from our list, found under its name, or typed with a link. Never which one. */
  company_named: { from: 'list' | 'found' | 'own' };
  /** The button that opens an assistant to connect it: which one, from packages/shared/agents.json. */
  connect_opened: { tool: string };
  analytics_choice: { allowed: boolean };
  // Feature actions: what was done, never what it was done to.
  company_saved: { is_new: boolean };
  company_removed: undefined;
  project_saved: { is_new: boolean };
  project_removed: undefined;
  // The plan of a project and ideas for one: that it was done, never what a card or an idea says.
  project_card_saved: { is_new: boolean };
  project_card_moved: { column: 'idea' | 'planned' | 'building' | 'done' };
  project_card_featured: { with_picture: boolean };
  project_idea: { action: 'started' | 'hidden' };
  skill_saved: { is_new: boolean };
  skill_removed: undefined;
  skill_suggestion: { added: boolean };
  strength_saved: { kind: 'strength' | 'work'; is_new: boolean };
  strength_removed: undefined;
  // Upskill: what was done, never what is being learned.
  upskill_saved: { kind: 'skill' | 'certificate'; status: 'planned' | 'doing' | 'done'; is_new: boolean };
  upskill_removed: undefined;
  gif_searched: undefined;
  gif_picked: undefined;
  job_link_read: { ok: boolean };
  job_saved: undefined;
  jobs_found: { results: number };
  alert_saved: { is_new: boolean };
  alert_removed: undefined;
  job_status_changed: { status: string };
  job_removed: undefined;
  // Applying: how it went, never which job, which answer or whose details.
  apply_started: { with: 'extension' | 'copy'; file: 'word' | 'pdf' | 'none' };
  apply_answered: { sent: boolean };
  apply_details_saved: { is_new: boolean; answers: number };
  resume_file_read: { type: 'pdf' | 'docx' | 'text'; ok: boolean };
  resume_imported: { companies: number; skills: number };
  search_used: { results: number };
  data_exported: undefined;
  account_deleted: undefined;
  // The shell: light or dark, notifications, help.
  theme_changed: { theme: 'system' | 'light' | 'dark' };
  notification_opened: { kind: string };
  notifications_read: undefined;
  support_opened: undefined;
  support_sent: undefined;
  // The work log: which view, and the pickers in the box you write in.
  log_view_changed: { view: 'list' | 'timeline' | 'calendar' | 'cards' | 'by-company' };
  calendar_day_opened: undefined;
  project_picked: { is_new: boolean };
  company_picked: { is_new: boolean };
  // Filling the profile, companies, projects and skills from a resume: how many of each, never which.
  resume_created: undefined;
  resume_duplicated: undefined;
  resume_removed: undefined;
  resume_printed: undefined;
  website_handle_saved: undefined;
  website_published: { published: boolean };
  website_visitors_opened: { days: 1 | 7 | 30 | 90 };
  // The chat on the public page: that it was set up or used, never a question, an answer or who wrote.
  website_chat_changed: { ask: boolean; write: boolean };
  website_answer_saved: { is_new: boolean };
  website_talk_answered: undefined;
  website_talk_state: { state: 'open' | 'closed' | 'blocked' | 'reported' | 'removed' };
  resume_applied: { profile: boolean; companies: number; projects: number; skills: number };
  // Documents: names, notes, links and files in folders.
  folder_saved: { is_new: boolean };
  folder_removed: undefined;
  doc_saved: { is_new: boolean; kind: string; with_link: boolean; with_file?: boolean };
  doc_removed: undefined;
  // Dream roles and their careers pages.
  watch_saved: { is_new: boolean; with_link: boolean };
  watch_removed: undefined;
  watch_checked: { result: 'ok' | 'empty' | 'failed'; matches: number; fresh: number };
  // The plan and interview preparation.
  plan_step_changed: { kind: string; done: boolean };
  prepare_opened: { themes: number; gaps: number };
  prepare_note_saved: { general: boolean };
  prepare_check_changed: { done: boolean };
  practice_started: { kind: 'mixed' | 'technical' | 'about'; count: number; voice: boolean };
  practice_reviewed: undefined;
  // Files: which kind, never a name or a size.
  file_uploaded: { kind: 'project-image' | 'document' | 'avatar' | 'page-cover' };
  file_upload_failed: { kind: 'project-image' | 'document' | 'avatar' | 'page-cover' };
  file_opened: undefined;
  file_removed: undefined;
  // Projects and companies in full.
  project_opened: undefined;
  project_picture_opened: undefined;
  project_pictures_changed: { pictures: number; with_cover: boolean };
  project_added_to_website: { on: boolean };
  company_opened: undefined;
  company_confidential_changed: { on: boolean };
  // Ask your log: that a question was asked and how much came back, never the question.
  ask_sent: { results: number; mode: 'meaning' | 'words'; with_filter: boolean };
  ask_follow_up_used: undefined;
  ask_source_opened: undefined;
  ask_copied: undefined;
  chat_renamed: undefined;
  chat_removed: { all: boolean };
  // Goals.
  goal_saved: { is_new: boolean; steps: number; with_date: boolean; linked: 'job' | 'watch' | 'none' };
  goal_step_changed: { done: boolean };
  goal_status_changed: { status: string };
  goal_removed: undefined;
  // The profile and the first run.
  profile_saved: { fields: number };
  avatar_changed: { on: boolean };
  welcome_shown: undefined;
  welcome_step_done: { step: 'name' | 'entry' | 'habit' | 'resume' };
  // Keeping it going: that it was used, never what was written or when the reminder rings.
  caught_up: { entries: number };
  reminder_made: { calendar: 'google' | 'file' };
  week_copied: undefined;
  first_steps: { action: 'opened' | 'away' };
  welcome_skipped: { at: 'name' | 'entry' | 'habit' | 'resume' };
  welcome_finished: undefined;
  tour: { action: 'started' | 'finished' | 'left'; at?: string };
};
export type EventName = keyof Events;
type Props = Record<string, string | number | boolean>;

declare global { interface Window { dataLayer?: unknown[]; gtag?: (...a: unknown[]) => void } }

/** True only in the production web build, opened at the app's own address. */
export const analyticsOn = () =>
  !config.self && Platform.OS === 'web' && process.env.NODE_ENV === 'production' && typeof location !== 'undefined' && location.hostname === config.analyticsHost;

const read = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
export const choice = (): 'yes' | 'no' | null => {
  if (!analyticsOn()) return null;
  const c = read(KEY);
  return c === 'yes' || c === 'no' ? c : read(OLD_KEY) === 'no' ? 'no' : null;
};

const newId = () => { try { return crypto.randomUUID(); } catch { return `${Date.now()}-${Math.random().toString(16).slice(2)}`; } };
let memoryId: string | null = null;
/** A random id for PostHog. Remembered only after a yes; it is never tied to the account. */
function visitor(): string {
  if (choice() === 'yes') {
    let id = read(WHO);
    if (!id) { id = newId(); try { localStorage.setItem(WHO, id); } catch { /* a new one next time */ } }
    return id;
  }
  return (memoryId ??= newId());
}

/** The page without its query or fragment, which could hold something a person typed. */
const page = () => location.origin + location.pathname;

const googleOff = (off: boolean) => { (window as unknown as Record<string, boolean>)[`ga-disable-${GA_ID}`] = off; };
/** What was left in this browser after an earlier yes: the remembered id and Google's cookies. */
function clearTheirs() {
  try { localStorage.removeItem(WHO); } catch { /* storage is off */ }
  const host = location.hostname;
  for (const c of document.cookie.split('; ')) {
    const name = c.split('=')[0];
    if (/^_ga/.test(name)) for (const d of ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`]) document.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`;
  }
}
function loadGoogle() {
  if (window.gtag) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer!.push(arguments); };
  window.gtag('js', new Date());
  // No automatic page view: we send our own, with the page's plain address.
  window.gtag('config', GA_ID, { send_page_view: false, page_location: page(), allow_google_signals: false, allow_ad_personalization_signals: false });
  const s = document.createElement('script'); s.async = true; s.src = `https://www.googletagmanager.com/gtag/js?id=${GA_ID}`;
  document.head.appendChild(s);
}

/** Count something that happened. The name and its details are checked by the `Events` type. */
export function track<N extends EventName>(name: N, ...details: Events[N] extends undefined ? [] : [Events[N]]) {
  if (!analyticsOn()) return;
  const props: Props = { ...(details[0] as Props | undefined) };
  try {
    fetch(POSTHOG_URL, {
      method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: POSTHOG_KEY, event: name, distinct_id: visitor(), timestamp: new Date().toISOString(),
        // No person profile is made from these events: they are counts, not people.
        properties: { ...props, $process_person_profile: false, $lib: 'fmw-app', $current_url: page(), $host: location.host, $pathname: location.pathname, wide: window.innerWidth >= 820 },
      }),
    }).catch(() => {});
  } catch { /* counting must never break the app */ }
  if (choice() !== 'yes') return;
  if (name === 'page_viewed' && props.mode === 'account') pageSeen(String(props.route));
  else if (name === 'account_deleted') forgetMe();
  else if (name !== 'website_published' || props.published) actionDone(name);
  window.gtag?.('event', name, { ...props, page_location: page() });
}

/** Call once when the app opens: loads Google Analytics if the person said yes earlier. */
export function startAnalytics() {
  if (!analyticsOn()) return;
  if (choice() === 'yes') loadGoogle(); else clearTheirs();
  watchTab();
  void finishForgetting();
}

export function decide(yes: boolean) {
  if (!analyticsOn()) return;
  try {
    localStorage.setItem(KEY, yes ? 'yes' : 'no');
    localStorage.removeItem(OLD_KEY);
  } catch { /* asked again next time */ }
  googleOff(!yes);
  if (yes) { loadGoogle(); pageSeen(routeName(location.pathname)); } else { forgetMe(); clearTheirs(); }
  track('analytics_choice', { allowed: yes });
}

export const routeName = (path: string): RouteName => ((ROUTES as readonly string[]).includes(path) ? (path as RouteName) : 'other');
