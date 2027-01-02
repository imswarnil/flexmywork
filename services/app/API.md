# The app API

The backend of `app.flexmywork.com`. One Lambda (`flexmywork-app-api`) behind `https://app.flexmywork.com/api/*`.
This file is the contract. If the code and this file disagree, that is a bug: fix one of them.

## Every call

- **Address:** `https://app.flexmywork.com/api/<route>`.
- **Who is asking:** the header `x-fmw-token` holds the ID token from the app's sign-in. The person is the
  token's `sub` and nothing else: no id in the address, query or body ever chooses whose data is read.
- **A POST** sends JSON, with `content-type: application/json` and `x-amz-content-sha256` (the SHA-256 of the
  body, in hex). `apps/app/src/lib/api.ts` already does both.
- **A good answer** is `200` with `{ "ok": true, ... }`.
- **A bad answer** is `{ "ok": false, "error": "<a plain line the screen can show as it is>" }` with one of:

| Status | Meaning | What the app does |
| --- | --- | --- |
| 400 | The request is malformed, the route is unknown, or the thing named by `id` is not there | Show the line |
| 401 | No token, or one that is wrong or expired | Sign in again |
| 405 | Not GET or POST | A bug in the caller |
| 409 | `POST resume-doc` only: the resume was changed somewhere else. The answer also holds `conflict: true` and the saved `rev` | Offer "load theirs" or "save mine over it" |
| 422 | Refused: a field failed its check, a limit was reached, or a feature is not switched on | Show the line |
| 429 | Too many of one thing today (GIF searches, links, searches) | Show the line; it says when to come back |
| 500 | Our fault | "That did not work. Try again." |

Never 403 or 404 (CloudFront turns those into a page).

- **Several GETs at once:** `POST read` with `{ "get": ["me", "jobs", "resume-doc?id=..."] }`, up to 12, answers
  `{ ok, answers: [{ status, body }] }` in the same order; each `body` is what that GET would have answered. Everything but `export`.
  The app does this by itself (`apps/app/src/lib/api.ts`): what is asked for in the same moment goes as one call, because all people
  together share a set number of calls at one instant.
- **Ids** are made by the server. Entries, companies, projects and jobs: `20261225T101500123Z-1a2b3c4d5e6f`
  (the time it was made, then random), so they sort by time. A skill's id is 16 hex characters made from its name.
- **Text** is trimmed, unseen characters are dropped, and anything that holds a real key (AWS, Stripe, GitHub,
  Slack, a private key block, a signed token, a long mixed run) is refused with 422 and
  `"This looks like it holds a key or a password. Take it out and save again."`. That check runs on every free
  text field of every route below.
- A field the API does not name is ignored, never stored.
- A request body may be 16 KB; `job` may be 64 KB, `resume` 200 KB, `resume-doc` 256 KB, `upskill` 64 KB and `write` 32 KB.
- **A model writes only when `write` is called**, and what it writes is a suggestion that is not saved ("Help with writing"). The only other
  model call is the embedding of an entry for search. The plan,
  the interview preparation, the careers check, the resume reader and `ask` are plain rules over the person's own
  rows: every count, date and line they answer comes from something the person wrote or saved.
- **Two routes need no sign-in:** `GET public` (a published page) and `POST forget-visitor`. Every other route does.
- **`oauth/*` and `v1/*`** are for other tools and follow their own rules: see "Other tools" at the end.

Routes at a glance:

| About | GET | POST |
| --- | --- | --- |
| Profile | `me`, `export` | `me`, `account-remove` |
| Goals | `goals` | `goal`, `goal-step`, `goal-remove` |
| Upskill | `upskill`, `upskill-ideas` | `upskill`, `upskill-remove` |
| What the log says of each skill, strengths | `skill-evidence`, `strengths` | `skill-ignore`, `strength`, `strength-remove` |
| Pay, the next package, offers, points for the talk | `pay`, `pay-points` | `pay`, `pay-remove`, `pay-next`, `pay-offer` |
| Entries | `entries` | `entry`, `entry-remove`, `gifs` |
| Work | `companies`, `projects`, `project`, `skills` | `company`, `company-icon`, `company-remove`, `project`, `project-remove`, `skill`, `skill-remove` |
| The plan of a project, ideas for one | `tasks`, `project-ideas` | `task`, `task-remove`, `project-idea-hide`, `project-idea-start` |
| Jobs | `jobs`, `job` | `job`, `job-remove`, `link` |
| Resume | `resume` | `resume`, `resume-apply` |
| Bringing in a resume | `imports` | `import-read`, `import-save`, `import-undo` |
| Resume documents | `resumes`, `resume-doc` | `resume-doc`, `resume-doc-remove` |
| Files | `files`, `file` | `file-start`, `file-done`, `file-remove` |
| Search | | `search`, `reindex`, `ask` |
| Chats with the log | `chats`, `chat` | `chat-ask`, `chat-rename`, `chat-remove`, `chats-remove` |
| Documents | `docs` | `doc`, `doc-remove`, `folder`, `folder-remove` |
| Website | `site`, `site-handle`, `site-stats`, `public` (no sign-in) | `site`, `site-publish`, `site-question-remove` |
| Talks from the website | `talks`, `talk` | `talk-reply`, `talk-state`, `talk-read`, `talk-remove`; no sign-in: `public-ask`, `public-write`, `public-talk`, `public-say`, `public-quiet`, `public-seen` |
| Followed companies | `watches`, `jobs-fit` | `watch`, `watch-remove`, `watch-check`, `watch-refresh` |
| Job lists | | `jobs-find` |
| Roadmap | `plan` | `plan-step` |
| Interview | `prepare` | `prepare-note`, `prepare-questions` |
| Notifications | `notifications` | `notifications-read` |
| Support | `support` | `support`, `support-read` |
| Steps of a visit | | `signal`, `forget-visitor` (no sign-in) |
| Other tools | `connections` | `consent-look`, `consent-answer`, `connection-remove`, `key`, `key-remove`, `dev-app`, `dev-app-secret`, `dev-app-remove` |

## Plans
`GET billing` → `{ ok, plan: "free" | "plus" | "pro", next, by: "" | "owner" | "dodo", state, period, periodEnd, until, renews, canManage, limitsOn, creditsOpen, limits: [{ id, what, bytes, used, max, free, plus, pro }] }`.
`state`: `none`, `given`, `active`, `cancelling`, `cancelled`, `late`, `paused`, `expired`, `failed`, `refunded`, `disputed`, `ended`. Never an id.
The numbers are in `src/plan-limits.mjs`, the check in `src/plan-gate.mjs`, the row in `services/DATA.md` section 6. They count only when the
function's setting `PLAN_LIMITS` is `on`; until then the fixed limits below hold alone. `test/cost.test.mjs` fails when a plan could cost more than a quarter of its price.

When adding one more would pass the plan's limit: 422 with `code: "plan"`, `limit` (`resumes`, `imports`, `fileBytes`, `dreamRoles`,
`alerts`, `pagesRead`, `siteQuestions`, `claudeCalls`, `chatMessages`), `plan`, `max` and `more` (what the larger plans have), beside the line to show. Only adding is refused: what is there can always be read,
changed, exported and removed, and the work log has no limit from a plan. Chats with the log, and practice interviews, are the exception: see `POST chat-ask` and "Practice interviews". `account-remove` answers 422 with `code: "subscription"` while a
subscription would go on charging. Buying and managing are the billing function's: `/api/billing/shop`, `checkout`, `check`, `change`, `stay`, `portal` (`services/billing/src/handler.mjs`).

## Limits (all in `src/limits.mjs`)

| What | Limit | Answer when reached |
| --- | --- | --- |
| New entries a day | 100 | 422 |
| GIF searches a day | 20 | 429 |
| Pages fetched by link a day | 20 | 429 |
| Searches of the log a day | 200 | 429 |
| Chats kept / questions in one / days an unused one is kept, while plans do not count | 50 / 100 / 180 | the oldest chat goes / 422 / it deletes itself |
| A question in a chat / a chat's name | 500 / 80 characters | 422 |
| Help with writing a day: all jobs / heavy ones | 60 / 10 | 429 |
| Credits a month, on Free / Plus / Pro, also while plans do not count | 20 / 330 / 800 | 422, `code: "plan"` |
| Embeddings a day (entries saved, edits, searches, reindex) | 300 | never an error: the entry is saved and filled in later, search falls back to words |
| Companies / projects / skills / saved jobs | 50 / 200 / 200 / 100 | 422 `"You can keep up to 50 here. Remove one first."` |
| Folders / documents / watches | 50 / 500 / 20 | 422, the same line |
| Careers page checks a day | 10 | 429 |
| Job alerts kept / looked at again a day, in all | 20 (fewer by plan: 1, 3, 6) / 20 | 422 / they wait for the next day |
| Openings kept on one watch | 60 | only those that fit, best first |
| Entries chosen for the website | 30 | 422 |
| Reads of public pages a minute, by one warm function | 120 | 429 |
| Notifications kept | newest 100, each for 90 days | older ones go by themselves |
| Support messages a day | 20, each up to 4000 characters | 429 / 422 |
| Notes for one job's interview | 60, each up to 2000 characters | 422 |
| Entry text | 2000 characters | 422 |
| Resume text | 60 000 characters | 422 |
| One confirmed import | 400 entries, 40 jobs, 60 projects, 150 skills; not counted in the 100 entries a day | 422 |
| Imports / resumes read for one, a day | 10 / 40 | 429 |
| Resume documents | 20, each up to 200 KB as JSON, 12 levels deep | 422 |
| Saves of resume documents a day | 1,000 | 429 |
| Files | 300 and 200 MB in all; a project picture or a page's top picture 5 MB, an avatar 2 MB, a document 10 MB | 422 |
| Uploads started a day | 100 | 429 |
| A signed address for a file | works for 5 minutes | ask for a new one |
| Goals | 30, each with up to 20 steps | 422 |
| Pictures on one project | 12 | 422 |
| Results in figures on one project | 6 | 422 |
| Cards in one project's plan / in all | 100 / 1000, each with up to 4 pictures and 10 entries | 422 |
| Industries a person is interested in | 5 | 422 |
| Company icons read from their sites, a day | 40, each up to 24 KB, about 6 seconds in all | 429 when asked for; past it a save goes through without an icon |
| Upskill items | 60, each with up to 40 steps, 80 topics, 200 lines of practice and 20 reasons | 422 |
| Strengths and things to work on | 40 | 422 |
| Pay, and figures the person found | 40, 10 | 422 |

Days are UTC. Counters are rows in the person's own space that delete themselves. A call that is refused is
not counted, except a GIF search that GIPHY itself failed.

---

## Profile

### `GET me`
```json
{ "ok": true, "name": "", "headline": "", "place": "", "about": "", "targetRole": "", "links": [],
  "education": [{ "school": "", "degree": "", "start": "2014", "end": "2018" }], "languages": [], "certificates": [],
  "avatar": "<file id or \"\">", "avatarUrl": "<five-minute address or \"\">",
  "counts": { "entries": 12, "today": 2, "perDay": 100 } }
```

Opening the app also brings the person's row in the master table up to date (`services/DATA.md`, section 1), at
most once an hour, when the token's email is verified. A failure there never changes this answer.

### `POST me`
Body: any of `name` (80), `headline` (160), `place` (80), `about` (1000, new lines kept), `targetRole` (120), `industries` (up to 5 names, private to the person),
`links` (up to 8, each up to 300), `languages` (up to 20, each up to 60), `certificates` (up to 40, each up to 200), `education` (up to 10 of `{ school (120), degree (160), start, end }`; `start`
and `end` are `yyyy-mm`, `yyyy` or `""`; each needs a school or a degree; the list sent replaces the whole list).
A field not sent is left alone; `""` or `[]` empties it.
`avatar`: a ready file of kind `avatar` (see Files), or `""` to take it off; setting a new one removes the old file.
Answer: `{ ok, name, headline, place, about, targetRole, links, education, avatar, avatarUrl }`. Nothing to save: 400.

