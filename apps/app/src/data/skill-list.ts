// The skills we know by name. `skill-list.json` (made by scripts/skill-icons.mjs) has every product with a logo:
// its file in public/skills, its name, then other ways people write it. OTHER is what has no logo, for the
// suggestions while typing. KINDS gives a drawing to a skill that is no product, by the words in its name.
import type MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';

import list from './skill-list.json';

type Glyph = ComponentProps<typeof MaterialCommunityIcons>['name'];
const rows = list as string[][];
const key = (name: string) => name.trim().toLowerCase();
const byName = new Map(rows.flatMap(([slug, ...names]) => names.map((n) => [key(n), slug] as const)));
const slugs = new Set(rows.map(([slug]) => slug));

/** The logo's file for a skill, by the chosen slug or by its name. "React 19" and "Python (Django)" are found too. */
export function logoOf(name: string, icon?: string): string | undefined {
  const k = key(name), plain = k.replace(/\s*\(.*\)$|\s+v?\d+(\.\d+)*(\+|\.x)?$/g, '').trim();
  return byName.get(k) ?? byName.get(plain) ?? (icon && slugs.has(icon) ? icon : undefined);
}

/** Whether we have a logo's file by this name. */
export const hasLogo = (slug: string) => slugs.has(slug);
/** Every product with a logo: its file's name, and its own name. For picking one by hand. */
export const logos = () => rows.map(([slug, name]) => ({ slug, name }));

export const OTHER = [
  'Public speaking', 'Presentation', 'Writing', 'Technical writing', 'Copywriting', 'Editing', 'Translation', 'Communication', 'Negotiation', 'Leadership', 'People management', 'Mentoring', 'Coaching', 'Hiring', 'Interviewing',
  'Project management', 'Product management', 'Program management', 'Stakeholder management', 'Agile', 'Kanban', 'Risk management', 'Change management', 'Budgeting', 'Forecasting', 'Financial modelling', 'Accounting', 'Bookkeeping', 'Taxation', 'GST', 'Audit', 'Payroll',
  'Sales', 'Account management', 'Customer success', 'Customer support', 'Business development', 'Market research', 'Marketing strategy', 'Content marketing', 'SEO', 'Email marketing', 'Social media', 'Brand strategy', 'Public relations', 'Event planning',
  'Data analysis', 'Data visualisation', 'Data engineering', 'Machine learning', 'Deep learning', 'Natural language processing', 'Computer vision', 'Statistics', 'A/B testing', 'SQL', 'Excel', 'Power BI', 'Tableau', 'PowerPoint', 'Microsoft Word', 'Outlook', 'Microsoft Teams', 'SharePoint',
  'System design', 'Software architecture', 'Microservices', 'API design', 'REST API', 'DevOps', 'CI/CD', 'Cloud architecture', 'Site reliability', 'Performance tuning', 'Accessibility', 'Test automation', 'Manual testing', 'Cyber security', 'Penetration testing', 'Networking', 'Incident response',
  'User research', 'UX design', 'UI design', 'Prototyping', 'Wireframing', 'Design systems', 'Illustration', 'Photography', 'Video editing', 'Animation', 'Sound design', '3D modelling',
  'Teaching', 'Curriculum design', 'Research', 'Nursing', 'Patient care', 'First aid', 'Legal research', 'Contract drafting', 'Compliance', 'Data protection', 'Procurement', 'Supply chain', 'Logistics', 'Inventory', 'Quality assurance', 'Lean', 'Six Sigma', 'Health and safety', 'Operations', 'Driving', 'Cooking', 'Carpentry', 'Electrical work', 'Civil engineering', 'Mechanical engineering',
];

