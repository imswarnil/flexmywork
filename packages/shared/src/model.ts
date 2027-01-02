// The shapes of Flexmywork's data. One description, used by the app (web, iOS, Android), the admin
// panel and the API, so all of them agree. It is the plan for the one app table, `flexmywork-app`
// (DynamoDB, one table, rows told apart by their keys). Stored today, by services/app: everything under
// USER#<id> below, and HANDLE#. What each route takes and answers is in services/app/API.md.
//
//   pk               sk                       what
//   USER#<id>        PROFILE                  a person with an account
//   USER#<id>        ENTRY#<id>               one work log entry (the heart of the product). The id starts
//                                            with the time it was made, so entries sort newest first. Its
//                                            embedding is kept on the same row and never leaves the API
//   USER#<id>        COMPANY#<id>             somewhere they worked
//   USER#<id>        PROJECT#<id>             a project, at a company or their own
//   USER#<id>        SKILL#<id>               a skill; the id is made from its name
//   USER#<id>        JOB#<id>                 a job they saved, often added by its link
//   USER#<id>        RESUME                   the text of the resume they imported
//   USER#<id>        COUNT#<date>             what they used that day (entries, searches...); deletes itself
//   USER#<id>        FOLDER#<id>              a folder for documents
//   USER#<id>        DOC#<id>                 a document they keep: a name, a note and a link (no file yet)
//   USER#<id>        SITE                     their public page: the handle, the theme, what is shown
//   USER#<id>        WATCH#<id>               a company they want to work at, and the openings found there
//   USER#<id>        PLAN                     which steps of their roadmap they ticked
//   USER#<id>        PREP#<jobId>             their notes for one job's interview
//   USER#<id>        NOTE#<id>                a notification; deletes itself
//   HANDLE#<handle>  SITE                     who holds a handle, and the copy of their page anyone may read
//
// The support chat has its own table, `flexmywork-support`, shared with the admin API:
//   USER#<id>        THREAD                   one per person: status, who wrote last, unread flags
//   USER#<id>        MSG#<time>#<id>          one message, from the person or from the team
//
// Planned, not stored:
//   IDEA#<id>        META | VOTE#<userId>     a roadmap suggestion and who voted for it
//   FLAG#<name>      META                     a feature switch
//
// The newsletter list stays in its own table (`flexmywork-newsletter`) and is linked by email.

export type Id = string;
export type IsoDate = string; // 2027-01-01
export type IsoTime = string; // 2027-01-01T09:30:00.000Z

export type Plan = 'free' | 'paid';

export type User = {
  id: Id; email: string; name?: string; role?: string;
  plan: Plan; createdAt: IsoTime; lastActiveAt?: IsoTime;
};

/** What a person says about themself. The API never stores an email address here. */
/** `avatar` is a file id (kind avatar) or ''. `GET me` also answers `avatarUrl`, a short-lived address for it. */
export type Profile = { name: string; headline: string; place: string; about: string; targetRole: string; links: string[]; education: Education[]; /** Up to five that interest them. */ industries?: string[]; avatar?: Id | '' };
export type Education = { school: string; degree: string; start: YearMonth; end: YearMonth };

/** One thing you did. Kept deliberately small: dated text with tags and links. */
export type Entry = {
  id: Id; date: IsoDate; text: string;
  tags: string[]; links: string[];
  kind?: 'worked' | 'learned' | 'challenge';
  /** A project named in free text, and/or one of the person's projects by id. */
  project?: string; projectId?: Id;
  /** Names of skills used. */
  skills: string[];
  /** One GIF: a GIPHY or Tenor file address, nothing else. */
  gif?: string;
  /** Kept in the log, never sent to a model and never put on a resume. */
  private?: boolean;
  source: 'app' | 'claude' | 'github' | 'import';
  createdAt: IsoTime; updatedAt: IsoTime;
};

/** A year and month (2024-03) or only a year (2024); "" for none. */
export type YearMonth = string;

/** Somewhere the person worked. When confidential, `alias` is shown in place of the name wherever text leaves the log. */
export type Company = {
  id: Id; name: string; industry: string; role: string; start: YearMonth; end: YearMonth; place: string;
  confidential: boolean; alias: string; createdAt: IsoTime; updatedAt: IsoTime;
};

