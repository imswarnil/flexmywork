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
| 422 | Refused: a field failed its check, a limit was reached, or a feature is not switched on | Show the line |
| 429 | Too many of one thing today (GIF searches, links, searches) | Show the line; it says when to come back |
| 500 | Our fault | "That did not work. Try again." |

Never 403 or 404 (CloudFront turns those into a page).

- **Ids** are made by the server. Entries, companies, projects and jobs: `20261225T101500123Z-1a2b3c4d5e6f`
  (the time it was made, then random), so they sort by time. A skill's id is 16 hex characters made from its name.
- **Text** is trimmed, unseen characters are dropped, and anything that holds a real key (AWS, Stripe, GitHub,
  Slack, a private key block, a signed token, a long mixed run) is refused with 422 and
  `"This looks like it holds a key or a password. Take it out and save again."`. That check runs on every free
  text field of every route below.
- A field the API does not name is ignored, never stored.
- A request body may be 16 KB; `job` may be 64 KB and `resume` 200 KB.

## Limits (all in `src/limits.mjs`)

| What | Limit | Answer when reached |
| --- | --- | --- |
| New entries a day | 100 | 422 |
| GIF searches a day | 20 | 429 |
| Pages fetched by link a day | 20 | 429 |
| Searches of the log a day | 200 | 429 |
| Embeddings a day (entries saved, edits, searches, reindex) | 300 | never an error: the entry is saved and filled in later, search falls back to words |
| Companies / projects / skills / saved jobs | 50 / 200 / 200 / 100 | 422 `"You can keep up to 50 here. Remove one first."` |
| Entry text | 2000 characters | 422 |
| Resume text | 60 000 characters | 422 |

Days are UTC. Counters are rows in the person's own space that delete themselves. A call that is refused is
not counted, except a GIF search that GIPHY itself failed.

---

## Profile

### `GET me`
```json
{ "ok": true, "name": "", "headline": "", "place": "", "about": "", "targetRole": "", "links": [],
  "counts": { "entries": 12, "today": 2, "perDay": 100 } }
```

### `POST me`
Body: any of `name` (80), `headline` (160), `place` (80), `about` (1000, new lines kept), `targetRole` (120),
`links` (up to 8, each up to 300). A field not sent is left alone; `""` or `[]` empties it.
Answer: `{ ok, name, headline, place, about, targetRole, links }`. Nothing to save: 400.

### `GET export`
Everything the person has, as one object. No vectors, no keys.
```json
{ "ok": true, "exportedAt": "2026-12-25T10:00:00.000Z",
  "profile": { "name": "", "headline": "", "place": "", "about": "", "targetRole": "", "links": [] },
  "entries": [Entry], "companies": [Company], "projects": [Project], "skills": [Skill],
  "jobs": [Job with text], "resume": { "name": "", "text": "", "savedAt": "" } | null,
  "next": null }
```
If the log is very large the answer stops near 4 MB of entries and `next` is an entry id: call
`GET export?before=<next>` for the rest. Those later answers hold `entries` and `next` only.
The export is the person's own copy, so confidential company names are in it as they typed them.

### `POST account-remove`
Body: `{ "confirm": "delete my account" }` exactly; anything else is 422.
Deletes every row of this person: profile, entries, companies, projects, skills, jobs, resume, counters.
Answer: `{ ok: true, done: true, next: "sign-out" }`. With a very large log one call may run out of time and
answer `{ ok: true, done: false, next: "again" }`: call it again until `done` is true, then sign out and
clear what the app keeps on the device.
It does **not** remove the sign-in itself (the function has no right to). For now the owner removes the
sign-in from the admin console; until then the person could sign in again to an empty space.

---

## Entries

```ts
type Entry = {
  id: string; date: string /* yyyy-mm-dd */; text: string; kind: "shipped" | "learned" | "helped";
  tags: string[]; links: string[]; project?: string /* free text */; projectId?: string; skills: string[];
  gif?: string; private: boolean; source: "app" | "claude"; createdAt: string; updatedAt: string;
};
```

### `GET entries?before=<id>`
Newest first, 50 at a time. `{ ok, entries: Entry[], next: "<id>" | null }`; pass `next` as `before`.

### `POST entry`
No `id`: a new entry. With `id`: change only the fields sent.