### `GET export`
Everything the person has, as one object. No vectors, no keys.
```json
{ "ok": true, "exportedAt": "2026-12-25T10:00:00.000Z",
  "profile": { "name": "", "headline": "", "place": "", "about": "", "targetRole": "", "industries": [], "links": [], "education": [], "avatar": "" },
  "entries": [Entry], "companies": [Company], "projects": [Project], "skills": [Skill],
  "jobs": [Job with text], "resume": { "name": "", "text": "", "savedAt": "" } | null,
  "folders": [Folder], "docs": [Doc], "site": Site, "watches": [Watch],
  "planDone": { "<step id>": "<time>" }, "prepare": [{ "jobId": "", "notes": {}, "checks": {} }],
  "support": [SupportMessage],
  "projectPlans": [Task], "projectIdeas": { "hidden": [], "started": [] },
  "files": [File], "goals": [Goal], "claude": ClaudeSettings | null, "resumes": [Resume],
  "chats": [Chat with messages],
  "access": { "connections": [Connection], "keys": [Key], "apps": [App] },
  "next": null }
```
If the log is very large the answer stops near 4 MB of entries and `next` is an entry id: call
`GET export?before=<next>` for the rest. Those later answers hold `entries` and `next` only.
The export is the person's own copy, so confidential company names are in it as they typed them.
`files` says what each file is, never its bytes or an address: read one with `GET file`. `resumes` hold their
documents while they fit in about 2 MB of the answer; one that does not fit has `doc: null` and is read with
`GET resume-doc`. `access` says which tools, API keys and apps there are, never a secret or its hash.

### `POST account-remove`
Body: `{ "confirm": "delete my account" }` exactly; anything else is 422.
First every connection, API key and app of theirs, so no tool can call any more. Then every row of this person: profile, entries, companies, projects, skills, jobs, resume, counters,
documents, watches, notifications, notes, goals, resume documents, the site (the public page comes down and the
handle is free again), their support chat in the support table, and before the other rows every file's bytes in the
files bucket (a file's row goes only after its bytes; when storage cannot be reached the answer is
`done: false, next: "again"` and nothing else but the connections has been removed yet).
Before that it takes the app's fields off the person's row in the master table and deletes the steps of the
browsers tied to it. The row itself stays (they may be on the list, or have written to us).
Answer: `{ ok: true, done: true, next: "sign-out" }`. With a very large log one call may run out of time and
answer `{ ok: true, done: false, next: "again" }`: call it again until `done` is true, then sign out and
clear what the app keeps on the device.
It does **not** remove the sign-in itself (the function has no right to). For now the owner removes the
sign-in from the admin console; until then the person could sign in again to an empty space.

---

## Steps of a visit (only after Allow)
`services/DATA.md`, section 2. The checks and the list of names are in `services/api/src/signals.mjs`.

### `POST signal`
Body: `{ consent: true, vid, visit?, first?, events }`. `vid` is the browser's own random id, 22 characters of
`[A-Za-z0-9_-]`; up to 20 events, each `{ type: "view", page, secs?, ago? }` or `{ type: "action", name, page?, ago? }`.
A name that is not on the list is dropped. Without `consent: true` or a good `vid`: 400.
Answer: `{ ok: true, keys }`. The first call ties the browser to the person's email address.

### `POST forget-visitor`
Body: `{ vid }`. Deletes everything kept under that id. Works signed out: the id is known only to its browser.
Answer: `{ ok: true, done }`; with `done: false`, call it again.

---

## Entries

```ts
type Entry = {
  id: string; date: string /* yyyy-mm-dd */; text: string; kind: "worked" | "learned" | "challenge";   // "shipped" and "helped" are still taken and kept as "worked"
  tags: string[]; links: string[]; project?: string /* free text */; projectId?: string; skills: string[];
  gif?: string; private: boolean; source: "app" | "claude" | "api" | "resume"; createdAt: string; updatedAt: string;
  companyId?: string;                      // the company, for work under no project (a project says its own company)
  dateFrom?: string; dateTo?: string;      // months ("2019-08" or "2019") an entry read from a resume lies between; dateTo "" is now. When dateFrom is there,
                                           // `date` is only a place to sort by: never show it as a day or count it as one
};
```

### `GET entries?before=<id>`
Newest first, 50 at a time. `{ ok, entries: Entry[], next: "<id>" | null }`; pass `next` as `before`.

### `POST entry`
No `id`: a new entry. With `id`: change only the fields sent.

| Field | Rule |
| --- | --- |
| `text` | needed for a new entry; up to 2000 characters |
| `kind` | `worked` (default), `learned`, `challenge`. `shipped` and `helped`, from before January 2027, become `worked` |
| `tags` | up to 10; letters, numbers, `_` and `-`; lower-cased; a leading `#` is dropped |
| `links` or `link` | up to 5, each up to 300 |
| `project` | free text, up to 80; `""` takes it off |
| `projectId` | the id of one of the person's projects; `""` takes it off. An id that is not theirs: 422 `"That project is no longer here."` |
| `companyId` | the id of one of the person's companies, for work under no project; `""` takes it off. A `projectId` set in the same call or later clears it: the project says which company it is |
| `skills` | names, up to 10, each up to 40. **Tied to the skills list:** a name that is already one of the person's skills (whatever the capitals) is saved as the list has it; a name that is not is added to the list (until it holds 200; past that the name stays on the entry only) |
| `gif` | one GIF: a GIPHY or Tenor file address, or a GIPHY page link (as `gifs` below returns). Anything else: 422. `""` takes it off |
| `date` | `yyyy-mm-dd`, from 1950 to tomorrow; default today (UTC) |
| `private` | shown to people as **Personal**. `true` keeps it out of search by meaning, the connector, resumes and the public page |

Answer: `{ ok, entry: Entry }`. An `id` that is not there: 400 `"That entry is no longer here."`.
Saving never waits on, or fails because of, the embedding (see Search).

### `POST entry-remove`
`{ id }` → `{ ok: true }`. Removing twice is fine.

### `POST gifs`
`{ q }` (1 to 50 characters) → `{ ok, gifs: [{ gif, small, title }] }`. `gif` is what to send as an entry's `gif`;
`small` is for the picker. 20 searches a person a day, then 429
`"That is 20 GIF searches today, which is the limit: our GIPHY key is a small free one. Search again tomorrow."`.
A GIF already picked can still be saved on an entry after that: only searching is counted.
When no key is set on the server: 422 `"GIF search is not switched on yet."`. When GIPHY is busy or down:
422 `"GIF search is resting. Try again in a while."`. Search as the person types, but wait about half a second
after the last key: each call counts.

---

## Companies, projects and skills

```ts
type Company = { id: string; name: string; industry: string; role: string;
  start: string /* yyyy-mm or yyyy, or "" */; end: string /* same; "" means still there */;
  place: string; confidential: boolean; alias: string;
  website: string /* or "" */; icon: string /* a small picture as a data: address, or "" */; createdAt: string; updatedAt: string };
type Skill = { id: string; name: string; level?: "beginner" | "intermediate" | "advanced" | "expert";
  wantToLearn: boolean; handsOn: boolean; lastUsed: string /* yyyy-mm or yyyy, or "" */; icon?: string;
  group: "" | "technical" | "code" | "tool" | "managerial" | "interpersonal" | "domain" | "spoken";
  note: string /* where and how they used it, up to 600 */;
  createdAt: string; updatedAt: string };
```

### `GET companies` → `{ ok, companies: Company[] }` (latest start first)
### `POST company`
No `id`: new (`name` needed). With `id`: change what was sent. `name` (100), `industry` (80), `role` (100),
`start`, `end` (`yyyy-mm` or `yyyy`, since a resume often gives only the year; end not before start when both are sent), `place` (80), `confidential` (yes or no),
`alias` (120): the words used in place of the name when the company is confidential, for example
"a global IT services firm". A confidential company with no alias is shown as "a confidential company".
`website` (300; `https://` is added when left out). When it is new or changed, we read that site's own small icon
(`src/favicon.mjs`) and keep it in `icon`. The company is saved first: a site with no icon, or one that does not
answer, never stops the save. No other service is asked. **`icon` is never taken from a caller**; one that is sent is
ignored. It is a PNG, ICO, WebP, JPEG or GIF of up to 24 KB, known by its first bytes and never SVG, and it is
checked again each time it is read. It is left out of the export.
Answer `{ ok, company }`. Unknown `id`: 400 `"That company is no longer here."`.

### `POST company-icon`
`{ id }` reads the icon again; `{ id, remove: true }` takes it off. Answer `{ ok, company }`. 422 `"Add the company's
website first."` or `"We could not read an icon from that site."` (the old icon then stays).

### `POST company-remove`
`{ id }` → `{ ok: true, projects: <how many projects were kept> }`. **No entry is deleted.** The company's
projects are kept and become side projects (their `companyId` is taken off), so entries keep pointing at them.

### Projects

```ts
Project {
  id, name, about, createdAt, updatedAt,
  companyId?,                 // none: a side project
  side,                       // true when there is no company. Read only as a fact; see below for writing it
  role,                       // what the person was on it, one line (100)
  status,                     // "" | "idea" | "building" | "shipped" | "paused"
  start, end,                 // "2026-03", "2026" or ""
  summary,                    // one line (300)
  kind,                       // "" | "work" | "side" | "open-source" | "study" | "freelance"
  problem,                    // what was wrong before, several lines (1000)
  features: string[],         // what it has, up to 12, each one line (200)
  featureList: { text, fileId, taskId }[],   // the same lines, each with one of `images` and the card of the plan it came from, or ""
  results: { label, value, before, after, how, entryId }[],   // up to 6 figures the person wrote; `entryId`: their entry that shows it, or ""
  industry,                   // its own, or "": then its company's counts
  learned,                    // what the person learned, several lines (1000)
  icon,                       // the name of one of the app's drawings (a slug), or ""
  iconImage,                  // a fileId from `images` used as its icon, or ""
  iconUrl?,                   // a five-minute address for that picture (in `GET projects` and `GET project`)
  highlights: string[],       // what the person did, up to 12, each one line (300)
  outcome,                    // what came of it, several lines (1000)
  teamSize,                   // a whole number 1 to 10000, or null
  links: string[],            // the addresses, as before
  linkList: { label, url }[], // the same links with their labels (label may be "")
  tech: string[],             // as before; each name is now also added to the skills list
  skills: { id, name, icon? }[],   // `tech` again, with the id each has in `GET skills`
  images: { fileId, caption }[],   // up to 12, in the order given
  cover,                      // a fileId from `images`, or ""
  coverUrl?                   // a five-minute address for the cover (in `GET projects` and `GET project`)
}
```

A project saved before these fields existed reads the same, with the new ones empty.

### `POST project` (make: no `id`; change: `id` and the fields to change)
`name` (100, needed when new), `companyId` (one of the person's companies; `""` makes it a side project; an id
that is not theirs: 422 `"That company is no longer here."`), `about` (500), `role`, `status`, `start`, `end`,
`summary`, `highlights`, `outcome`, `teamSize` (`null` or `""` takes it off), `links`, `tech`, `images`, `cover`, `side`, `kind`, `problem`, `features`,
`learned`, `icon`, `iconImage`, `industry`, `results`.
Answer `{ ok, project }`. Unknown `id`: 400 `"That project is no longer here."`.
- `links` takes a list where each one is an address (as before) or `{ label, url }` (label up to 40). Up to 8.
- `tech`: up to 20 names. A name already in the skills list is written as the list has it; a new one is added
  to the list (while there is room).
- `images`: `[{ fileId, caption? }]` (caption up to 200). Every `fileId` must be a ready file of kind
  `project-image`. Sending the list replaces it: send it in the order to show. When `cover` is not in the new
  list it is cleared.
- `features`: each a line of text (one that was there keeps its picture) or `{ text, fileId?, taskId? }`. `fileId` must be one of the project's `images`.
- `results`: each needs a `label` (80) and a `value`, or an `after` with or without a `before` (40 each); `how` (200) says how it was measured.
  An `entryId` that is not theirs is refused. The server never writes a result by itself.
- `cover`: one of the project's `images`, or `""`. The same goes for `iconImage`, which is cleared when its picture goes.
- `side: true` takes the project out of its company (the same as `companyId: ""`). `side: false` changes nothing.
- 422 when the end is before the start.

### `GET projects` → `{ ok, projects: Project[] }` (by name), each with `coverUrl` when it has a cover
### `GET project?id=<id>`
```
{ ok,
  project: Project & { images: { fileId, caption, url, name, type, size }[], coverUrl },
  company: Company | null,
  entries: { count, firstDate, lastDate, latest: Entry[] (the newest 5), figures: Entry[] (up to 5 that hold a figure) },
  expiresIn: 300 }
```
`entries` are those filed under the project: `projectId` is this one, or (for older entries) no `projectId`
and a `project` name equal to this one's. A picture whose file is gone is left out. 400 when it is not there.

### `POST project-remove`
`{ id }` → `{ ok: true }`. **No entry is deleted.** Entries that pointed at it keep their `projectId`, which now
names nothing: show such an entry as having no project (look the id up in `projects`; not found means none).
The free-text `project` on an entry is never touched. Its plan goes with it.

