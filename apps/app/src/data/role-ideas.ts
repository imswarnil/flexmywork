// Roles to look for, from what a person has: the role they want, the ones they held, and the ones their skills are asked for in. Fixed rules
// and a short list; nothing is sent anywhere. A role from skills needs two of them, so one tool never decides what somebody is.
const ROLES: [string, string[]][] = [
  ['Backend Engineer', ['python', 'java', 'go', 'node.js', 'postgresql', 'mysql', 'redis', 'apache kafka', 'django', 'spring', 'ruby', 'php', 'backend apis', 'c#', 'rust']],
  ['Frontend Engineer', ['react', 'typescript', 'javascript', 'vue.js', 'angular', 'css', 'html', 'next.js', 'svelte', 'accessibility', 'tailwind css']],
  ['Full Stack Engineer', ['react', 'node.js', 'typescript', 'postgresql', 'next.js', 'django', 'ruby on rails']],
  ['Platform Engineer', ['kubernetes', 'terraform', 'docker', 'aws', 'google cloud', 'microsoft azure', 'helm', 'observability', 'prometheus', 'grafana']],
  ['DevOps Engineer', ['docker', 'kubernetes', 'jenkins', 'terraform', 'ansible', 'github actions', 'linux', 'aws']],
  ['Mobile Engineer', ['swift', 'kotlin', 'flutter', 'react native', 'android', 'ios', 'xcode']],
  ['Data Engineer', ['apache spark', 'apache airflow', 'snowflake', 'dbt', 'apache kafka', 'sql', 'bigquery', 'databricks']],
  ['Data Analyst', ['sql', 'excel', 'tableau', 'power bi', 'looker', 'python', 'statistics']],
  ['Machine Learning Engineer', ['pytorch', 'tensorflow', 'scikit-learn', 'python', 'machine learning', 'hugging face', 'deep learning']],
  ['Salesforce Developer', ['salesforce', 'apex', 'lightning web components', 'soql', 'visualforce', 'flow']],
  ['Revenue Operations Manager', ['salesforce', 'hubspot', 'marketo', 'lead routing', 'forecasting', 'crm']],
  ['Product Designer', ['figma', 'sketch', 'prototyping', 'user research', 'design systems', 'wireframing']],
  ['Product Manager', ['roadmapping', 'user research', 'jira', 'product strategy', 'a/b testing', 'prioritisation']],
  ['Digital Marketing Manager', ['seo', 'google ads', 'google analytics', 'content marketing', 'hubspot', 'email marketing', 'social media']],
  ['QA Engineer', ['selenium', 'cypress', 'playwright', 'testing', 'test automation', 'postman']],
  ['Project Manager', ['jira', 'scrum', 'agile', 'stakeholder management', 'risk management', 'budgeting']],
];
/** One role as a search takes it. Commas stand between roles there, so "Staff engineer, platform" goes in as one without its comma. */
export const oneRole = (role: string) => role.replace(/\s*,\s*/g, ' ').trim();
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export type RoleIdea = { role: string; why: string };
export function roleIdeas({ target = '', held = [], skills = [], most = 5 }: { target?: string; held?: string[]; skills?: string[]; most?: number }): RoleIdea[] {
  const out: RoleIdea[] = [], add = (role: string, why: string) => { const r = oneRole(role); if (r && r.length <= 80 && !out.some((x) => same(x.role, r))) out.push({ role: r, why }); };
  add(target, 'The role you want');
  for (const r of held.slice(0, 2)) add(r, 'A role you held');
  const mine = new Set(skills.map((s) => s.toLowerCase()));
  for (const { role, hits } of ROLES.map(([role, needs]) => ({ role, hits: needs.filter((s) => mine.has(s)) })).filter((x) => x.hits.length >= 2).sort((a, b) => b.hits.length - a.hits.length)) add(role, `${hits.length} of your skills`);
  return out.slice(0, most);
}
