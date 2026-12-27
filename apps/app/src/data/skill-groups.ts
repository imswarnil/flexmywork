// How skills are sorted, and the one way to say how well. A person can move a skill to any group; until
// they do, the group is guessed here from its name. This file has no imports, so a test can run it.

export const GROUPS = ['technical', 'code', 'tool', 'managerial', 'interpersonal', 'domain', 'spoken'] as const;
export type SkillGroup = (typeof GROUPS)[number];
export const GROUP_NAME: Record<SkillGroup, string> = { technical: 'Technical', code: 'Languages and frameworks', tool: 'Tools and platforms', managerial: 'Managerial', interpersonal: 'Interpersonal', domain: 'Domain knowledge', spoken: 'Spoken languages' };
export const GROUP_SAYS: Record<SkillGroup, string> = {
  technical: 'How you build and run things', code: 'What you write it in', tool: 'What you work with', managerial: 'Leading people and work', interpersonal: 'Working with others', domain: 'What you know about a field', spoken: 'Languages you speak',
};

const words = (text: string) => new Set(text.split('|'));
const SPOKEN = words('english|hindi|french|german|spanish|portuguese|italian|dutch|polish|russian|ukrainian|turkish|arabic|hebrew|persian|farsi|urdu|bengali|bangla|tamil|telugu|marathi|gujarati|kannada|malayalam|punjabi|odia|assamese|nepali|sinhala|mandarin|chinese|cantonese|japanese|korean|vietnamese|thai|indonesian|malay|tagalog|filipino|swahili|yoruba|igbo|hausa|amharic|zulu|afrikaans|greek|czech|slovak|hungarian|romanian|bulgarian|serbian|croatian|swedish|norwegian|danish|finnish|estonian|latvian|lithuanian|sanskrit|latin|sign language|british sign language|american sign language');
// Languages and frameworks, among the products we know. The rest of those are tools.
const CODE = words('.net|a-frame|adonisjs|akka|alpine.js|angular|angularmaterial|ant design|apex|apl|astro|awk|babylon.js|backbone.js|ballerina|bash|blazor|bootstrap|bulma|bun|c|c#|c++|cakephp|chakra ui|clojure|clojurescript|cobol|codeigniter|coffeescript|crystal|css|css3|cuda|d3.js|dart|delphi|deno|django|dropwizard|electron|elixir|elm|embedded c|ember|erlang|expo|express|f#|fastapi|fastify|flask|flutter|fortran|gatsby|gleam|gnu octave|go|google apps script|grails|graphql|groovy|grpc|gsap|handlebars|haskell|haxe|hibernate|html|htmx|ionic|java|javascript|jetpack compose|jquery|json|julia|keras|kotlin|ktor|langchain|langgraph|laravel|latex|less|livewire|lua|luau|markdown|material ui|matlab|matplotlib|meteor|mobx|mongoose|nestjs|next.js|ngrx|nim|node.js|numpy|nuxt|objective-c|ocaml|opencv|opengl|p5.js|pandas|perl|phoenix|php|powershell|preact|prisma|prolog|purescript|python|pytorch|qt|quarkus|quasar|qwik|r|racket|react|react bootstrap|react hook form|react native|react query|react router|redux|remix|ruby|ruby on rails|rust|sass|scala|scikit-learn|scipy|seaborn|shadcn|socket.io|solidity|solidjs|spring|sql|sqlalchemy|streamlit|styled-components|svelte|swift|symfony|systemverilog|tailwind css|tensorflow|three.js|trpc|typeorm|typescript|verilog|visualbasic|vlang|vue.js|vuetify|vyper|web3.js|webassembly|webgl|webgpu|xaml|xml|yaml|yii|zig|zod');
const RULES: [SkillGroup, RegExp][] = [
  ['managerial', /\b(leadership|leading|lead (a|the)?|manage(ment|r)?|managing|scrum|agile|kanban|hiring|recruit\w*|interviewing|budget\w*|forecast\w*|delegat\w*|strategy|roadmap\w*|planning|okrs?|prioriti[sz]\w*|supervis\w*|governance)\b/],
  ['interpersonal', /\b(communicat\w*|negotiat\w*|public speaking|speaking|present(ation|ing)\w*|mentor\w*|coach\w*|teach\w*|train(ing|er)|listen\w*|empathy|team ?work|collaborat\w*|conflict\w*|facilitat\w*|storytell\w*|adaptab\w*|patience|persuasion|networking events|relationship\w*|customer support|customer success|writing|problem solving|critical thinking|creativity|decision making)\b/],
  ['domain', /\b(account(ing|s)|bookkeep\w*|tax\w*|gst|audit\w*|payroll|financ\w*|bank\w*|insur\w*|invest\w*|market\w*|seo|sales|brand\w*|public relations|legal|law|contract\w*|complian\w*|nurs\w*|patient\w*|clinic\w*|medic\w*|health\w*|first aid|pharma\w*|logistic\w*|supply chain|procure\w*|inventory|retail|e-?commerce|real estate|curriculum|educat\w*|farm\w*|cook\w*|driv\w*|carpent\w*|event planning|hospitality|six sigma|lean)\b/],
  ['technical', /\b(api|apis|back.?end|front.?end|full.?stack|software|architect\w*|microservices?|system design|distributed|design systems?|devops|ci\/?cd|cloud|serverless|reliab\w*|observab\w*|monitor\w*|perform\w*|migrat\w*|test(s|ing)?|automation|accessib\w*|secur\w*|penetration|network\w*|incident\w*|on.?call|code review|debug\w*|algorithm\w*|data\w*|machine learning|deep learning|language processing|computer vision|statistic\w*|analy\w*|visuali\w*|a\/b|ux|ui|user research|wirefram\w*|prototyp\w*|web\w*|mobile|embedded|electronic\w*|electrical|mechanical|engineering|cach\w*|queue\w*|integrat\w*|3d|animation|video|photograph\w*|illustration|sound)\b/],
];

