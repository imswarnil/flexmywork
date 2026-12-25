// The shapes of Flexmywork's data. One description, used by the app (web, iOS, Android), the admin
// panel and the API, so all of them agree. Nothing here is stored yet: it is the plan for the one
// app table, `flexmywork-app` (DynamoDB, one table, rows told apart by their keys).
//
//   pk               sk                       what
//   USER#<id>        PROFILE                  a person with an account
//   USER#<id>        ENTRY#<date>#<id>        one work log entry (the heart of the product)
//   USER#<id>        RESUME#<id>              a résumé made for one job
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

/** One thing you did. Kept deliberately small: dated text with tags and links. */
export type Entry = {
  id: Id; userId: Id; date: IsoDate; text: string;
  tags: string[]; links: string[];
  source: 'app' | 'github' | 'import';
  createdAt: IsoTime; updatedAt: IsoTime;
};

export type Resume = { id: Id; userId: Id; jobTitle: string; jobDescription: string; body: string; entryIds: Id[]; createdAt: IsoTime };

export type Doc = { id: Id; userId: Id; name: string; kind: 'offer' | 'payslip' | 'certificate' | 'other'; fileKey: string; createdAt: IsoTime };

export type CaseStatus = 'open' | 'waiting-on-us' | 'waiting-on-them' | 'closed';
export type Case = { id: Id; userId?: Id; email: string; subject: string; status: CaseStatus; createdAt: IsoTime; updatedAt: IsoTime };
export type CaseMessage = { caseId: Id; from: 'person' | 'team'; text: string; at: IsoTime };

export type IdeaState = 'new' | 'planned' | 'building' | 'shipped' | 'declined';
export type Idea = { id: Id; title: string; detail?: string; state: IdeaState; votes: number; createdAt: IsoTime };

/** A feature switch: off, on for everyone, or on for some people first. */
export type Flag = { name: string; state: 'off' | 'on' | 'some'; userIds?: Id[] };