| Field | Rule |
| --- | --- |
| `text` | needed for a new entry; up to 2000 characters |
| `kind` | `shipped` (default), `learned`, `helped` |
| `tags` | up to 10; letters, numbers, `_` and `-`; lower-cased; a leading `#` is dropped |
| `links` or `link` | up to 5, each up to 300 |
| `project` | free text, up to 80; `""` takes it off |
| `projectId` | the id of one of the person's projects; `""` takes it off. An id that is not theirs: 422 `"That project is no longer here."` |
| `skills` | names, up to 10, each up to 40 |
| `gif` | one GIF: a GIPHY or Tenor file address, or a GIPHY page link (as `gifs` below returns). Anything else: 422. `""` takes it off |
| `date` | `yyyy-mm-dd`, from 1950 to tomorrow; default today (UTC) |
| `private` | `true` keeps it out of search by meaning, the connector and resumes |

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
  place: string; confidential: boolean; alias: string; createdAt: string; updatedAt: string };
type Project = { id: string; name: string; companyId?: string /* none: a side project */; about: string;
  links: string[]; tech: string[]; createdAt: string; updatedAt: string };
type Skill = { id: string; name: string; level?: "beginner" | "intermediate" | "advanced" | "expert";
  wantToLearn: boolean; createdAt: string; updatedAt: string };
```

### `GET companies` → `{ ok, companies: Company[] }` (latest start first)
### `POST company`
No `id`: new (`name` needed). With `id`: change what was sent. `name` (100), `industry` (80), `role` (100),
`start`, `end` (`yyyy-mm` or `yyyy`, since a resume often gives only the year; end not before start when both are sent), `place` (80), `confidential` (yes or no),
`alias` (120): the words used in place of the name when the company is confidential, for example
"a global IT services firm". A confidential company with no alias is shown as "a confidential company".
Answer `{ ok, company }`. Unknown `id`: 400 `"That company is no longer here."`.

### `POST company-remove`
`{ id }` → `{ ok: true, projects: <how many projects were kept> }`. **No entry is deleted.** The company's
projects are kept and become side projects (their `companyId` is taken off), so entries keep pointing at them.

### `GET projects` → `{ ok, projects: Project[] }` (by name)
### `POST project`
`name` (100, needed when new), `companyId` (one of the person's companies; `""` makes it a side project; an id
that is not theirs: 422 `"That company is no longer here."`), `about` (500), `links` (up to 5), `tech` (up to 20
names, each up to 40). Answer `{ ok, project }`. Unknown `id`: 400 `"That project is no longer here."`.

### `POST project-remove`
`{ id }` → `{ ok: true }`. **No entry is deleted.** Entries that pointed at it keep their `projectId`, which now
names nothing: show such an entry as having no project (look the id up in `projects`; not found means none).
The free-text `project` on an entry is never touched.

### `GET skills` → `{ ok, skills: Skill[] }` (by name)
### `POST skill`
`{ name (40), level?, wantToLearn? }`. A skill is known by its name, whatever the capitals: sending a name that
exists changes that skill. `level: ""` takes the level off. Answer `{ ok, skill }`.
### `POST skill-remove`
`{ id }` → `{ ok: true }`.

**Confidential companies and private entries**, as `docs/architecture.md` says: an entry that is private, or
whose project belongs to a confidential company, is never sent to the embedding model. The name of a
confidential company, and the names of its projects, are replaced (by the alias, and by "a project at
<alias>") in any text sent to the embedding model and in everything the Claude connector returns.

---

## Jobs

```ts
type Job = { id: string; title: string; company: string; place: string; url: string; requirements: string[];
  status: "saved" | "applied" | "interview" | "offer" | "closed"; notes: string;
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
`saved`), `notes` (2000). Answer `{ ok, job }`. Unknown `id`: 400 `"That job is no longer here."`.
### `POST job-remove`
`{ id }` → `{ ok: true }`.

---

## Resume

The app reads the PDF or DOCX in the browser and sends **text only**.

### `POST resume`
`{ name, text }`: `name` is the file's name (120), `text` up to 60 000 characters. Saves it (one per person; a
new one replaces the old) and answers `{ ok, resume: { name, savedAt, chars }, parsed }`.