/** A project. With no companyId it is a side project. */
export type ProjectStatus = 'idea' | 'building' | 'shipped' | 'paused';
export type ProjectImage = { fileId: Id; caption: string };
/**
 * The API always answers every field; the newer ones are optional here only so that data written before
 * them still fits. `side` is true when there is no company. `links` are the plain addresses and `linkList`
 * the same links with their labels. `skills` is `tech` again with each name's id in the skills list.
 * `coverUrl` (and `url` on each image, in `GET project`) is a five-minute address: never keep it.
 */
export type Project = {
  id: Id; name: string; companyId?: Id; about: string; links: string[]; tech: string[]; createdAt: IsoTime; updatedAt: IsoTime;
  side?: boolean; role?: string; status?: ProjectStatus | ''; start?: YearMonth; end?: YearMonth; summary?: string; highlights?: string[]; outcome?: string;
  problem?: string; features?: string[]; learned?: string; /** '' and its company's counts. */ industry?: string;
  /** The lines of `features`, each with a picture of the project and the card of its plan, or ''. */ featureList?: { text: string; fileId: Id | ''; taskId: Id | '' }[];
  results?: { label: string; value: string; before: string; after: string; how: string; entryId: Id | '' }[];
  teamSize?: number | null; linkList?: { label: string; url: string }[]; skills?: { id: Id; name: string; icon?: string }[];
  images?: ProjectImage[]; cover?: Id | ''; coverUrl?: string;
};
/** `GET project?id=`: one project in full, with its company and the entries filed under it. */
export type ProjectDetail = {
  project: Project & { images: (ProjectImage & { url: string; name: string; type: string; size: number })[]; coverUrl: string };
  company: Company | null;
  entries: { count: number; firstDate: IsoDate | ''; lastDate: IsoDate | ''; latest: Entry[] };
  expiresIn: number;
};

export type SkillLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';
/** `icon` is a slug the app maps to a picture: the person's choice, else the built-in one for the name (SKILL_ICONS), else none.
 *  `group` is '' until the person moves it (the app then guesses). `note` is theirs only: never on the public page or given to a tool. */
export type SkillGroup = 'technical' | 'code' | 'tool' | 'managerial' | 'interpersonal' | 'domain' | 'spoken';
export type Skill = { id: Id; name: string; level?: SkillLevel; wantToLearn: boolean; handsOn: boolean; lastUsed: string; icon?: string; group?: SkillGroup | ''; note?: string; createdAt: IsoTime; updatedAt: IsoTime };

export type JobStatus = 'saved' | 'applied' | 'interview' | 'offer' | 'closed';
/** A job the person saved. `text` comes only when one job is read, not in the list. */
export type Job = {
  id: Id; title: string; company: string; place: string; url: string; requirements: string[];
  status: JobStatus; notes: string; resumeId?: Id | ""; appliedAt?: IsoTime | ""; text?: string; hasText: boolean; createdAt: IsoTime; updatedAt: IsoTime;
};

/** What `POST link` reads from a public page. `job` is null when the page is not a job posting. */
export type LinkedPage = {
  url: string; title: string; site: string; text: string; truncated: boolean;
  job: { title: string; company: string; place: string; type: string; description: string; requirements: string[] } | null;
};

/** A resume's text read without AI: a first draft for the person to correct. */
export type ParsedResume = {
  name: string; headline: string; place: string; links: string[]; summary: string;
  experience: { title: string; company: string; place: string; start: YearMonth; end: YearMonth; current: boolean; bullets: string[] }[];
  education: { school: string; degree: string; start: YearMonth; end: YearMonth; lines: string[] }[];
  skills: string[];
  projects: { name: string; about: string; tech: string[]; links: string[] }[];
  other: { heading: string; lines: string[] }[];
};

/** One result of a search of the log. `score` is 0 to 1. */
export type SearchResult = { entry: Entry; score: number };

export type Resume = { id: Id; userId: Id; jobTitle: string; jobDescription: string; body: string; entryIds: Id[]; createdAt: IsoTime };