const KINDS: [RegExp, Glyph][] = [
  [/speak|present|pitch|storytell/, 'presentation'], [/writ|copy|edit(?!.*video)|blog|journal|content|document/, 'pencil-outline'], [/translat|language|english|hindi|french|german|spanish/, 'translate'],
  [/mentor|coach|teach|train|tutor|curricul|educat/, 'school-outline'], [/lead|people|team|manage(ment)?.*(people|team)|hiring|recruit|interview|human/, 'account-group-outline'], [/negotiat|stakeholder|partner|client|account manage/, 'handshake-outline'], [/communicat|support|customer|service desk/, 'message-text-outline'],
  [/agile|scrum|kanban|project|program|product man|planning|roadmap/, 'clipboard-check-outline'], [/risk|complian|audit|protection|privacy|safety|iso ?\d/, 'shield-check-outline'], [/account|bookkeep|tax|gst|payroll|financ|budget|forecast|invest|bank/, 'calculator-variant-outline'], [/sales|business dev|crm|revenue/, 'cash-multiple'],
  [/market|seo|brand|advert|campaign|social media|public rel/, 'bullhorn-outline'], [/event/, 'calendar-star'], [/machine learn|deep learn|nlp|natural lang|computer vision|neural|\bai\b|\bml\b|llm|prompt/, 'brain'], [/analy|statist|visuali|dashboard|report|metric|a\/b|bi\b/, 'chart-line'],
  [/\bsql\b|database|data (eng|model|ware)|etl|query/, 'database-outline'], [/cloud|serverless/, 'cloud-outline'], [/devops|ci\/?cd|deploy|release|reliab|infrastr/, 'infinity'], [/architect|system design|microserv|distributed/, 'sitemap-outline'], [/\bapi|rest\b|integrat|webhook/, 'api'], [/test|quality|\bqa\b/, 'test-tube'],
  [/secur|penetrat|incident|encrypt/, 'shield-lock-outline'], [/network|router|tcp/, 'lan'], [/perform|optimi/, 'speedometer'], [/accessib/, 'human'], [/mobile|\bios\b/, 'cellphone'], [/migrat/, 'database-arrow-right-outline'], [/front.?end|web|browser/, 'web'], [/\bcode\b|program|coding|develop|software|algorithm|script|back.?end|object.orient/, 'code-braces'],
  [/user research|interviews|survey|research/, 'magnify'], [/ux|ui\b|design|wirefram|prototyp|illustrat|typograph/, 'palette-outline'], [/photo|camera/, 'camera-outline'], [/video|film|animat|motion/, 'movie-open-outline'], [/sound|music|audio|sing|guitar|piano/, 'music-note-outline'], [/3d|model|cad\b/, 'cube-outline'],
  [/nurs|patient|clinic|medic|health|first aid|care\b/, 'heart-pulse'], [/legal|law|contract|litigat/, 'scale-balance'], [/supply|logist|procure|inventor|warehous|shipping/, 'truck-outline'], [/lean|six sigma|process|operation/, 'cogs'], [/electric|circuit|electronic|embedded/, 'chip'], [/mechanic|carpent|weld|plumb|repair|civil|construct/, 'hammer-wrench'], [/cook|bak|chef|food/, 'chef-hat'], [/driv/, 'car-outline'], [/farm|garden|environment|sustainab/, 'leaf'], [/word|powerpoint|outlook|office|teams|sharepoint/, 'microsoft'],
  [/time|organi[sz]/, 'clock-outline'], [/problem|critical think|creativ|decision/, 'lightbulb-outline'],
];
const PLAIN: Glyph = 'star-four-points-outline';
/** A drawing for a skill that is no product, by what its name says. Always something. */
export const kindOf = (name: string): Glyph => KINDS.find(([re]) => re.test(key(name)))?.[1] ?? PLAIN;

const all = [...rows.map(([, name, ...more]) => ({ name, find: [name, ...more].map(key) })), ...OTHER.filter((n) => !byName.has(key(n))).map((name) => ({ name, find: [key(name)] }))];
/** Names to offer while typing: those that start with it, then those with a word that does. Not the ones in `have`. */
export function suggest(typed: string, have: string[], max = 8): string[] {
  const q = key(typed);
  if (!q) return [];
  const mine = new Set(have.map(key));
  const rank = (f: string[]) => (f.includes(q) ? 0 : f[0].startsWith(q) ? 1 : f.some((x) => x.startsWith(q)) ? 2 : f.some((x) => x.split(/[\s./-]+/).some((w) => w.startsWith(q))) ? 3 : 9);
  return all.map((s) => ({ s, r: rank(s.find) })).filter((x) => x.r < 9 && !x.s.find.some((f) => mine.has(f)))
    .sort((a, b) => a.r - b.r || a.s.name.length - b.s.name.length || a.s.name.localeCompare(b.s.name)).slice(0, max).map((x) => x.s.name);
}