```ts
type Parsed = {
  name: string; summary: string;
  experience: { title: string; company: string; place: string; start: string; end: string; current: boolean; bullets: string[] }[];
  education: { school: string; degree: string; start: string; end: string; lines: string[] }[];
  skills: string[];
  other: { heading: string; lines: string[] }[];
};
```
`start` and `end` are `yyyy-mm`, `yyyy` or `""`. Parsing uses headings and date patterns, no AI: it is a
best effort for the person to correct, and any part may be empty.

### `GET resume` → `{ ok, resume: { name, text, savedAt } | null, parsed: Parsed | null }`
### `POST resume-apply`
`{ companies: [{ name, role?, start?, end?, place?, industry? }], skills: ["Python", ...] }`: what the person
ticked. Up to 20 companies and 100 skills a call. Creates each one that is not already there (a company is
"already there" when name, role and start match; a skill when its name matches).
Answer `{ ok, companies: Company[], skills: Skill[], skipped: <n> }` (the ones made).

---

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
It looks through the newest 3000 entries. 200 searches a person a day, then 429.

### `POST reindex`
`{}` → `{ ok, filled, cleared, left }`. Fills up to 25 entries (or as many as fit in 8 seconds) that have no embedding yet (saved while Bedrock
was off or failing), and takes the embedding off entries that should not have one (made private, or their
company made confidential, since). `left` is how many still wait: call again while it is above 0 and `filled`
is above 0. `filled: 0` with `left` above 0 means embeddings are not working now; stop and try another day.

---

## Feature usage

Nothing to call. Each successful call writes one CloudWatch metric line (namespace `Flexmywork/App`, metric
`Calls`, dimension `Route`, for example `GET me`, `POST entry`, `mcp add_entry`) and, on a person's first call of
a UTC day, one `ActivePeople` count. No ids and no text.

---

## The Claude connector (MCP)

`POST https://app.flexmywork.com/api/mcp`: a remote MCP server, Streamable HTTP, stateless, JSON answers (no
event stream; `GET` answers 405). Methods: `initialize`, `ping`, `tools/list`, `tools/call`, and notifications
(answered 202). Protocol versions 2025-11-25, 2025-06-18, 2025-03-26 and 2024-11-05; an unknown one is
answered with the newest. Batches are refused.

- **Sign-in:** `Authorization: Bearer <token>`, an access token or ID token from the user pool made for the
  connector's own client id (the function's `CONNECTOR_CLIENT` setting). Unset: every call is 401. The app's own
  token is not accepted here, and a connector token is not accepted by the app routes.
- **401** carries `WWW-Authenticate: Bearer resource_metadata="https://app.flexmywork.com/.well-known/oauth-protected-resource/api/mcp"`.
- **`GET /.well-known/oauth-protected-resource/api/mcp`** (also answered at `/.well-known/oauth-protected-resource`
  and `/api/.well-known/oauth-protected-resource`): RFC 9728 metadata, naming the user pool as the authorization server.
- The connector's token must be made for the connector's client: an access token (`client_id`) or an ID token
  (`aud`), signed by the pool, not expired. Scope `openid` is enough; there are no read-only and read-write
  scopes yet.
- **Paths CloudFront must route.** Only `/api/*` reaches the function today, through an origin that signs
  requests: that replaces `Authorization` and needs a body hash Claude does not send. So the connector needs
  its own origin without signing, and these paths, ahead of `/api/*`: `/api/mcp` and
  `/.well-known/oauth-protected-resource*`. `infra/create-connector.sh` does this (see `docs/connector.md`): a
  second function with the same code, set to serve these paths only, reached only through CloudFront.

Tools (each runs as the signed-in person through the same code, limits and key check as the routes above;
private entries are left out and confidential names replaced before anything is returned):

| Tool | Arguments | Does |
| --- | --- | --- |
| `add_entry` | `text`, `kind?`, `tags?`, `project?`, `date?` | Adds an entry (`source: "claude"`). `project` is a name: one of the person's projects if it matches, else kept as free text |
| `search_log` | `q?`, `kind?`, `tag?`, `project?`, `from?`, `to?`, `limit?` | The best-matching entries |
| `list_entries` | `before?`, `limit?` (up to 50, default 20) | Recent entries, newest first, with the next `before`. A page may hold fewer than `limit`: private ones are left out after reading |
| `get_profile` | none | Name, headline, target role, companies, projects, skills, counts |

A tool result is short text. A refusal (a limit, a key in the text) is a result with `isError: true` and the
same plain line the app would show.
