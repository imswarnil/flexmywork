// The shapes of Flexmywork's data. One description, used by the app (web, iOS, Android), the admin
// panel and the API, so all of them agree. It is the plan for the one app table, `flexmywork-app`
// (DynamoDB, one table, rows told apart by their keys). Stored today, by services/app: everything under
// USER#<id> below except DOC. What each route takes and answers is in services/app/API.md.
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
//   USER#<id>        DOC#<id>                 a document they keep (file itself lives in S3)
//   CASE#<id>        META | MSG#<time>        a support case and its messages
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
export type Profile = { name: string; headline: string; place: string; about: string; targetRole: string; links: string[] };

/** One thing you did. Kept deliberately small: dated text with tags and links. */
export type Entry = {
  id: Id; date: IsoDate; text: string;
  tags: string[]; links: string[];
  kind?: 'shipped' | 'learned' | 'helped';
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
export type Project = { id: Id; name: string; companyId?: Id; about: string; links: string[]; tech: string[]; createdAt: IsoTime; updatedAt: IsoTime };

export type SkillLevel = 'beginner' | 'intermediate' | 'advanced' | 'expert';
export type Skill = { id: Id; name: string; level?: SkillLevel; wantToLearn: boolean; createdAt: IsoTime; updatedAt: IsoTime };

export type JobStatus = 'saved' | 'applied' | 'interview' | 'offer' | 'closed';
/** A job the person saved. `text` comes only when one job is read, not in the list. */
export type Job = {
  id: Id; title: string; company: string; place: string; url: string; requirements: string[];
  status: JobStatus; notes: string; text?: string; hasText: boolean; createdAt: IsoTime; updatedAt: IsoTime;
};

/** What `POST link` reads from a public page. `job` is null when the page is not a job posting. */
export type LinkedPage = {
  url: string; title: string; site: string; text: string; truncated: boolean;
  job: { title: string; company: string; place: string; type: string; description: string; requirements: string[] } | null;
};

/** A resume's text read without AI: a first draft for the person to correct. */
export type ParsedResume = {
  name: string; summary: string;
  experience: { title: string; company: string; place: string; start: YearMonth; end: YearMonth; current: boolean; bullets: string[] }[];
  education: { school: string; degree: string; start: YearMonth; end: YearMonth; lines: string[] }[];
  skills: string[];
  other: { heading: string; lines: string[] }[];
};

/** One result of a search of the log. `score` is 0 to 1. */
export type SearchResult = { entry: Entry; score: number };

export type Resume = { id: Id; userId: Id; jobTitle: string; jobDescription: string; body: string; entryIds: Id[]; createdAt: IsoTime };

export type Doc = { id: Id; userId: Id; name: string; kind: 'offer' | 'payslip' | 'certificate' | 'other'; fileKey: string; createdAt: IsoTime };

export type CaseStatus = 'open' | 'waiting-on-us' | 'waiting-on-them' | 'closed';
export type Case = { id: Id; userId?: Id; email: string; subject: string; status: CaseStatus; createdAt: IsoTime; updatedAt: IsoTime };
export type CaseMessage = { caseId: Id; from: 'person' | 'team'; text: string; at: IsoTime };

export type IdeaState = 'new' | 'planned' | 'building' | 'shipped' | 'declined';
export type Idea = { id: Id; title: string; detail?: string; state: IdeaState; votes: number; createdAt: IsoTime };

/** A feature switch: off, on for everyone, or on for some people first. */
export type Flag = { name: string; state: 'off' | 'on' | 'some'; userIds?: Id[] };
