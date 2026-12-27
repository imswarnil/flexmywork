// The drawings a project can have, by the name kept on it, and the one that fits when nobody chose.
// Read from its kind, its technology and its own words, so a list of projects is never a row of the same square.
import type { Project } from './live';
import { kindOf } from './project';

export const PROJECT_ICONS = {
  code: 'code-tags', globe: 'web', phone: 'cellphone', database: 'database', chart: 'chart-bar', pen: 'pencil-outline', server: 'server', cloud: 'cloud-outline',
  api: 'api', robot: 'robot-outline', shield: 'shield-lock-outline', cart: 'cart-outline', truck: 'truck-outline', health: 'heart-pulse', school: 'school-outline', game: 'gamepad-variant-outline',
  palette: 'palette-outline', camera: 'camera-outline', music: 'music-note-outline', rocket: 'rocket-launch-outline', bulb: 'lightbulb-outline', book: 'book-open-variant', map: 'map-outline', box: 'package-variant-closed',
  people: 'account-group-outline', money: 'cash-multiple', bell: 'bell-outline', tool: 'wrench-outline', test: 'test-tube', leaf: 'leaf', briefcase: 'briefcase-outline', coffee: 'coffee-outline',
} as const;
export type ProjectIcon = keyof typeof PROJECT_ICONS;
export const isProjectIcon = (v: string): v is ProjectIcon => Object.hasOwn(PROJECT_ICONS, v);

// The first line that fits, the most telling first. The name and the one line count before the technology.
const WORDS: [ProjectIcon, RegExp][] = [
  ['database', /\b(migration|database|warehouse|data ?model|backfill)\b/], ['bell', /\b(on-?call|alerts?|incidents?|uptime|reliability)\b/], ['money', /\b(billing|payments?|invoices?|payroll|finance|budget)\b/],
  ['cart', /\b(shop|store|orders?|checkout|retail|commerce)\b/], ['truck', /\b(dispatch|shipments?|logistics|fleet|delivery)\b/], ['health', /\b(clinic|health|patients?|medical)\b/],
  ['palette', /\b(design system|brand|figma|illustrat\w*|ui kit)\b/], ['pen', /\b(notes?|blog|writing|newsletter|docs|documentation|handbook)\b/], ['phone', /\b(mobile|android|ios|phone app|self-care app)\b/],
  ['game', /\bgames?\b/], ['chart', /\b(dashboards?|analytics|reports?|reporting|metrics)\b/], ['robot', /\b(machine learning|model|chatbot|assistant|automation|bot)\b/], ['shield', /\b(security|auth\w*|sign-?in|privacy)\b/],
  ['school', /\b(course|learning|thesis|class|training)\b/], ['camera', /\b(camera|photos?|video)\b/], ['api', /\b(api|webhooks?|integration)\b/], ['globe', /\b(website|web ?site|portal|landing|page)\b/],
];
const TECH: [ProjectIcon, RegExp][] = [
  ['phone', /\b(react native|expo|swift|swiftui|kotlin|flutter|android|ios)\b/], ['robot', /\b(pytorch|tensorflow|scikit-learn|langchain|openai|claude)\b/], ['chart', /\b(tableau|power bi|excel|looker|pandas)\b/],
  ['globe', /\b(react|vue|angular|svelte|astro|next\.js|nuxt|html|css|wordpress)\b/], ['database', /\b(postgres\w*|mysql|sql|mongodb|dynamodb|snowflake|dbt)\b/], ['cloud', /\b(aws|azure|gcp|kubernetes|terraform|docker)\b/],
  ['palette', /\b(figma|sketch|photoshop|illustrator)\b/], ['code', /./],
];
const KIND: Record<ReturnType<typeof kindOf>, ProjectIcon> = { work: 'briefcase', side: 'coffee', 'open-source': 'code', study: 'school', freelance: 'people' };

type Told = Pick<Project, 'name' | 'summary' | 'tech' | 'icon' | 'kind' | 'companyId'>;
export function iconOfProject(p: Told): ProjectIcon {
  if (isProjectIcon(p.icon)) return p.icon;
  for (const text of [p.name, p.summary].map((t) => t.toLowerCase())) { const hit = WORDS.find(([, re]) => re.test(text)); if (hit) return hit[0]; }
  const tech = p.tech.join(' , ').toLowerCase();
  return (tech && TECH.find(([, re]) => re.test(tech))?.[0]) || KIND[kindOf(p)];
}

/** A number for some words, the same every time: which colour a mark gets. */
export function shadeOf(words: string, of: number): number {
  let h = 7;
  for (const c of words.trim().toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h % of;
}
/** Only a small picture kept as text, as our server makes them. Anything else is not shown. */
export const safeIcon = (v?: string) => (v && /^data:image\/(png|x-icon|webp|jpeg|gif);base64,[A-Za-z0-9+/]+={0,2}$/.test(v) ? v : '');