/** A folder for documents. Two levels at most: a folder with a parentId sits inside a top folder. */
export type Folder = { id: Id; name: string; parentId?: Id; createdAt: IsoTime; updatedAt: IsoTime };
export type DocKind = 'offer' | 'payslip' | 'certificate' | 'letter' | 'review' | 'id' | 'resume' | 'contract' | 'other';
/** A document the person keeps: a name, a note, and either a file of their own (`fileId`, kind document) or a link to where it is. */
export type Doc = {
  id: Id; name: string; folderId?: Id; kind: DocKind; note: string; link: string; tags: string[]; companyId?: Id; fileId?: Id;
  date: IsoDate | ''; createdAt: IsoTime; updatedAt: IsoTime;
};

// ---- The website (public profile) ----
export type SiteTheme = 'paper' | 'ink' | 'mono' | 'serif' | 'bold' | 'grid';
export const SITE_THEMES: SiteTheme[] = ['paper', 'ink', 'mono', 'serif', 'bold', 'grid'];
/** Shown or not, and which: "all", or ids in the order to show. */
export type SitePick = { show: boolean; items: 'all' | Id[] };
export type Site = {
  handle: string; published: boolean; publishedAt: IsoTime | ''; theme: SiteTheme;
  sections: {
    about: { show: boolean }; links: { show: boolean };
    experience: SitePick; projects: SitePick; skills: SitePick;
    /** Entry ids, up to 30. Never "all": an entry is public only when it was picked. */
    log: { show: boolean; items: Id[] };
  };
  updatedAt: IsoTime | '';
};
export type PublicProject = { name: string; about: string; tech: string[]; links: string[] };
/** What `GET public?handle=` answers, and `preview` of `GET site`. No ids, no email, no private or confidential thing. */
export type PublicPage = {
  handle: string; theme: SiteTheme; name: string; headline: string; place: string; about: string; links: string[];
  experience: { company: string; role: string; industry: string; place: string; start: YearMonth; end: YearMonth; projects: PublicProject[] }[];
  projects: PublicProject[];
  skills: { name: string; level?: SkillLevel; icon?: string }[];
  entries: { date: IsoDate; text: string; kind: string; tags: string[]; skills: string[]; project?: string }[];
  publishedAt: IsoTime;
};

// ---- Dream roles and careers pages ----
export type Finding = { title: string; url: string; place?: string; score: number; match: boolean; matched: string[]; firstSeen: IsoDate; lastSeen: IsoDate };
export type Watch = {
  id: Id; company: string; url: string; titles: string[]; keywords: string[]; findings: Finding[];
  lastChecked: IsoTime | ''; lastResult: '' | 'ok' | 'empty'; createdAt: IsoTime; updatedAt: IsoTime;
};
/** What `POST watch-check` answers. `fresh` are the matches not seen before this check. */
export type WatchCheck = { watch: Watch; result: 'ok' | 'empty'; found: number; matches: number; fresh: Finding[]; message: string };

// ---- Resume documents (the editor's own document, kept as it is given) ----
/** `id` is the server's; `rev` goes up by one on every save and guards against another tab saving over this one. */
export type ResumeMeta = { id: Id; name: string; rev: number; bytes: number; createdAt: IsoTime; updatedAt: IsoTime };
export type ResumeDoc<D = unknown> = ResumeMeta & { doc: D };
/** The 409 answer of `POST resume-doc`: someone else saved first. `rev` is the saved one. */
export type ResumeConflict = { ok: false; error: string; conflict: true; rev: number };

// ---- Files (each person's private folder; bytes go straight to storage with a signed address) ----
export type FileKind = 'project-image' | 'document' | 'avatar';
export type StoredFile = { id: Id; kind: FileKind; name: string; type: string; size: number; status: 'pending' | 'ready'; createdAt: IsoTime };
export type FileUpload = { file: StoredFile; upload: { url: string; method: 'PUT'; headers: Record<string, string>; expiresIn: number } };
export type FileList = { on: boolean; files: StoredFile[]; used: { count: number; bytes: number }; max: { count: number; bytes: number; perKind: Record<FileKind, number> } };