### The plan: `GET tasks?projectId=<id>` → `{ ok, tasks: Task[], max }`
```ts
Task { id, projectId, title /* 200 */, problem /* 300 */, note /* 1000 */, column: "idea" | "planned" | "building" | "done",
  order /* a number, smallest first */, size: "" | "small" | "medium" | "large", due /* a day or "" */,
  pictures: { fileId, caption, url }[], entryIds: string[], doneAt, createdAt, updatedAt }
```
`POST task` `{ projectId, id?, ...what changes }` → `{ ok, task }`. `POST task-remove` `{ projectId, id }`. Private: a card is never on a public
page, a resume or the connector. The app puts a finished one on the case study with `POST project` and `features`, when the person says so.

### Ideas: `GET project-ideas?watch=<id>|role=<text>` → `{ ok, ideas, basis: { entries, skills, jobs }, hidden }`
With `watch` (a company they want to work at) or `role` (another role than their own) only ideas with a reason from there; with neither, from
everything. `project-idea-start` takes the same two.
Picked from a fixed list by rules (`src/project-ideas.mjs`): skills the log shows, skills saved jobs ask for, what is on Upskill, industries and the role
wanted. Each idea has its reasons in `why`. **No model is asked.** `choose` in `src/ideas.mjs` is the one place to add one.
`POST project-idea-hide` `{ id }` or `{ all: true }` (brings all back). `POST project-idea-start` `{ id }` → `{ ok, project, tasks }`.

### `GET skills` → `{ ok, skills: Skill[] }` (by name)
### `POST skill`
`{ name (40), level?, wantToLearn?, handsOn?, lastUsed?, icon?, group?, note? }`. A skill is known by its name, whatever the capitals: sending a name that
exists changes that skill. `level: ""` takes the level off. Answer `{ ok, skill }`.
`wantToLearn` means they are learning it, and such a skill has no level: switching it on takes the level off, and a level sent for one is
422 `"A skill you are learning has no level yet. Take it off learning first."`. `handsOn`: used in real work.

The app asks one thing, how well, and writes it with the fields above, so older rows read the same: Learning is `wantToLearn`, "Know the
basics" is `beginner`, "Use it on my own" is `intermediate` (`advanced` reads as this too, and is kept), "Others ask me" is `expert`. It no
longer asks for `handsOn` or `lastUsed`: what the log shows is in `GET skill-evidence`. `group: ""` means none was chosen, and the app shows
its own guess from the name. `note` is for the person only: it is not on a published page and no tool of the connector answers with it.

`icon` is a slug (`^[a-z0-9-]{1,32}$`) the app maps to a picture; `icon: ""` takes the person's choice off. When
the person chose none, the answer carries the slug from the built-in map when the skill's name is in it
(`Postgres` → `postgres`), else no `icon` at all: show a letter or a dot. The map is `SKILL_ICONS` and
`iconFor(name)` in `packages/shared/src/model.ts` (the same data as `src/icons.mjs`; a test keeps them equal).
### `POST skill-remove`
`{ id }` → `{ ok: true }`.
### `GET skill-evidence`
What the person's own rows say about each skill. Counted by name (the rules of `GET plan`), private entries too: it is their own view.
```ts
type Line = { from: "entry" | "project"; id: string; date: string; text: string /* their words, one sentence, up to 300 */; project: string };
type Seen = { count: number; first: string; last: string; projects: { id: string; name: string }[]; lines: Line[] /* up to 5 */ };
{ ok, skills: (Seen & { id: string })[],               // every skill in the list, count 0 when nothing shows it
  found: (Seen & { name: string; icon?: string })[],   // named in the log, not in the list: a suggestion, never added
  ignored: string[], helped: { count: number; lines: Line[] } }
```
### `POST skill-ignore` `{ name, ignore: boolean }` → `{ ok, ignored: string[] }`
Sets a suggestion aside so it is not made again, or takes it back.

### Pay
Rows `PAY#<id>`, `PAYNEXT` and `PAYJOB#<jobId>`. **Private always**, more than anything else: read only by these routes and by `GET export`. No public page,
resume, chat, search, tool, model, log or analytics gets any of it (`test/pay.test.mjs`). An offer is a row of its own because tools can read jobs.
- `GET pay` → `{ ok, pays, next, jobs, jobsRead }`. `jobs` are the saved jobs that state pay in their text (`stated: { currency, per, low, high, quote }`, read by the fixed
  rules of `src/pay-text.mjs`; `currency` is `"$"` when the posting does not say whose dollar), hold an `offer`, or are at the stage `offer`.
- `POST pay` makes `{ since, currency, per: "year" | "month", fixed, bonus?, stock?, other?, role?, company?, country?, region?, city?, family?, years?, note? }` or changes
  `{ id, ...fields }`. `per` goes for `fixed` only; the rest is by the year. Amounts are numbers, `null` for none. `POST pay-remove` `{ id }`.
- `POST pay-next` `{ role?, country?, region?, family?, years?, currency?, walk?, low?, aim?, found? }`: `walk <= low <= aim`. `found` is up to ten figures `{ label, url, currency, per, low, high }`.
- `POST pay-offer` `{ jobId, currency, per, fixed, bonus?, stock?, other?, joining?, answerBy?, note? }`, or `{ jobId, remove: true }`. It goes with the job.
- `GET pay-points` → `{ ok, since, entries, points: { kind, id, date, text, why }[] }`: the person's own words since the last change of pay, private entries left out.

What a role is paid elsewhere is not asked here: the app carries `packages/shared/pay-data.json`, made by `scripts/pay-data.mjs`, and compares on the device.

### Strengths
```
Strength { id, kind: "strength" | "work", title, text, doing, skills: string[], proof: { entryId, date, text }[], createdAt, updatedAt }
```
`GET strengths` → `{ ok, strengths }` (newest first). `POST strength` makes `{ kind, title (120), text?, doing?, skills?, proof? }` or changes
`{ id, ...fields }`. `POST strength-remove` `{ id }`. `work` is something they work on, and `doing` is what they do about it. A line of
proof keeps the words of the entry. **Private always:** never on the published page, in a resume or in `GET plan`, and no tool of the
connector can read the rows (`STRENGTH#` is not one of the parts in `mcp/gate.mjs`). They are in the export.

**Confidential companies and private entries**, as `docs/architecture.md` says: an entry that is private, or
whose project belongs to a confidential company, is never sent to the embedding model. The name of a
confidential company, and the names of its projects, are replaced (by the alias, and by "a project at
<alias>") in any text sent to the embedding model and in everything the Claude connector returns.

---

## Jobs

```ts
type Job = { id: string; title: string; company: string; place: string; url: string; requirements: string[];
  status: "saved" | "applied" | "interview" | "offer" | "closed"; notes: string;
  resumeId: string /* one of their resumes, "" for none */; appliedAt: string /* noted here when it moves to applied; back to saved takes it off. Never taken from a caller */;
  text?: string /* only from GET job and POST job */; hasText: boolean; createdAt: string; updatedAt: string };
```

### `POST link`
`{ url }` → reads one public web page and gives back the parts that matter. Nothing is saved.
```json
{ "ok": true, "page": {
  "url": "https://example.com/jobs/42", "title": "Senior Engineer", "site": "Example",
  "text": "# Senior Engineer\n\nWe are hiring...\n\n- Five years of...", "truncated": false,
  "job": { "title": "Senior Engineer", "company": "Example", "place": "Pune, India", "type": "Full-time",
           "description": "...", "requirements": ["Five years of ..."] } } }
```
A link to one job on Greenhouse, Lever or Ashby is read from that system's open data (`jobAt` in `src/boards.mjs`), and from the page when that fails.
`text` is plain text with Markdown-like marks: `# ` to `###### ` headings, blank lines between paragraphs,
`- ` and `1. ` list items (nested ones indented by two spaces), ` | ` between the cells of a table row. Up to 12 000 characters (`truncated` says if it was cut). `job` is `null` when the
page does not look like a job posting; any of its fields may be `""`.

Refusals (422 unless said): the address is not `https://` or names a port, a sign-in or a private place
(`"We can only read public https pages."`); the page did not answer in time or could not be reached
(`"That page did not answer. Paste the job text instead."`); it answered with an error such as "not found"
(`"That page answered with an error. Paste the job text instead."`); it is not a web page
(`"That link is not a web page we can read."`); it is larger than 1.5 MB (`"That page is too large to read."`);
it redirects more than 3 times; 20 links a person a day, then 429. An address we refuse is not counted.
The whole read takes at most 8 seconds: show a spinner. Pages that need a sign-in or draw
themselves with scripts (some job boards) come back nearly empty: let the person paste the text.

### `GET jobs` → `{ ok, jobs: Job[] }` newest first, without `text`
### `GET job?id=<id>` → `{ ok, job }` with `text`
### `POST job`
No `id`: new (`title` needed). `title` (160), `company` (120), `place` (120), `url` (300, `https://` or
`http://`), `text` (up to 12 000, the same as `link` gives), `requirements` (up to 40 lines, each up to 300), `status` (default
`saved`), `notes` (2000), `resumeId` (one of their resumes; `""` takes it off; one that is not there: 422). Answer `{ ok, job }`. Unknown `id`: 400 `"That job is no longer here."`.
### `POST job-remove`
`{ id }` → `{ ok: true }`. The notes made to prepare for it (`prepare-note`) go with it.

---

### Application details
What a person types again on every application form: one row, `APPLY`. **Private always**, like strengths: no public page, resume or tool of the
connector reads it. It is in the export and goes with the account. Nothing here sends an application (`docs/applying.md`).

- `GET apply` → `{ ok, apply: Apply | null }`; null until something was saved.
- `POST apply` any of `firstName`, `lastName`, `email`, `phone`, `city`, `country`, `linkedin`, `github`, `website`, `notice`, `payNow`, `payWanted`,
  `permission` (to work), `relocate`, and `answers: { q (300), a (2000) }[]` (30, replaces the list). `""` takes a field off. → `{ ok, apply }`.
  A question about gender, race, health, a criminal record, age, or an id or bank number is 422 and never kept.

## Resume

The app reads the PDF or DOCX in the browser and sends **text only**.

### `POST resume`
`{ name, text }`: `name` is the file's name (120), `text` up to 60 000 characters. Saves it (one per person; a
new one replaces the old) and answers `{ ok, resume: { name, savedAt, chars }, parsed }`. It also writes one
notification (`resume`).

```ts
type Parsed = {
  name: string; headline: string; place: string; links: string[]; summary: string;
  experience: { title: string; company: string; place: string; start: string; end: string; current: boolean; bullets: string[] }[];
  education: { school: string; degree: string; start: string; end: string; lines: string[] }[];
  skills: string[];
  projects: { name: string; about: string; tech: string[]; links: string[] }[];
  other: { heading: string; lines: string[] }[];   // what is left: certifications, languages...
};
```
`start` and `end` are `yyyy-mm`, `yyyy` or `""` (read from "March 2021", "Mar '21", "03/2021", "03-2021",
"2021-03", "2021"). `headline`, `place` and `links` are read from the lines above the first heading (web links
only; an email address or a phone number is never taken). `tech` is filled only when a line says so
("Tech: Go, Postgres"). Parsing uses headings and date patterns, no AI: it is a best effort for the person to
correct, and any part may be empty.