/** `product` says whether the name is one we have a logo for (data/skill-list). */
export function guessGroup(name: string, product = false): SkillGroup {
  const n = name.trim().toLowerCase().replace(/\s+/g, ' '), plain = n.replace(/\s*\(.*\)$|\s+v?\d+(\.\d+)*(\+|\.x)?$/g, '').trim();
  if (SPOKEN.has(plain) || /\b(spoken|fluent|native speaker)\b/.test(n)) return 'spoken';
  if (CODE.has(plain)) return 'code';
  if (/^(excel|powerpoint|microsoft \w+|outlook|sharepoint|power bi|tableau)$/.test(plain)) return 'tool';
  if (plain === 'scrum') return 'managerial';
  if (/^technical writing$/.test(plain)) return 'technical';
  if (product) return 'tool';
  return RULES.find(([, re]) => re.test(n))?.[0] ?? 'domain';
}

// ---- How well ----
/** One choice in place of a level, "hands-on" and "want to learn". It is saved with the fields the API has always had. */
export const WAYS = ['learning', 'basics', 'own', 'asked'] as const;
export type Way = (typeof WAYS)[number];
export const WAY_NAME: Record<Way, string> = { learning: 'Learning', basics: 'Know the basics', own: 'Use it on my own', asked: 'Others ask me' };
export const WAY_SAYS: Record<Way, string> = { learning: 'You are still learning it', basics: 'You can do simple things with it', own: 'You do real work with it, without help', asked: 'People come to you with their questions about it' };
// A language you speak is not something "others ask you about": the same four steps, in the words people use for it.
const SPOKEN_NAME: Record<Way, string> = { learning: 'Learning', basics: 'Basic', own: 'Work in it', asked: 'Fluent' };
const SPOKEN_SAYS: Record<Way, string> = { learning: 'You are still learning it', basics: 'You can get by in simple talk', own: 'You can hold a meeting and write in it', asked: 'You speak and write it with ease' };
export const wayName = (way: Way, group?: SkillGroup) => (group === 'spoken' ? SPOKEN_NAME : WAY_NAME)[way];
export const waySays = (way: Way, group?: SkillGroup) => (group === 'spoken' ? SPOKEN_SAYS : WAY_SAYS)[way];
type Level = 'beginner' | 'intermediate' | 'advanced' | 'expert';
type Said = { level?: Level; wantToLearn?: boolean };
/** `advanced` came from an older form with four levels. It reads as "Use it on my own", and stays as it is until they choose again. */
export const wayOf = (s: Said): Way | '' => (s.wantToLearn ? 'learning' : s.level === 'beginner' ? 'basics' : s.level === 'expert' ? 'asked' : s.level ? 'own' : '');
/** What to save for a choice. '' takes the answer off. A skill being learned has no level: the API holds to that too. */
export function savedAs(way: Way | '', was?: Said): { wantToLearn: boolean; level?: Level | '' } {
  if (way === 'learning') return { wantToLearn: true };
  return { wantToLearn: false, level: way === 'basics' ? 'beginner' : way === 'asked' ? 'expert' : way === 'own' ? (was?.level === 'advanced' && !was.wantToLearn ? 'advanced' : 'intermediate') : '' };
}
/** 0 for not said or learning, then 1 to 3. */
export const wayRank = (way: Way | '') => (way === '' ? 0 : WAYS.indexOf(way));