// ---- Ask your log: the person's own entries, as quotes with dates. Nothing here is written by us. ----
export type AskQuote = {
  id: Id; date: IsoDate; month: string; text: string; kind: Entry['kind']; tags: string[]; skills: string[];
  project: string; projectId: Id | ''; company: string; companyId: Id | ''; private: boolean; score: number;
};
export type AskFilter = { projectId?: Id; kind?: Entry['kind']; tag?: string; from?: IsoDate; to?: IsoDate; includePrivate?: boolean };
export type AskAnswer = {
  q: string; mode: 'meaning' | 'words'; count: number; total: number; range: { from: IsoDate; to: IsoDate } | null; privateLeftOut: number;
  quotes: AskQuote[];
  byMonth: { month: string; count: number; ids: Id[] }[];
  byProject: { projectId: Id | ''; project: string; companyId: Id | ''; company: string; count: number; ids: Id[] }[];
  byCompany: { companyId: Id | ''; company: string; count: number; ids: Id[] }[];
  skills: { name: string; icon?: string; count: number }[];
  followUps: { label: string; filter: AskFilter }[];
};

// ---- Goals ----
export type GoalStatus = 'open' | 'paused' | 'done' | 'dropped';
export type GoalStep = { id: string; text: string; done: boolean; doneAt: IsoTime | '' };
export type Goal = {
  id: Id; title: string; why: string; target: string; status: GoalStatus; steps: GoalStep[]; skills: string[];
  jobId?: Id; watchId?: Id; createdAt: IsoTime; updatedAt: IsoTime;
};

// ---- The roadmap ----
export type PlanStep = {
  id: string; kind: 'goal' | 'learn' | 'refresh' | 'prove' | 'log' | 'apply'; title: string; reason: string;
  skill?: string; jobId?: Id; done: boolean; doneAt: IsoTime | '';
};
/** Built from the person's own rows by fixed rules: every count and date is theirs. */
export type CareerPlan = {
  /** From a goal of the person's own it also carries `goalId`, `target` and how many of its steps are done. */
  goal: { title: string; company: string; from: 'profile' | 'goal' | 'watch' | 'job' | ''; goalId?: Id; target?: string; steps?: { done: number; total: number } };
  have: { name: string; icon?: string; count: number; firstUsed: IsoDate; lastUsed: IsoDate; level?: SkillLevel; asked: number }[];
  missing: { name: string; icon?: string; jobs: number; watches: number; wantToLearn: boolean }[];
  steps: PlanStep[];
  basis: { entries: number; jobs: number; watches: number; firstEntry: IsoDate | ''; lastEntry: IsoDate | '' };
};

// ---- Interview preparation ----
export type PrepareTheme = {
  id: string; kind: 'skill' | 'duty'; title: string; question: string;
  evidence: { entry: Entry; score: number }[]; note: string;
};
export type Prepare = {
  job: { id: Id; title: string; company: string; status: JobStatus; hasText: boolean };
  themes: PrepareTheme[]; gaps: string[];
  checklist: { id: string; text: string; done: boolean }[];
  note: string;
};

// ---- Notifications ----
export type Notification = {
  id: Id; kind: 'match' | 'support' | 'resume'; title: string; body: string;
  screen: 'jobs' | 'support' | 'resume'; ref: string; read: boolean; createdAt: IsoTime;
};

// ---- Support chat (table flexmywork-support, shared with the admin API) ----
export type SupportMessage = { id: string; at: IsoTime; from: 'person' | 'team'; text: string };
/** As the person's app gets it. `unread`: the team wrote and the person has not opened it. */
export type SupportThread = { status: 'none' | 'open' | 'answered' | 'closed'; unread: boolean; lastAt: IsoTime | '' };
/** The THREAD row as it is stored, for the admin API. */
export type SupportThreadRow = {
  pk: string; sk: 'THREAD'; inbox: 'THREAD'; email?: string; status: 'open' | 'answered' | 'closed';
  lastAt: IsoTime; lastFrom: 'person' | 'team'; lastTeamAt?: IsoTime;
  unreadForTeam: boolean; unreadForPerson?: boolean; count: number; createdAt: IsoTime; updatedAt: IsoTime;
};

export type IdeaState = 'new' | 'planned' | 'building' | 'shipped' | 'declined';
export type Idea = { id: Id; title: string; detail?: string; state: IdeaState; votes: number; createdAt: IsoTime };

/** A feature switch: off, on for everyone, or on for some people first. */
export type Flag = { name: string; state: 'off' | 'on' | 'some'; userIds?: Id[] };