### `GET resume` → `{ ok, resume: { name, text, savedAt } | null, parsed: Parsed | null }`
### `POST resume-apply`
Resume to profile. The person ticks what to take; the app sends only that. Everything is optional.
```json
{ "profile": { "name": "", "headline": "", "place": "", "about": "", "targetRole": "", "links": [],
               "education": [{ "school": "", "degree": "", "start": "2014", "end": "2018" }] },
  "companies": [{ "name": "", "role": "", "start": "2022-01", "end": "", "place": "", "industry": "" }],
  "projects": [{ "name": "", "about": "", "tech": [], "links": [], "company": "Northwind Labs" }],
  "skills": ["Python"] }
```
- `profile`: the same fields and rules as `POST me`. Each field sent replaces what the profile holds; a field
  not sent is left alone. (`about` is where the resume's summary goes.)
- `companies`: up to 20. One is made unless a company with the same name, role and start is there.
- `projects`: up to 20. `company` is a company's **name**: the project is tied to the person's company of that
  name (one made in this call counts; the one that started last when there are several), or becomes a side
  project when none matches or it is left out. One is made unless a project of the same name is there.
- `skills`: up to 100 names. One is made unless it is there.

Answer: `{ ok, profile: Profile | null, companies: Company[], projects: Project[], skills: Skill[], skipped: <n> }`:
what was made (`profile` as it now is, or `null` when none was sent), and how many were already there.
Nothing sent at all: 400. Over a cap (50 companies, 200 projects, 200 skills): 422, and none of that call is made.

---

## Bringing in a resume

The review on the import page. Nothing is saved until the person confirms, and an import can be taken back
whole. The reading is done by our own rules (`resume.mjs`, `propose.mjs`); no model is asked.

### `POST import-read`
Body `{ name, text }`, checked as for `POST resume`. Answers `{ ok, importId, name, proposal }` and saves nothing.
`proposal` (the type `Proposal` in `apps/app/src/data/import-api.ts`) has the text's lines, and for each part
its value, how sure we are (`sure`, `check`, `none`) and the line it was read from: the profile's fields, links,
jobs with their points, projects, skills, education, certificates and languages. Each point has a guessed kind,
tags, skills and project. What is already saved is marked (`savedId`, `twin`, `have`) and has `on: false`.

### `POST import-save`
Only what is sent is made, in one call:

```ts
{ importId, name?,
  profile?: { ...fields of POST me },
  jobs?: { key: "j0", savedId?: string /* add to this saved company; nothing on it changes */, name, role?, place?, start?, end? }[],
  projects?: { key: "r0", savedId?, name, job?: "j0", about?, highlights?, tech?, links?, start?, end? }[],
  skills?: { name }[],
  entries?: { text, kind, tags?, skills?, links?, job?: "j0", project?: "r0", from: "2019-08", to: "" }[] }
```

Answers `{ ok, import: { id, name, createdAt, status, counts, undoneAt }, profile }`. `from` or `to` is needed on every
entry (a year is enough); no day is made up from it. **Safe to repeat:** the ids come from `importId` and the
place in the list, so the same call again makes nothing twice (`again: true`), and one that broke off is finished.
All of it is checked before anything is written. Every row made carries `importId` and `source: "resume"`.

### `POST import-undo`
Body `{ importId }`. Removes exactly the rows that import made, also those changed since, and gives the profile's
fields back what they held where they still hold what the import wrote. Answers `{ ok, import, removed, profile }`.
Twice is fine. An undone import is not made again by a late repeat: read the resume again.

### `GET imports` -> `{ ok, imports }` the last 20, newest first

## Search: the log as memory

### `POST search`
`{ q, kind?, tag?, projectId?, from?, to?, limit? }`. `q` up to 200 characters; `from` and `to` are
`yyyy-mm-dd`; `limit` 1 to 50, default 10. With an empty `q` it is a filter: the newest matching entries.
```json
{ "ok": true, "mode": "meaning", "results": [{ "entry": Entry, "score": 0.83 }] }
```
`mode` is `"meaning"` when the question was compared with the entries' embeddings (blended with a word
score), and `"words"` when it was words only: Bedrock is off or failed, the person's daily embeddings ran out,
or `q` is empty. Private entries, and entries whose company is confidential, have no embedding and are found by
words only. A vector is never in any answer.
It looks through the newest 3000 entries. 60 searches a person a day, then 429.

### `POST reindex`
`{}` → `{ ok, filled, cleared, left }`. Fills up to 25 entries (or as many as fit in 8 seconds) that have no embedding yet (saved while Bedrock
was off or failing), and takes the embedding off entries that should not have one (made private, or their
company made confidential, since). `left` is how many still wait: call again while it is above 0 and `filled`
is above 0. `filled: 0` with `left` above 0 means embeddings are not working now; stop and try another day.

## Documents

Folders and documents are rows: names, notes and links. A document may hold one file of the person's own
(`fileId`, see Files), or `link` may point at wherever they keep it.

```ts
type Folder = { id: string; name: string; parentId?: string; createdAt: string; updatedAt: string };
type Doc = { id: string; name: string; folderId?: string;
  kind: "offer" | "payslip" | "certificate" | "letter" | "review" | "id" | "resume" | "contract" | "other";
  note: string; link: string; tags: string[]; companyId?: string; fileId?: string; date: string /* yyyy-mm-dd or "" */;
  expires: string /* the day it runs out, yyyy-mm-dd or "" */; createdAt: string; updatedAt: string };
```

### `GET docs` → `{ ok, folders: Folder[] (by name), docs: Doc[] (newest first) }`
### `POST folder`
No `id`: new (`name` needed, 80). With `id`: change what was sent. `parentId`: one of the person's folders, or
`""` for the top. Folders go five levels deep (`LIMITS.folderDepth`), counting everything inside the one that is
moved: 422 `"Folders can go 5 levels deep, not more."`. Never inside itself or a folder under it: 422 `"A folder cannot go
inside itself."`. Answer `{ ok, folder }`. Unknown `id`: 400 `"That folder is no longer here."`; a
`parentId` that is not theirs: 422 with the same line.
### `POST folder-remove`
`{ id }` → `{ ok: true, docs: <n>, folders: <n> }`. **No document is deleted**: the documents and the folders right
inside it move up to where the folder was (its parent, or the top).
### `POST doc`
No `id`: new (`name` needed, 120). `folderId` (`""` takes it out of the folder), `kind` (default `other`),
`note` (1000, new lines kept), `link` (300, `https://` or `http://`), `tags` (as on an entry, up to 10),
`companyId` (one of the person's companies; `""` takes it off), `date` (`yyyy-mm-dd`, `""` takes it off),
`expires` (the day it runs out, `yyyy-mm-dd`, may be past or years ahead; `""` takes it off),
`fileId` (a ready file of kind `document`; `""` takes it off; not theirs or not ready: 422 `"That file is no longer here."`).
Answer `{ ok, doc }`. Unknown `id`: 400 `"That document is no longer here."`. A `folderId` or `companyId`
that is not theirs: 422 `"That folder is no longer here."` / `"That company is no longer here."`.
### `POST doc-remove`
`{ id }` → `{ ok: true }`. The document's file, when it has one, is removed with it.

---

## Website (the public profile)

One page per person, `https://flexmywork.com/<handle>`, at a handle they choose. The names nobody can have are the list in
`src/names.mjs`. Nothing is public until they publish, and only what they chose.

```ts
type Theme = "paper" | "ink" | "mono" | "serif" | "bold" | "grid" | "side" | "poster" | "brutal" | "magazine" | "swiss" | "bento" | "terminal"
  | "glass" | "studio" | "retro" | "newspaper" | "play" | "atelier" | "gradient" | "blueprint" | "card";   // `STYLES` in src/sitefile.mjs, with three variations each
type Design = object;   // the rest of how it looks: docs/site-file.md. {} is the theme as it comes
type Font = "theme" | "grotesk" | "sans" | "space" | "serif" | "book" | "mono";
type Accent = "theme" | "orange" | "teal" | "blue" | "violet" | "rose" | "green" | "gold";
type Part = "about" | "experience" | "projects" | "log" | "skills" | "education" | "contact";
type Pick = { show: boolean; items: "all" | string[] /* ids, in the order to show */ };
type Site = {
  handle: string /* "" until chosen */; published: boolean; publishedAt: string /* "" */; theme: Theme; font: Font; accent: Accent; design: Design;
  order: Part[] /* every part once */; find: boolean /* search engines may list it; off by default */;
  sections: {
    about: { show: boolean };          // the about text. Name, headline and place are always shown
    links: { show: boolean };          // the profile's links
    experience: Pick;                  // company ids
    projects: Pick;                    // project ids, a company's and side projects alike
    skills: Pick;                      // skill ids
    log: { show: boolean; items: string[] };   // entry ids, up to 30; never "all"
    education: { show: boolean };      // the profile's schools
    certificates: { show: boolean; items: string[] };   // documents of kind "certificate", up to 20: name and year only
    contact: { show: boolean };
    open: { show: boolean; looking: string /* up to 400 */ };   // open to work
    cases: { show: boolean; story?: boolean /* also the kind, the problem, the features and what was learned; off until chosen */ };          // each project opens in a window over the page, flexmywork.com/<handle>#project-<slug>
    photo: { show: boolean; alt?: string };   // the profile's picture; `alt` says what it shows, up to 200
    cover: { show: boolean; fileId: string; alt?: string };   // a wide picture at the top, a ready file of kind `page-cover`
    pictures: { show: boolean; items: string[]; alts?: { [fileId: string]: string } };   // file ids of project pictures, up to 24
    resume: { show: boolean; fileId: string };      // one PDF from the documents
  };
  chat: { ask: boolean; write: boolean; use: ("about" | "experience" | "projects" | "skills" | "log" | "education")[];
          answers: { q: string /* 160 */; a: string /* 600 */ }[] /* up to 12 */ };   // both off until switched on
  updatedAt: string;
  changed: boolean;   // the page is public, and what is chosen here is not on it yet
};
```
A person who never saved a site gets: no handle, not published, theme `paper`, about, links, experience,
projects and skills shown with `"all"`, log not shown with no entries.

### `GET site` → `{ ok, site: Site, preview: PublicPage, can: { pictures, chat, mail }, themes: Theme[] }`
`can` says what is switched on for everyone; the app offers only that. In `preview` pictures are the person's own, by five-minute private addresses.
`preview` is the page exactly as it would be published now (see `PublicPage` below), published or not.
While a draft waits (`site.changed`) there is also `live`: the choices the public page was made from, for "undo the changes".

### `GET site-handle?handle=<handle>` → `{ ok, handle, free, ideas: string[] }`
Whether an address is free, before it is asked for. One's own counts as free. It never says who has one. `ideas`: up to three free ones made from the
person's name and headline, when the one asked is not free or empty. 300 a person a day, then 429.

### `POST site`
Any of `handle`, `theme`, `font`, `accent`, `design`, `order`, `find`, `sections` (any of its parts; a part sent replaces that part whole) and `chat` (any of its fields).
- `handle`: lower-cased; 3 to 30 of `a-z 0-9 -`, starting and ending with a letter or a number, no `--`.
  Reserved words (`admin`, `api`, `app`, `blog`, `help`, `login`, `support`, `www`, `flexmywork`, `flexa` and
  the like): 422 `"That handle is not available."`. Taken by someone else: 422, the same line. Changing the
  handle gives the old one up at once (anyone may then take it). `""` gives the handle up and unpublishes.
- `project: { id, on }` alone: puts one project on the page or takes it off, at once, in the public version and in a waiting draft, each worked out
  on its own. Nothing else of the draft goes public with it. Everything else in the same call is ignored.
- An id in `items` that is not one of the person's is dropped without an error (a malformed one is 422).
- `design` replaces the whole design. It is checked by the same code as a site file (`checkDesign`): one name or value we do not know is 422
  and nothing is saved. A section with `show: false` in it is left out of the public copy; a design can never show what `sections` hides.
- `draft: true`: a page that is public stays as it is, and what was sent waits until `site-publish`. The app's editor always sends it. Without it,
  what was sent goes on the public page in the same call ("Add to my website" in Projects), and the rest of a waiting draft does not go with it.
  A changed handle moves the public page at once either way.
Answer `{ ok, site, preview, live? }`.

### `POST site-publish`
`{ published: true | false }` → `{ ok, site, preview }`. Publishing with no handle: 422
`"Choose a handle first."`. Unpublishing keeps the handle and the choices. Publishing again puts a waiting draft on the page.

**When the public page changes.** The public page is a copy made when the person saves the site or publishes.
It is also made again, in the same call, whenever a published person changes their profile, a company, a
project or a skill, or edits or removes an entry that is on the page; so making an entry private, or a
company confidential, takes effect on the page at once, with a draft waiting too (which stays a draft). If that copy cannot be made, the page is taken down
(`published` becomes `false`) rather than left as it was: publish again.

### `GET public?handle=<handle>` (no sign-in)
`{ ok: true, page: PublicPage }` with `cache-control: public, max-age=300`. No token is read. On flexmywork.com the answer is kept at the edge for up to a minute
(`infra/create-public-pages.sh`), so a change shows there within one. A read counts nothing: the page itself says when it was read (`public-seen`). A handle that is
unknown, reserved, malformed or not published: 400 `"There is no page here."` (one answer for all of them).
More than 120 reads a minute on one warm function: 429 `"Too many readers just now. Try again in a minute."`.

```ts
type PublicProject = { name: string; about: string; tech: string[]; links: string[];
  // only when projects have pages, and never for a confidential company's:
  slug?: string; role?: string; summary?: string; highlights?: string[]; outcome?: string; start?: string; end?: string;
  status?: string; teamSize?: number; linkNames?: string[]; cover?: string; images?: { src: string; caption: string; alt?: string }[] };
type PublicPage = {
  handle: string; theme: Theme; font: Font; accent: Accent; order: Part[]; design?: Design /* only when there is one */; find: boolean; name: string; headline: string; place: string;
  photo?: string; photoAlt?: string; top?: string; topAlt?: string; resume?: string;     // addresses under /p/media/
  open?: { looking: string }; contact: boolean;
  education: { school: string; degree: string; start: string; end: string }[]; certificates: { name: string; date: string }[];
  about: string;                       // "" when not shown
  links: string[];                     // [] when not shown; http(s) or bare web addresses only
  experience: { company: string; role: string; industry: string; place: string; start: string; end: string;
                projects: PublicProject[] }[];          // latest start first, or the order chosen
  projects: PublicProject[];           // chosen projects that are not under a shown company (side projects)
  skills: { name: string; level?: string; icon?: string }[];
  entries: { date: string; text: string; kind: string; tags: string[]; skills: string[]; project?: string }[];
  publishedAt: string;                 // when this copy was made
};
```
What can never be on the page, whatever was chosen: a private entry; an entry whose project belongs to a
confidential company; the name of a confidential company (its alias is shown, or "a confidential company") and
the names of its projects ("a project at <alias>"), also inside any text, and the links of those projects; an
email address (taken out of every text); a link that is not a web address (`mailto:`, `tel:`, `javascript:` and
the like are dropped); any id; GIFs; entry links; anything not listed in `PublicPage`. Render the texts as
text, never as HTML.

How it is kept: the page anyone reads is a **copy** kept in one row outside every person's space
(`HANDLE#<handle>`), written by the person's own request, already filtered. `GET public` reads that one row
by its exact key with the function's own sign-in, which can reach no person's rows. The edge does not cache
`/api/*` today, so `cache-control` helps a browser only; the per-minute cap is per warm function, not per
visitor. A real edge cache or rate rule for this one path is not set up yet.

`GET public` also answers `chat: { ask, write, suggest: string[], captcha?: <Turnstile site key> }` when the chat is on.
The prepared answers are not in it, only their questions among the suggestions.

**Pictures and the resume** are copies in a bucket of their own (`src/sitemedia.mjs`), made at publish and at each save of a
published page, and removed when they leave the page, at unpublish and with the account. Off until `SITE_MEDIA_BUCKET` is set.

### Asking the page (no sign-in, all POST)
Off until `SITECHAT_KEY` is set (`infra/create-sitechat-table.sh`). One request is up to 12 KB. Limits are in `src/limits.mjs`.
- `public-ask { handle, q, as? }` → `{ ok, answer: { kind: "prepared" | "quotes" | "none", items: { kind, text, title?, when?, date?, where?, with?, slug? }[], more }, write }`.
  Matched by `src/siteask.mjs` over the published copy and nothing else: word for word, never made up. `answer.phrased` may stand beside them: a sentence or two written from those quotes only (`src/sitewords.mjs`), off with the owner's `chat.words: false`. The app's preview and try-it box run the same file.
- `public-write { handle, name, email, company?, as?: "recruiter" | "manager" | "other", text, website, captcha? }` → `{ ok, sent, secret, talk }`. `website` is a trap: filled in, the answer is
  `{ ok, sent }` and nothing is kept. `secret` opens the talk at `https://flexmywork.com/<handle>#talk=<secret>`; it is given once and kept only as a hash.
- `public-talk { secret }`, `public-say { secret, text }`, `public-quiet { secret, quiet }` → `{ ok, talk: { name, handle, state: "open" | "closed", quiet, full, messages: { at, from: "person" | "visitor", text }[] } }`.
  An unknown secret: 400. A blocked sender sees "closed", like anyone else whose talk is closed.

### The person's side
- `GET talks` → `{ ok, on, mail, talks: Talk[], unread }`; `Talk = { id, name, email, company, state: "open" | "closed" | "blocked" | "reported", unread, lastAt, createdAt, answered, count, last: { from, text } }`.
- `GET talk?id=` → `{ ok, talk: Talk & { messages: { id, at, from, text }[], full } }`. `POST talk-read { id }`, `POST talk-remove { id }` (both sides).
- `POST talk-reply { id, text }` → `{ ok, talk, mailed }`. `mailed`: the other side was told by email (only when `SITECHAT_MAIL` is `on`; up to 10 a talk, 20 a day, one in half an hour).
- `POST talk-state { id, state }` → `{ ok, talk, told? }`. `blocked` and `reported` refuse that sender's address, and for 30 days their scrambled network address.
  `reported` also writes to the team in the support chat; `told` says whether that worked.
- `GET site-stats?days=1|7|30|90` (30 when left out) → `{ ok, on, span, today, start, since, days: { day, visits, visitors, asks, talks }[], now: Totals, before: Totals, unanswered: { id, q, n, lastAt }[] }`. `POST site-question-remove { id }`.
  `before` is the same number of days before these. Days are UTC. `Totals`: `visits`, `visitors` (different ones each day, added up), `asks`, `unanswered`, `talks`, `steps: { opened, chatted, wrote }`
  and counts by name: `from`, `device`, `saw`, `open`, `projects` and `askedProjects` (ids), `topics`, `askedSkills`, `askers`, `writers`. The names are in `src/sitestats.mjs`.
- `public-seen { handle, visit?: true, from?, did?: string[] }` (no sign-in) → `{ ok }`, always the same. The page sends `visit` once, two seconds after it is in view, with the
  host of the page before it (`from`), and then what was opened: `saw:<part>`, `open:<kind>`, `project:<slug>`, `step:<step>`. A name that is not on the list, or a project that is not on the page, is dropped.
  Robots are not counted, nor the preview, nor a page opened from the app with `#mine`. One visitor adds up to 20 visits and about 80 names a day to one page.

---

## Followed companies and their openings

A watch is a company the person wants to work at, the titles they want there, and, when they have it, its website or
careers page. Only openings that fit the person are kept (`src/match.mjs`, fixed rules, no model).

```ts
type Finding = { title: string; url: string /* "" when the page gave none */; score: number /* 0 to 100 */;
  match: boolean; matched: string[] /* the wanted words found */; place?: string;
  have?: string[]; missing?: string[] /* skills its text names, against the person's log; only when the list gave text */; firstSeen: string /* yyyy-mm-dd */; lastSeen: string };
type Watch = { id: string; company: string; url: string; titles: string[]; keywords: string[];
  exclude: string[]; place: string; site: string /* its own website, or "" */; icon: string /* a small data: picture, or "" */; listed: number /* openings the company had in all */;
  findings: Finding[] /* only those that fit, best first */; lastChecked: string /* time, or "" */;
  lastResult: "" | "ok" | "empty"; createdAt: string; updatedAt: string };
```

### `GET watches` → `{ ok, watches: Watch[] (newest first), checksLeft: <n today> }`
### `POST watch`
No `id`: new (`company` needed, 120). `url` (the careers page: `https://` only, a public address, up to 300;
`""` for none), `site` (its own website, where its picture comes from when `url` is the list of a hiring system), `titles` (up to 10, each up to 80: "Staff Engineer"), `keywords` (up to 20, each up to 40:
"payments", "remote"), `exclude` (up to 10 words a title must not hold), `place` ("Pune, Remote"). With no `titles` the profile's
`targetRole` is used, then the role held now, then the headline. Changing what is wanted scores the kept findings again. Changing `url` empties them.
Answer `{ ok, watch }`. Unknown `id`: 400 `"That watch is no longer here."`.
### `POST company-find` `{ name }` → `{ ok, lists: { url, at, count, some: { title, place }[] }[] }`
Does one of the six hiring systems keep a list under this name? Each is asked once at its own fixed address, for the name written together and
with hyphens, and nothing else is read. `url` goes into a watch as it is, `at` is the system's name ("Ashby"), `some` are three openings: a short name can belong to another
company, so the person looks and chooses. Nothing is saved. 20 a day, then 429. The list the app suggests from as somebody types is a file, `apps/app/public/companies.json`, made by `scripts/companies.mjs`.
### `POST watch-remove`
`{ id }` → `{ ok: true }`.
### `POST watch-check`
`{ id }` → reads that watch's careers page once, now.
```json
{ "ok": true, "watch": Watch, "result": "ok", "found": 14, "matches": 3, "fresh": [Finding],
  "message": "14 openings listed, 3 match what you want, 1 of them new." }
```
- When the link is one of Greenhouse, Lever, Ashby, Workable, SmartRecruiters or Recruitee, or the page points at one, the list is read
  from that system's own open JSON (`src/boards.mjs`: fixed hosts, only the company's short name comes from outside), with a `place` for
  each opening. At most two addresses are read: the page and that list. When the list fails, the page's own links are used.
- Job titles and their links are taken from the page's links and from JSON-LD `JobPosting` blocks. A link is
  kept only when it is `https` and on the page's own site or a well-known applicant system (Greenhouse, Lever,
  Ashby, Workable, Workday, SmartRecruiters and the like). **No other link is followed.**
- Score: how near the title is to a wanted one: what the job is (an engineer is not a designer) counts for a quarter, which kind for the
  rest, and how senior it is for nothing. When its text names three skills or more, the share the log shows moves it by up to 25; each keyword
  adds 5, up to 15. `match` is 50 or more. A title with an `exclude` word, or an opening that names another place, is out. The text is
  looked at and not kept. With nothing known about the person every opening is kept, unscored.
- A company's front page is followed one step, to the careers page it links to on its own site or a known hiring system. That address is kept
  and read directly the next time.
- `fresh`: the matches that were not in the findings before this check. An opening is known by its title
  (whatever the capitals), and keeps the day it was first seen. One no longer on the page is dropped. Each
  check with new matches writes one notification (`match`).
- A link that is not `https`, or points somewhere else, is not kept: the opening is listed with `url: ""`.
- `result: "empty"`: the page held no openings we could read, which is what a page drawn by scripts looks
  like. The kept findings are left as they were, and `message` says
  `"We could not read any openings on that page. Some careers pages draw their list with scripts, which we do not run. Try the link of the list itself."`
- No `url` on the watch: 422 `"Add the careers page link first."`. The page's refusals are those of
  `POST link` (not public, no answer, an error, too large), without "Paste the job text instead". 10 checks a
  person a day, then 429; a check that the page failed still counts.
### `POST watch-refresh` → `{ ok, read, fresh }`
The app calls it once when it is opened. It reads again up to 3 lists that are older than 2 days (with plan limits on: 7 days on Free, 3 on
Plus and Pro), inside the same limits as a check by hand, and writes the same notifications. It never refuses. Nothing runs while nobody is there.
### `GET jobs-fit` → `{ ok, fits: { id, have: string[], missing: string[], percent: number | null }[] }`
Each open saved job against the log. `percent` is null when its text names no skill we know. The notes and the job's text are not in the answer.

---

## Roadmap

### `GET plan`
A career plan built from the person's own rows only, the same way every time.
```ts
type Plan = {
  goal: { title: string; company: string; from: "profile" | "goal" | "watch" | "job" | "";
          goalId?: string; target?: string; steps?: { done: number; total: number } };   // the last three from a goal only
  have: { name: string; icon?: string; count: number; firstUsed: string; lastUsed: string /* yyyy-mm-dd */;
          level?: string; asked: number }[];            // skills seen in the log, most used first
  missing: { name: string; icon?: string; jobs: number; watches: number; wantToLearn: boolean }[];
          // asked for by saved jobs or watches, or marked "want to learn", and not seen in the log
  steps: { id: string; kind: "goal" | "learn" | "refresh" | "prove" | "log" | "apply"; title: string;
           reason: string; skill?: string; jobId?: string; done: boolean; doneAt: string }[];
  basis: { entries: number; jobs: number; watches: number; firstEntry: string; lastEntry: string };
};
```
→ `{ ok, plan: Plan }`.
- **Goal**: the profile's `targetRole`; else the first title of the newest watch (with its company); else the
  title of the newest saved job that is not closed; else `from: ""` and a first step to set one.
- **A skill is "seen" in an entry** when it is in the entry's `skills`, is one of its tags, or its name stands
  as a whole word in the entry's text. The names looked for are the person's skills list, their projects'
  `tech`, and the built-in list of technology names. Two spellings of one technology ("Postgres", "PostgreSQL")
  are one skill, shown as the person wrote it, else as the text has it. A name that is also a plain word
  ("Go", "REST", "Excel", "React") is found in text only when written with its capitals, so "the rest of the
  team" is not REST; the limit of that rule is a plain word that starts a sentence ("Spring is here").
  Private entries count: this is the person's own view. It looks through the newest 3000 entries.