// ---- Icons for skills ----
// Common technology names (lower-case) and the slug of the icon the app draws for each. The same data
// as services/app/src/icons.mjs, which the API uses; a test there keeps the two equal, so change both.
// prettier-ignore
export const SKILL_ICONS: Record<string, string> = {
  "javascript": "javascript", "js": "javascript", "typescript": "typescript", "ts": "typescript", "python": "python", "java": "java",
  "kotlin": "kotlin", "swift": "swift", "go": "go", "golang": "go", "rust": "rust", "c": "c", "c++": "cpp", "c#": "csharp", ".net": "dotnet",
  "dotnet": "dotnet", "php": "php", "ruby": "ruby", "scala": "scala", "dart": "dart", "elixir": "elixir", "r": "r", "bash": "bash", "shell": "bash",
  "sql": "sql", "html": "html", "css": "css", "sass": "sass", "tailwind": "tailwind", "tailwind css": "tailwind", "bootstrap": "bootstrap",
  "react": "react", "react.js": "react", "reactjs": "react", "react native": "reactnative", "expo": "expo", "next.js": "nextjs", "nextjs": "nextjs",
  "vue": "vue", "vue.js": "vue", "nuxt": "nuxt", "angular": "angular", "svelte": "svelte", "astro": "astro", "redux": "redux", "jquery": "jquery",
  "node": "nodejs", "node.js": "nodejs", "nodejs": "nodejs", "express": "express", "nestjs": "nestjs", "deno": "deno", "bun": "bun",
  "django": "django", "flask": "flask", "fastapi": "fastapi", "rails": "rails", "ruby on rails": "rails", "laravel": "laravel", "spring": "spring",
  "spring boot": "spring", "flutter": "flutter", "android": "android", "ios": "apple", "graphql": "graphql", "rest": "api", "rest api": "api",
  "grpc": "grpc", "postgres": "postgres", "postgresql": "postgres", "mysql": "mysql", "sqlite": "sqlite", "mariadb": "mariadb", "mongodb": "mongodb",
  "redis": "redis", "dynamodb": "dynamodb", "elasticsearch": "elasticsearch", "cassandra": "cassandra", "oracle": "oracle",
  "sql server": "sqlserver", "snowflake": "snowflake", "bigquery": "bigquery", "redshift": "redshift", "kafka": "kafka", "rabbitmq": "rabbitmq",
  "aws": "aws", "amazon web services": "aws", "lambda": "lambda", "s3": "s3", "ec2": "ec2", "cloudfront": "cloudfront", "azure": "azure",
  "gcp": "gcp", "google cloud": "gcp", "firebase": "firebase", "supabase": "supabase", "cloudflare": "cloudflare", "vercel": "vercel",
  "netlify": "netlify", "heroku": "heroku", "docker": "docker", "kubernetes": "kubernetes", "k8s": "kubernetes", "terraform": "terraform",
  "ansible": "ansible", "jenkins": "jenkins", "github actions": "githubactions", "gitlab": "gitlab", "git": "git", "github": "github",
  "bitbucket": "bitbucket", "linux": "linux", "nginx": "nginx", "prometheus": "prometheus", "grafana": "grafana", "datadog": "datadog",
  "sentry": "sentry", "pytorch": "pytorch", "tensorflow": "tensorflow", "scikit-learn": "scikitlearn", "pandas": "pandas", "numpy": "numpy",
  "spark": "spark", "airflow": "airflow", "dbt": "dbt", "hadoop": "hadoop", "jupyter": "jupyter", "tableau": "tableau", "power bi": "powerbi",
  "excel": "excel", "looker": "looker", "figma": "figma", "sketch": "sketch", "photoshop": "photoshop", "illustrator": "illustrator",
  "after effects": "aftereffects", "blender": "blender", "jira": "jira", "confluence": "confluence", "notion": "notion", "slack": "slack",
  "salesforce": "salesforce", "apex": "apex", "hubspot": "hubspot", "sap": "sap", "servicenow": "servicenow", "shopify": "shopify",
  "wordpress": "wordpress", "stripe": "stripe", "selenium": "selenium", "cypress": "cypress", "playwright": "playwright", "jest": "jest",
  "postman": "postman", "webpack": "webpack", "vite": "vite", "openai": "openai", "claude": "claude", "langchain": "langchain", "unity": "unity",
};

/** The icon slug for a skill's name, or undefined when the name is not one we know. */
export const iconFor = (name: string): string | undefined => {
  const key = name.trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(SKILL_ICONS, key) ? SKILL_ICONS[key] : undefined;
};