- **"Asked for"**: the same names, looked for in each saved job's title, requirements and text (jobs not
  closed), and in each watch's titles and keywords.
- **Steps**, in this order, 12 at most. Each `reason` states the count or date it came from:
  1. `goal`: only when there is no goal. "Set the role you want".
  2. `learn`: asked for and not seen in the log, the most asked first. "Asked for in 2 saved jobs and 1 watch. Nothing in your log shows it yet."
  3. `refresh`: asked for, and last seen in the log more than 12 months ago. "Asked for in 1 saved job. Last in your log 14 months ago."
  4. `prove`: asked for, and seen in fewer than 3 entries. "Asked for in 2 saved jobs. 1 entry in your log shows it."
  5. `learn`: marked "want to learn" and not seen in the log. "You marked it as one to learn. Nothing in your log shows it yet."
  6. `log`: the newest entry is more than 14 days old, or there is none. "Your last entry is 23 days old."
  7. `apply`: a saved job (status `saved`) whose text names at least one skill, all of them seen in the log. "Your log shows all 4 skills its text names."
  At most 4 of kind 2, 2 each of kinds 3, 4, 5 and 7.
- A step's `id` stays the same while its cause does (`learn:<16 hex of the skill>`, `refresh:...`, `prove:...`,
  `apply:<job id>`, `goal`, `log`). A tick lasts while its step does: when the cause is gone the step is gone,
  and if it comes back it is not ticked.

### `POST plan-step`
`{ id, done: true | false }` → `{ ok, plan }`. An `id` that is not a step of the plan now: 400
`"That step is no longer in your plan."`.

---

## Interview preparation

### `GET prepare?jobId=<id>`
```ts
type Prepare = {
  job: { id: string; title: string; company: string; status: string; hasText: boolean };
  themes: { id: string; kind: "skill" | "duty"; title: string; question: string;
            evidence: { entry: Entry; score: number /* 0 to 1 */ }[] /* up to 3, best first */;
            note: string; ready: boolean /* the person can answer it aloud */ }[];
  date: string /* the interview, or "" */; days: { date: string; items: string[] /* theme and checklist ids */ }[] /* what is left, up to 21 days */;
  gaps: string[];                      // the ids of themes with no evidence
  checklist: { id: string; text: string; done: boolean }[];
  note: string;                        // the person's general note for this job
  common: { id: string; question: string; note: string; ready: boolean }[];   // four questions nearly every interview has, whatever the job
  ask: string;                         // what they want to ask, one to a line
  after: string;                       // how it went
};
```
→ `{ ok, prepare: Prepare }`. Unknown job: 400 `"That job is no longer here."`.
- **Themes** come from the job's own words: up to 12 skills named in its title, requirements and text (the
  same names as the plan looks for), then up to 8 duties (its `requirements` lines; when it has none, the list
  items of its text). A job with no text and no requirements has no themes: say "Add the job text first".
- **`question`** is a fixed form around the job's words: `Tell me about a time you used <skill>.` and
  `Tell me about your experience with this: "<the line>"`. No question is made up.
- **Evidence** is the person's own entries, found by words (no embeddings, so it costs nothing): for a skill,
  entries where the skill is seen (score 1 when it is named in the entry's `skills`, else 0.8), newest first;
  for a duty, entries that share at least two of its main words and a third of them (the score is the share).
  One shared word is not proof, so a duty is more often a gap than a wrong match.
  Private entries are included (flagged by `entry.private`): this is the person's own view.
- **Checklist**: a short fixed list filled from the job, each line with its tick: `gaps` (when there are
  gaps), `stories` (when a theme has evidence), `company` (when the job names one), `questions`, `link` (when
  the job has one), `notes`.
- Counts as one search of the day's 200 (429 past that).

### `GET prep-dates`
→ `{ ok, dates: { [jobId]: "yyyy-mm-dd" } }`: the interviews that have a day, for opening the page on the next one.

### `POST prepare-questions`
`{ jobId }` → `{ prepare, credits, left }`. About eight questions written from the posting and the log (the `questions` job of `write`), kept in
`prepare.written`: `[{ id: "asked:<12 hex>", question, why, tip, evidence, note, ready }]`. Asking again replaces them. Their ids work in `prepare-note`, and a
practice interview puts them first.

### `POST jobs-find`
`{ titles?: [up to 3], country? }` → `{ jobs: [{ title, company, place, url, from, posted, text, score, matched, have, missing }], titles, read: [{ name, site, ok }] }`.
Asks Himalayas and Jobicy (`src/find.mjs`). `url` must stay as it is and `from` must be shown: those are their terms. Without `titles` the role of the profile is
used. Counts as one of the plan's pages read, 20 a day; the same search is remembered for an hour.

### `POST prepare-note`
`{ jobId, themeId?, note?, check?, done? }`:
- `{ jobId, themeId, note }` keeps the person's own answer for one theme (2000; `""` takes it off).
  `themeId: "general"` is the note for the whole job, `ask` what they want to ask (one to a line) and `after` how it went.
  The ids of `common` take a `note` and `ready` like a theme.
- `{ jobId, check: "<checklist id>", done: true | false }` ticks a checklist line.
- `{ jobId, themeId, ready: true | false }` marks an answer as ready. `{ jobId, date: "yyyy-mm-dd" | "" }` sets the day of the interview.
→ `{ ok, prepare }` (this one is not counted as a search). Notes stay with the job and are removed with it
(`job-remove`). An unknown `themeId` or job: 400.

### Practice interviews
| Call | Answer |
| --- | --- |
| `GET interviews` | `{ interviews: Meta[], max }`, newest first. `Meta`: `{ id, job: { id, title, company }, resume: { id, name } \| null, kind, count, createdAt, goesAt }` |
| `GET interview?id=` | `{ interview: Meta & { questions, entries } }`. A question: `{ id, type, q, from, themeId?, skill?, backing: [entry ids], answer: { text, again, more, at } \| null, look }` |
| `POST interview-start` `{ jobId, resumeId?, kind?, count? }` | the same. `kind`: `mixed`, `technical`, `about`; `count`: 5, 8, 12. Without `resumeId` the one sent with the job, else the newest; `""` for none |
| `POST interview-answer` `{ id, question, text }` or `{ id, question, more }` | `{ question }`. `text` answers it (again: writes over it), `""` passes. `more` answers what was asked after it (`answer.again`) |
| `POST interview-remove` `{ id }` | `{}` |

- Questions, the one follow-up and `look` (length, "I", a result, a number, filler words, entries not mentioned) are fixed rules in
  `src/interview-words.mjs`, which the app also runs for a guest. They read English. There is no score, and no model is asked.
- Text only: no sound reaches us. Private to the person: not in the connector, on a public page or in a resume. In `export`.
- The newest 10 are kept, each for as many days as the plan keeps an unused chat. 5 a day, 60 answers a day (429), 3,000 characters each (422).

---

## Notifications

Rows the API itself writes. Nothing here is sent by email or push.
```ts
type Notification = { id: string; kind: "match" | "support" | "resume" | "talk"; title: string; body: string;
  screen: "jobs" | "support" | "resume" | "inbox"; ref: string /* a watch id, a talk id, or "" */; read: boolean; createdAt: string };
```
- `match`: a `watch-check` found new matches. `ref` is the watch's id.
- `support`: the team answered in the support chat. Written the next time the app asks for notifications,
  once per answer, while the answer is unread.
- `resume`: a resume was read by `POST resume`.
- `talk`: somebody wrote from the person's website. `ref` is the talk's id.

### `GET notifications` → `{ ok, notifications: Notification[] (newest first, up to 50), unread: <n> }`
### `POST notifications-read`
`{ ids: ["..."] }` (up to 50) or `{ all: true }` → `{ ok: true, unread: <n> }`. An id that is not there is ignored.

---

## Support chat

### `GET support`
`{ ok, thread: { status: "none" | "open" | "answered" | "closed", unread: boolean, lastAt: string },
   messages: [{ id, at, from: "person" | "team", text }] (oldest first, the newest 200) }`
### `POST support`
`{ text }` (1 to 4000 characters, new lines kept, the key check applies) → `{ ok, message, thread }`.
20 messages a person a day, then 429 `"That is 20 messages today, which is the limit. Write again tomorrow."`.
Writing to a closed thread opens it again.
### `POST support-read`
`{}` → `{ ok: true, thread }`. Clears the person's unread flag.

### Support table (shared with the admin API)

Table **`flexmywork-support`** (created by `infra/create-support-table.sh`: pay per request, KMS, point-in-time
recovery, delete protection). Keys: `pk` (string), `sk` (string). One index, **`inbox`**: partition key
`inbox` (string), sort key `lastAt` (string), all attributes; only `THREAD` rows carry `inbox`, so the index
holds one row per person who ever wrote.

**A message row**

| Attribute | Value |
| --- | --- |
| `pk` | `USER#<sub>` |
| `sk` | `MSG#<at>#<id>`: `at` is the ISO time (`2026-12-25T10:15:00.123Z`), `id` 12 hex characters |
| `id` | the same 12 hex characters |
| `at` | the same ISO time |
| `from` | `"person"` (written by the app API) or `"team"` (written by the admin API) |
| `text` | up to 4000 characters |

Messages of one person in time order: `Query pk = USER#<sub> AND begins_with(sk, "MSG#")`.

**The thread row** (one per person, made by the first message)

| Attribute | Value |
| --- | --- |
| `pk` / `sk` | `USER#<sub>` / `THREAD` |
| `inbox` | always the string `"THREAD"` (the index's partition) |
| `email` | the person's email from their sign-in token, so the team sees who wrote. Nothing else personal |
| `status` | `"open"` (the person wrote last), `"answered"` (the team wrote last), `"closed"` (the team closed it) |
| `lastAt` | ISO time of the newest message |
| `lastFrom` | `"person"` or `"team"` |
| `lastTeamAt` | ISO time of the team's newest message (absent until they answer) |
| `unreadForTeam` | `true` when the person wrote and the team has not opened it |
| `unreadForPerson` | `true` when the team wrote and the person has not opened it |
| `count` | how many messages, a number |
| `createdAt`, `updatedAt` | ISO times |

**What the app API does.** On `POST support`: puts the message row, then updates `THREAD` with
`SET inbox = "THREAD", email, status = "open", lastAt, lastFrom = "person", unreadForTeam = true, updatedAt,
createdAt = if_not_exists(createdAt, now) ADD count 1`. On `POST support-read` and on `GET support` it never
changes anything but `unreadForPerson = false` (support-read only).

**What the admin API must do.**
- List threads: `Query` the index `inbox` with `inbox = "THREAD"`, `ScanIndexForward: false` (newest first).
- Answer: put a message row with `from: "team"` (same `sk` form), then update `THREAD` with
  `SET status = "answered", lastAt = <at>, lastFrom = "team", lastTeamAt = <at>, unreadForPerson = true,
  unreadForTeam = false, updatedAt = <at> ADD count 1`, with the condition `attribute_exists(pk)`.
  **`from: "team"` and `unreadForPerson = true` are what the person's app reads**; `lastTeamAt` (exactly the
  form `2026-12-25T10:15:00.123Z`) is what makes the person's "support" notification: the app API writes it
  the next time the person's app asks for notifications, once per `lastTeamAt`, while `unreadForPerson` is true.
- Open a thread: `SET unreadForTeam = false`. Close: `SET status = "closed"`.
- The admin API reaches this table with its own role. It must never write to `flexmywork-app`.

The app API reaches this table only as the signed-in person: the same narrowed role as the app table
(`dynamodb:LeadingKeys = USER#<sub>`), so one person can never read another's thread. That role has no right
to the `inbox` index.

`account-remove` deletes the person's messages and thread here too. `export` includes the messages.
Until the table exists (`infra/create-support-table.sh`), the three `support` routes answer 500 and everything
else works.

---

---

## Resume documents

The editor's document (`apps/app/src/data/resume-doc.ts`, type `Doc`) saved to the account. The API keeps the
document **as it is given**: it does not read its sections or change them. It checks only that it is a JSON
object, not too large (200 KB as JSON), not too deep (12 levels), and that no text in it holds a real key. One field is read: `header.photo`, when it is there, must be a small whole
JPEG as `data:image/jpeg;base64,...` (60,000 characters at most), else 422. So are `mark` on a contact detail (`header.contact[]`) and on an entry
(`sections[].items[]`): the small icon of a site or a company, a whole PNG of up to 128 pixels and 16,000 characters, 30 in one resume. A picture anywhere else in the document is refused.

```
ResumeMeta { id, name, rev, bytes, createdAt, updatedAt }   // id is made by the server; updatedAt is ISO text
Resume     = ResumeMeta & { doc: <the editor's document, exactly as saved> }
```

- The **server's `id`** names the resume. The document's own `id`, `name` and `updatedAt` inside `doc` are the
  editor's business and are stored untouched; do not expect them to match. Keep the server id beside the document.
- `rev` starts at 1 and goes up by one on every save.

### `GET resumes` → `{ ok, resumes: ResumeMeta[] (latest change first), max: 20 }`
### `GET resume-doc?id=<id>` → `{ ok, resume: Resume }` (400 when it is not there)
### `POST resume-doc`

- **Make one:** `{ doc, name? }` (no `id`) → `{ ok, resume: ResumeMeta }` with `rev: 1`. `name` defaults to
  `doc.name` when that is text, else `"Resume"`. Up to 20 resumes: past that, 422.
- **Save one:** `{ id, rev, doc?, name? }`, where `rev` is the one the editor last got for this resume →
  `{ ok, resume: ResumeMeta }` with the new `rev`. Send `doc`, `name` or both.
- **Changed somewhere else:** when `rev` is not the saved one (another tab or device saved first), nothing is
  written and the answer is **409** `{ ok: false, error: "This resume was changed somewhere else. Load it again, or save yours over it.", conflict: true, rev: <the saved rev> }`.
  To keep theirs: `GET resume-doc`. To keep yours: send the same save again with the `rev` from this answer.
- The body may be 256 KB. 1,000 saves a day per person (429 past that): save a few seconds after the last
  keystroke, not on every one.
- 422 when `doc` is not an object, is too large or too deep, or holds a key.

### `POST resume-doc-remove` `{ id }` → `{ ok }` (removing twice is fine)

---

## Files

Each person has a private folder. A file's bytes never pass through the API: the app asks to upload, gets an
address that works once for that exact file for five minutes, and PUTs the bytes straight to storage. Nothing
is ever public; reading a file also takes a five-minute address. Files are off (422,
`"Files are not switched on yet."`) until the bucket exists; `GET files` then says `on: false`, and screens
should hide their upload buttons.

```
File { id, kind, name, type, size, status, createdAt }
  kind    "project-image" | "document" | "avatar"
  type    the content type, one of the allowed ones below
  size    bytes
  status  "pending" (asked for, not yet confirmed) | "ready"
```

| kind | Types allowed | Largest |
| --- | --- | --- |
| `project-image` | `image/png`, `image/jpeg`, `image/webp`, `image/gif` | 5 MB |
| `avatar` | `image/png`, `image/jpeg`, `image/webp`, `image/gif` | 2 MB |
| `document` | `application/pdf`, `application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `image/png`, `image/jpeg` | 10 MB |

Per person: 300 files, 200 MB in all (files still pending count), 100 uploads started a day.

How it is kept private: the bucket blocks all public access; the bytes are under `users/<the person's id>/<kind>/<file id>.<ending>`,
a name made only in `scope.fileKey`; every address is signed (`src/sign.mjs`, by hand with `node:crypto`, checked against
AWS's published example) with the person's narrowed sign-in, which AWS lets put, get and delete only in that folder and
never list. The function's own role has no right to the bucket at all.

### `GET files?kind=<kind>` → `{ ok, on, files: File[] (newest first), used: { count, bytes }, max: { count, bytes, perKind: { "project-image": 5242880, avatar: 2097152, document: 10485760 } } }`
`kind` is optional. No addresses here: ask `GET file` for the one you show.

### `POST file-start` `{ kind, name, type, size }`
→ `{ ok, file: File (pending), upload: { url, method: "PUT", headers: { "content-type": <type> }, expiresIn: 300 } }`

Then the app sends the bytes:

```js
await fetch(upload.url, { method: "PUT", headers: upload.headers, body: blob });   // blob.size must equal `size`, exactly
```

- The address is signed for that content type and that exact length. Another type, or one byte more or
  less, and storage refuses it (a 403 from storage, not from us). Do not add other headers.
- `name` is the file's name as the person sees it (up to 120 characters). It is not where the file is kept.
- 422: unknown kind, a type not allowed for that kind, too large, empty, no room left, files not switched on.
  429: too many uploads today.

### `POST file-done` `{ id }` → `{ ok, file: File (ready) }`
Call it when the PUT answered 200. The API looks at the stored object and checks its size. 422 with
`"That upload did not arrive. Try again."` when it is not there. Calling it again on a ready file is fine.
A file left pending for an hour is removed.

### `GET file?id=<id>` → `{ ok, file: File, url, expiresIn: 300 }`
A ready file only (400 otherwise). Pictures open in place; a PDF or DOCX downloads under its name. Do not
keep `url`: ask again when it is needed.

### `POST file-remove` `{ id }` → `{ ok }`
Removes the bytes and the row (removing twice is fine; 422 when storage cannot be reached just now). It is also taken off whatever pointed at it: a project's pictures and cover,
the profile's avatar, a document's `fileId`.

### Documents can hold a file
`POST doc` takes `fileId` (a ready file of kind `document`, or `""` to take it off) and `Doc` gains `fileId`.
`POST doc-remove` removes the document's file with it.

### The profile picture
`POST me` takes `avatar` (a ready file of kind `avatar`, or `""`). `GET me` and the answer of `POST me` gain
`avatar: <file id or "">` and `avatarUrl: <five-minute address or "">`. Setting a new one removes the old file.

---

## Help with writing

How it works, what is sent and what it costs: `docs/writing.md`. Off without the setting `WRITER`.

`GET writer` → `{ on: false }`, or `{ on, plan, max, left, costs: { <task>: <most credits> } }`.

`POST write` `{ task, ... }` → `{ task, credits, left, ... }`: a suggestion. Nothing is saved.

| `task` | Send | Get |
| --- | --- | --- |
| `entry` | `text`, `how` (`clear`, `short` or `fix`), and `id`, `companyId`, `projectId`, `private` when known | `text`, `same` (true: already good) |
| `finish` | `text` so far, and `kind`, `companyId`, `projectId`, `private` when known | `ends`: up to three ways it could go on, each with a blank in square brackets where only the person knows |
| `resume` | nothing: it reads the resume of `POST import-read` | `proposal`, the shape `import-read` answers with |
| `line` | the same as `entry`, up to 600 characters. `id` is the entry behind the line | `text`, `same` |
| `project` | the same, and `field`: `problem`, `outcome`, `about`, `learned`, `did`, or `me` for the About of a profile | `text`, `same` |
| `summary` | `text` (the resume as words), `role` | `text` |
| `tailor` | `job: { title, company, text }`, `summary`, `lines: [{ id, text, from }]` (20), `entries: [id]` (10) | `summary`, `lines: [{ id, text }]`, `add: [{ id, text }]` (`id` is the entry) |
| `roadmap` | what `plan-draft` takes | what `plan-draft` answers, with reasons and steps of their own |
| `review` | `period`: `month`, `quarter`, `half` or `year` | `lines: [{ text, from: [id] }]`, `read`, `of` (entries read, entries in that time) |
| `letter` | `job: { title, company, text }` | `text`, `from: [id]` |
| `story` | `id` of a project with two or more entries that may leave | `problem`, `outcome`, `learned` (each `{ text, from: [id] }` or null), `did` and `features` (lists of the same), `ask: [question]`, `read`, `of`. `from` is empty for what stands on the project's own words |
| `cards` | `id` of a project, `goal`, `cards: [title]` already on the plan | `cards: [{ title, why, done, size }]` |
| `steps` | `title`, `why`, `steps: [text]` | `steps: [text]` |
| `questions` | `job: { title, company, text }` | `questions: [{ q, why, tip, from: [id] }]` |
| `ideas` | `not: [names seen before]`, and `watch` or `role` as above | `ideas: [{ name, about, why, from: [id], uses, first }]`. Needs three entries |
| `group` | `companyId` or nothing | `projects: [{ name, about, projectId, companyId, entries }]`, `read`, `of`. Needs two entries without a project; moves nothing |
| `goal` | `q`, `said`, `entries: [id]` | `title`, `why`, `steps: [text]` |
| `answer` | `q`, `entries: [id]` (6) | `lines: [{ text, from: [id] }]` (none: they do not answer it), `leftOut` |

422 when the text is private, confidential, or holds a key, an email address or a long number; when an answer could not be used; and
with `code: "plan"` when the credits are used up. 429 when the day is.

## Ask your log

### `POST ask` `{ q, kind?, tag?, projectId?, from?, to?, includePrivate? }`

No wording is generated. The answer is the person's own entries that match the question (the same matching as
`POST search`: by meaning when embeddings are on, by words otherwise), with what can be counted about them. A
screen can read it out as an answer made only of quotes with dates.

```
{ ok,
  q, mode: "meaning" | "words",
  count,                                   // quotes below
  total,                                   // every entry that matched (count is at most 30 of them)
  range: { from, to } | null,              // the first and last day among the quotes
  privateLeftOut,                          // matching private entries not shown (0 when includePrivate)
  quotes: [{ id, date, month, text, kind, tags, skills, project, projectId, company, companyId, private, score }],   // best match first, up to 30
  byMonth:   [{ month: "2026-11", count, ids }],                 // newest month first; ids point into quotes
  byProject: [{ projectId, project, companyId, company, count, ids }],   // most quotes first; projectId "" for none
  byCompany: [{ companyId, company, count, ids }],               // most quotes first; "" for none (side projects, unfiled)
  skills:    [{ name, icon?, count }],                           // skills seen in the quotes, most first
  followUps: [{ label, filter }] }                               // up to 5
```

- `text` is the entry word for word. `project` and `company` are the person's own names for them. An entry
  that names a project only in words (no `projectId`) is grouped under that name, with `projectId: ""`.
- `skills` on a quote are those named on the entry, in its tags, or found by name in its text.
- **Private entries stay out** unless the app sends `includePrivate: true` (a yes or no; anything else is 422).
  The Claude connector has it as `ask_log`, behind its own gate (`docs/connector.md`).
- `followUps`: send `ask` again with the same `q` plus the fields in `filter` (`{ projectId }`, `{ kind }`,
  `{ from, to }`, `{ tag }`, `{ includePrivate: true }`). `label` is a fixed line with the person's own names
  in it, for example `Only Atlas (4)`, `Only 2026 (7)`, `Only what you shipped (5)`, `Only #export (2)`,
  `Include 2 private entries`. One is offered only when it would narrow what is shown. The counts are of the quotes shown.
- An empty `q` with filters lists what the filters give, newest first.
- Counts as one search for the day's limit (200; 429 past it).

---

## Chats with the log

The page `/ask`: questions that are kept, with follow-ups. The same matching as `ask`, still no wording from a model. How it works and how to change it: `docs/ask.md`.

`Chat` = `{ id, title, count, createdAt, updatedAt, goesAt, over }`. `goesAt` is the day it deletes itself unless it is used again; `over` says that it is there because the
plan keeps fewer. `Message` = `{ id, q, at, filter, text, mode, total, sources }`: `text` is one counted line, `sources` are entry ids. `limits` = `{ chats, messages, days }`.

| Call | Answer |
| --- | --- |
| `GET chats` | `{ chats: [Chat], limits, next }`, last used first. `next` is `{ id, title }` of the chat a new one would let go, or null |
| `GET chat?id=&before=` | `{ chat, messages, entries, next, limits }`: 30 messages, oldest first; `before=<next>` for the ones before. `entries` are the sources as they are in the log now, so a deleted entry is not there |
| `POST chat-ask` `{ id?, q, kind?, tag?, projectId?, from?, to?, includePrivate? }` | `{ chat, message, entries, followUps, gone, limits }`. Without `id` a new chat starts, named after the question. `gone` lists the chats it let go |
| `POST chat-rename` `{ id, title }` | `{ chat }` |
| `POST chat-remove` `{ id }` | `{ done }` |
| `POST chats-remove` `{ all: true }` | `{ done }`; send it again while `done` is false |

- A short follow-up ("and in March?") takes over the words of the questions before it, and a time in the question ("last month", "in 2025") becomes `from` and `to`. A filter that was sent wins.
- A full chat answers 422 with `code: "plan"`, `limit: "chatMessages"`. One that is gone answers 400.
- `chat-ask` counts as one search for the day's limit (200; 429 past it).
- Nothing runs on a timer: dates are put right when `chats`, `chat-ask` or `billing` is called, and DynamoDB's time to live does the deleting. Only asking counts as use.
- In `export`, a chat that no longer fits has `messages: null`: read it with `GET chat`. Other tools (the connector, `/api/v1`) cannot reach chats.

---

## Goals

```
Goal { id, title, why, target, status, steps: Step[], skills: string[], jobId?, watchId?, createdAt, updatedAt }
  title   one line (120), required
  why     several lines (1000)
  target  "2027-06-30", "2027-06" or ""
  status  "open" | "paused" | "done" | "dropped"        (open when not said)
  Step    { id, text, done, doneAt, phase?, due?, note?, measure? }   // id: 12 hex, made by the server. Up to 60; text one line (200), note (500)
  situation, role, hours, phases: string[]                             // on a goal made as a plan, see below
  skills  up to 10 names, tied to the skills list the way an entry's are
  jobId, watchId   a saved job or a watch of the person's, or none
```

### `GET goals` → `{ ok, goals: Goal[] }` (open first, then by target date, then newest)
### `POST goal`
Make: `{ title, why?, target?, status?, steps?, skills?, jobId?, watchId? }`. Change: `{ id, ...fields }`.
`steps` is `[{ id?, text, done? }]` and replaces the list: a step sent with the `id` it has keeps its `done`
and `doneAt` unless `done` is sent; a step without an `id` is new. `""` for `jobId` or `watchId` takes it off.
Up to 30 goals. → `{ ok, goal }`
### `POST goal-step` `{ id, stepId, done }` → `{ ok, goal }` (ticks one step; 400 when it is not there)
### `POST goal-remove` `{ id }` → `{ ok }`

### Plans (a goal with a `situation`)
- `POST plan-draft { situation, role?, target?, hours?, learn?: string[] }` → `{ ok, draft, basis }`. `situation` is `first-job`, `service-to-product`, `laid-off`,
  `grow`, `change-field`, `return` or `job` (one opening: `jobId`, `watchId` with a `url`, or `target`). The steps come from fixed lists (`src/journey-steps.mjs`, which the app uses for a guest too) and the skills from the
  person's saved jobs and openings, as many as the weekly hours hold (20 hours a skill). Nothing is saved: send the draft to `POST goal`.
- `GET journeys` → `{ ok, goals: Goal[], missing: { name, where: string[] }[] }`. A step with a `measure` (`{ by, of?, need }`) carries `now`, counted from the log,
  resumes, jobs, companies, projects and the website since the plan began, and is `done` when it gets there. A tick by hand always counts.
  `missing` is what saved jobs and openings ask for and the log does not show.

### In the plan
`GET plan`'s `goal` is taken, in order, from: the profile's `targetRole`; the first open goal (the nearest
`target` date, then the oldest); a watch; a saved job. From a goal it reads
`{ title, company, from: "goal", goalId, target, steps: { done, total } }` (`company` is that of the goal's job
or watch, else `""`).

---

## Upskill

What the person is learning or getting certified in, and why.
```
Item { id, kind, name, icon?, skillId?, reasons, status, target, steps, topics, links, provider, examDate, result, hours, practice, notes, startedAt, doneAt, createdAt, updatedAt }
  kind      "skill" | "certificate"                     (skill when not said)
  reasons   up to 20 { kind: "job" | "watch" | "goal" | "self", id?, label (300) }
            id is the saved job, watch or goal; it is not looked up, and the label stays when that is removed
  status    "planned" | "doing" | "done"                (planned when not said; startedAt and doneAt follow from it)
  target    "2027-06-30", "2027-06" or "";  examDate a day or ""
  steps, topics   { id, text (200), done, doneAt }      replaced as a list, ticks kept by id, as a goal's steps are
  result    "" | "passed" | "failed";  hours a number or null;  practice { date, text, hours? }[]
```
### `GET upskill` → `{ ok, items }` (in progress, planned, done; the nearest date first)
### `POST upskill`
Make `{ name, kind?, reasons?, ... }` or change `{ id, ...fields }`. → `{ ok, item, merged }`. Making one whose name is already there (for
a skill, "Postgres" is "PostgreSQL") does not make a second: the one there gets the reasons it did not have, and what was sent for a field
it has empty. Its status stays. `merged` is then true. Renaming one into a name that is there: 422.
### `POST upskill-remove` `{ id }` → `{ ok }`
### `GET upskill-ideas` → `{ ok, ideas: { name, icon?, learning, reasons }[], basis: { entries, jobs, watches, goals } }`
Skills that open saved jobs, watches or open goals name and the log does not show, each with the rows that name it, and those marked as
learning. Left out: a skill with a level, and one already in the list. The most asked for first, up to 20. An idea's `name` and `reasons` can be
sent to `POST upskill` as they are. No tool of the connector reads the upskill list.

---

## The project board
Cards on `flexmywork.com/leaderboard` (`src/listings.mjs`, `src/projectboard.mjs`). Off without `PROJECTS_KEY`: reads answer `on: false`, writes 422.
`Card` = `{ id, name, line, link, icon, tech: string[], handle }`. `icon` is a name from `packages/shared/project-marks.json`. Money is in US cents.

- `GET listings` → `{ ok, on, rules, listings: (Card & { project, showPage, state, shown, reason, sentAt, decidedAt, standing: { place, cents, of, total } | null })[] }`. `state`: `waiting`, `live`, `refused`, `hidden`, `off`, `unsent`. `shown`: a card is on the board now.
- `GET listing-stats?project=<id>` → `{ ok, days: { day, board, app, click, maker }[], total }`.
- `POST listing` `{ project, name (60), line (140), link (https), icon, tech (5), showPage }` → `{ ok, listing }`. New or changed, it waits for us. 10 listings, 20 changes a day. A project of a confidential company is refused.
- `POST listing-off` `{ project }` → `{ ok, listing }`. Off the board at once.
- `GET promoted` → `{ ok, item: Card & { cents, place, mine } | null, week }`. `POST promoted-seen` `{ what: app | click | maker, ids: [card] }` → `{ ok }`.
- No sign-in: `GET public-projects` → `{ ok, on, week, ends, rate, total, items: (Card & { since, cents, place })[], past }`, kept a minute. `POST public-project-seen` `{ what: board | click | maker, ids (50) }` → `{ ok }`, always the same answer.

Boosting is the billing function: `GET billing/boosts`, `POST billing/boost` `{ card, amount, currency: USD | INR, agreed: true }` → `{ url }`, `POST billing/boost-check` → `{ payment, boost }` (`docs/payments.md`).

## Feature usage

Two more numbers beside the ones below, with nothing personal in them: `FilesReady` and `FileBytes` by `Kind`
(a file that finished uploading, and its size), and `AskEmpty` (a question to the log that found nothing).

Nothing to call. Each successful call writes one CloudWatch metric line (namespace `Flexmywork/App`, metric
`Calls`, dimension `Route`, for example `GET me`, `POST entry`, `GET plan`, `POST watch-check`, `GET public`,
`mcp add_entry`) and, on a person's first call of a UTC day, one `ActivePeople` count. `GET public` counts no
person. No ids and no text.

---

## The Claude connector (MCP)

`POST https://app.flexmywork.com/api/mcp`: a remote MCP server, Streamable HTTP, stateless, JSON answers (`GET` answers 405). How it
connects, what is replaced and every tool: `docs/connector.md`. Protocol 2026-07-28 (`server/discover`) and 2025-11-25,
2025-06-18, 2025-03-26, 2024-11-05 (`initialize`). Methods: `tools/list`, `tools/call`, `prompts/list`, `prompts/get`. A body may be 64 KB.

- **Sign-in:** `Authorization: Bearer <token>`, an access token or a personal API key of ours ("Other tools", below). The app's own token is not
  accepted here, nor one of these by the app routes. `OAUTH_SECRET` unset: every call is 401.
- **Scopes:** `read`, and `write` for tools that change something. Without `write` those are not listed, and refused when called.
- An answer is one text: JSON with names already replaced. A refusal is `isError: true` with the plain line the app would show.
- At most 200 calls per person per day, or what the person's plan gives while plan limits are on (`usage.perDay`), on top of the limits of each thing written.

### `GET claude-settings`

```json
{ "ok": true, "settings": { "areas": { "log": true, "projects": true, "learning": true, "jobs": true, "resumes": true },
    "write": true, "private": false, "money": false, "hide": [{ "word": "Northwind", "as": "Client 1", "kind": "client" }] },
  "confidential": [{ "kind": "company", "name": "...", "as": "Company A" }], "usage": { "lastUsed": "", "today": 0, "perDay": 200 } }
```

Never saved: everything on, private entries and money as above. `confidential` is worked out from the person's companies. `lastUsed` is right to
about five minutes. The settings are in `export` as `claude`, and go with the account.

### `POST claude-settings`

Any of `areas` (only the ones sent change), `write`, `private`, `money`, `hide` (replaces the whole list: up to 100, `word` 2 to 60, `as` up to 40,
`kind` `client`, `person`, `project` or `other`; with no `as` one is made). A stand-in must be the only one of its name and must not hold a hidden
word: 422. Answer: the same as `GET`.

### `GET claude-preview`

Up to five of the person's own entries as Claude gets them, made by the connector's own code:
`{ ok, entries: [{ id, date, private, leftOut, changed, own: { text, project, tags }, seen: { text, project, tags } | null }] }`. `seen` is null when the entry is left out.

---

## Other tools

How it works and why: `docs/connector.md` ("How sign-in works"). For people who build something: `docs/integrations.md`. Everything here is off while the setting
`OAUTH_SECRET` is not there (`infra/create-oauth.sh`): the routes that make something answer 422, and `GET connections` says `on: false`.

### For the app's pages (the app's sign-in, as every route above)

**`POST consent-look`** with what the tool put in the address: `{ client_id, redirect_uri, response_type, scope?, state?, code_challenge, code_challenge_method, resource? }`.
Answer: `{ ok, client: { name, host, kind: "claude" | "app" | "other", known }, scopes: ["read", "write"] }`. `known` is true only for Claude. `host` is where the person is
sent back to (for a client document: where the document is; `localhost` for an app on this computer; `cursor` or `vscode` for those). No `scope` asks for both. A scope that names neither gives `read`.

**`POST consent-answer`** with the same fields and `allow` (true or false), and `scopes` if the person allows less than was asked. Answer: `{ ok, to }`, the address to send the browser to: with `code`,
`state` and `iss`, or `error=access_denied`. Anything wrong with the request is a 422 with a line and no `to`, in both routes: never send the person on by yourself then.

**`GET connections`** → `{ ok, on, connections: [{ id, name, kind, scopes, createdAt, lastUsedAt }], keys: [{ id, name, scopes, createdAt, lastUsedAt?, expiresAt?, end }],
apps: [{ clientId, name, redirectUris, createdAt, end }], limits: { keys, apps } }`. `end` is the last four characters of the secret. `lastUsedAt` is right to about an hour. A key that ran out stays in the list for a week.

| Route | Body | Answer |
| --- | --- | --- |
| `POST connection-remove` | `{ id }` | `{ ok }`. It stops at once |
| `POST key` | `{ name, scopes, days? }`, 1 to 3650 days, none for no end | `{ ok, key, secret }`. The secret is never given again |
| `POST key-remove` | `{ id }` | `{ ok }` |
| `POST dev-app` | `{ name, redirectUris }`, up to 8 addresses, none for an app that only reads its owner's data | `{ ok, app, secret }` |
| `POST dev-app-secret` | `{ clientId }` | `{ ok, secret }`. The old one stops at once |
| `POST dev-app-remove` | `{ clientId }` | `{ ok }`. Other people's connections to it end within the hour |

A day: 60 connections, 20 keys, 20 apps or secrets, 100 client documents looked at (429). At once: 40 connections, 10 keys, 5 apps (422).

### For the tools (no `x-fmw-token`, no `x-amz-content-sha256`)

- **`GET /.well-known/oauth-protected-resource`** (also with `/api/mcp` after it): RFC 9728, naming us.
- **`GET /.well-known/oauth-authorization-server`** (the same): RFC 8414. `openid-configuration` is not served.
- **`POST oauth/token`**, form-encoded: `authorization_code` (with `code_verifier`), `refresh_token`, `client_credentials`. Errors are those of RFC 6749: 400, 401 for `invalid_client`, 429 after 2,000 tokens a day.
- **`POST oauth/register`**, JSON (RFC 7591): 201. Nothing is stored and no secret is given.
- **`POST oauth/revoke`**, form-encoded (RFC 7009): 200, also for a token we never knew.
- **`v1/*`**: a few addresses, each another name for one of the connector's tools, run through the same gate, settings and daily count. The table is in `src/rest.mjs`,
  the public description at `GET v1/openapi.json`. The answer is the tool's data itself, or `{ error, message }`. `GET`, `POST`, `PATCH` and `DELETE`. No CORS headers, on purpose: a key does not belong in a browser.
