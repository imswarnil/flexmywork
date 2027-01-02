# Admin API: routes for the console

Everything is under `admin.flexmywork.com/api/<route>`. Each call carries the sign-in token in `x-fmw-token`.
`GET` takes query values, `POST` takes a JSON object. An answer has `ok: true`, or `ok: false` with `error`: one plain
sentence to show as it is. Codes: 200, 400 (wrong input), 401 (sign in again), 422 (not allowed now), 405, 500. Never 403 or 404.
Times are ISO strings in UTC, days are `yyyy-mm-dd`. `null` means "we do not know", never zero.

**Routes that are not listed here work as before**: `overview`, `newsletter`, `email`, `messages`, `message`,
`message-reply`, `message-preview`, `wall-remove`, `campaigns`, `campaign*`, `people-bulk`, `people-export`, `support*`, `signin-email*`,
`posts`, `post*`, `accounts`, `account-*`, `app-usage`, `health`, `activity`, `costs`, `search`.
The shared rows are described in [`../DATA.md`](../DATA.md).

## 1. Users: one list of everyone

### `GET people`
```
{ ok, people: [Person], topics: [id], segments: [id], tags: [every tag in use], saved: [Saved],
  accountsRead: true|false,     // false: the sign-in service did not answer, so account fields may be missing
  accountsMore: true|false }    // true: there are more accounts than we read (600)
```
`Person` (list and accounts in one row, joined by address, newest first):
```
{ email, name, initials,                       // name "" when we have none; initials are one or two capitals
  status: "active"|"unsubscribed"|"none",       // on the list, left it, or never joined it
  account: null|"invited"|"confirmed"|"disabled",
  accountId: null|"…",                          // the `id` for account-disable, -enable, -remove
  group: ""|"admin"|"owner", you: bool, locked: bool,   // locked: an owner, cannot be disabled or deleted
  plan: "free"|"premium", planBy: "dodo"|"owner"|"",   // dodo: they pay for it. owner: you gave it. "" when nobody wrote it down
  source, firstFrom, firstPage, country, region, device,   // "" when not known. country is two letters
  joined, accountAt, lastSeenAt, leftAt,        // ISO or null
  opens, entries,                               // numbers
  tags: [text], segments: [id], topics: [id],
  sent, lastSentAt, lastEmail,                  // emails we sent them
  cases, openCases,                             // numbers; both null when the messages could not be read
  note: bool,                                   // has a note in the guestbook
  ownerNote: bool,                              // you wrote a private note about them
  stage: "newsletter"|"invited"|"never"|"active"|"quiet"|"away"|"left"|"known",
  power: bool }
```
`stage`: `newsletter` on the list, no account. `invited` has an account, never signed in. `never` signed in or signed up, never opened
the app. `active` seen in the last 7 days, `quiet` 8 to 30 days ago, `away` longer. `left` unsubscribed, no account. `known` wrote to us only.
`power`: active, and opened the app on 8 or more of the last 30 days.

### `GET people-stats?days=7|14|30|90`
```
{ ok, days, accountsRead, premium: { paid, given, unknown },   // everyone on premium, by who gave it
  widgets: [{ id, label, n, change, filter }],
  by: { source: [{ id, name, n }], country: […], region: […], device: […], stage: […], plan: […] },   // most first
  perDay: [{ day, joined, accounts, left }],
  suggestions: [{ id, text, n, filter, do: "email"|"journey"|"invite"|"plan"|"look" }] }
```
Widget ids, in order: `total`, `list`, `accounts`, `active`, `inactive`, `never`, `premium`, `premiumIdle`, `power`, `new`, `left`.
`change` is a number (now less the period before) or `null` when it cannot be known. A person who was deleted is in neither number.
`filter` is always a `Filter`: apply it to the list you already have.
```
Filter { status?, stage?: [stage], plan?, account?: "any"|"none"|"invited"|"confirmed"|"disabled", source?, country?, region?, device?,
         tag?, segment?, topic?, power?: true, note?: true, cases?: "any"|"open", joinedWithin?: days, leftWithin?: days }
```
All parts must match. An empty filter is everyone.

### `POST people-saved { saved: [{ id?, name, ...Filter }] }` gives `{ ok, saved }`
As before, and it now also keeps `stage` (one id or a list), `plan`, `account`, `country`, `region`, `device`, `tag`, `power`. `note` stays `"yes"|"no"|""` here.

## 2. One person

### `POST person-read { email }`
```
{ ok, person: { ...Person fields except `note`,
    note: null | { message, gif, at }, score: null | { score, wpm, at, onBoard },     // as before
    billing: null | { plan, by: "dodo"|"owner", state, periodEnd: ISO|null, paid: bool },   // the plan as the app has it; paid: they pay and it still runs
    note_owner, headline, place, nameBy, agreedAt, welcomeAt, seenDays: [day], hasVisits: bool,
    chat: null | { status: "open"|"answered"|"closed", lastAt, count, unread } },   // the chat in the app; open it with support-thread { id: accountId }
  timeline: [{ at, kind, text, id?, detail? }],       // newest first, 120 at most
  visits: [{ id, visitor, at, site: "web"|"app", secs, country, region, device, from, steps: [{ at, type: "view"|"action", page, name, secs }] }],   // newest first, 30 at most
  cases: [Case], journeys: [{ id, name, state, step, at, dueAt }] }
```
`timeline.kind`: `joined`, `account`, `seen`, `email`, `case`, `caseClosed`, `note`, `score`, `journey`, `left`, `visit`. `id` opens the thing (a case, a journey).
Works for a person who only has an account. `visits` is empty for anyone who never allowed it.

### `POST person { email, status?, topics?, segments?, name?, plan?, tags?, note_owner? }` gives `{ ok }`, and with `plan` also `{ appTold: bool, note }`
Only the fields you send change. `name` "" forgets the name. `plan`: `free` or `premium`; the app is told too. `appTold: false` means only this list knows (no account yet, or payments are not set up): show `note`.
Taking premium from someone who pays for it is refused (422), and then nothing else in the same call is saved either. `tags`: the whole list, 20 of 24 characters at most.
`note_owner`: up to 2000 characters. `status: "active"` is refused (400) for a person who never joined the list themselves.
Someone who only has an account gets a row with `status: "none"`.

### `POST person-remove { email }` gives `{ ok, visitsRemoved, accountStays: bool }`
Deletes the row, their visits (`V#`) and their journey runs. Refused for yourself and for an owner. Their sign-in stays until you call `account-remove { id: accountId, confirm: email }`.
Cases stay: they are your record of the talk. `people-bulk` with `delete` does the same, and skips you and owners.

Invite, disable, enable, remove: `account-invite { email, again? }`, `account-disable { id }`, `account-enable { id }`, `account-remove { id, confirm }`, unchanged.

## 3. Write to one person

### `GET owner`, `POST owner { name, line }` gives `{ ok, owner: { name, line } }`
How the owner signs. Kept in the row `#owner`, never in this repository.

### `POST person-email { email, subject, body, look?, template?, test?, personal? }` gives `{ ok, at, left }`
`body` is the writer's Markdown. With `template` (an id), its theme is used, and its subject and body where yours are empty.
`look`: `letter` (plain, signed, the owner's name as the sender) or `designed` (our card with the logo). Without it, a newsletter template is designed and the rest are letters.
Fields filled in: `{name}`, `{first}`, `{me}` (the owner's first name; 422 when no name is saved yet). `test: true` sends it to you only and logs nothing. `left`: how many you can still send today (50 a day).
422 when: all email is stopped, the day's limit is reached, the person unsubscribed (send again with `personal: true` for a real one-to-one answer), or they asked us never to write.
It goes from admin@flexmywork.com, and answers come to that mailbox. The person's row keeps time and subject, and the words only when they are 600 characters or fewer.

### `POST person-email-preview { email, subject, body, template? }` gives `{ ok, subject, html, warning }`
`warning` is "" or the sentence that would stop the send.

## 4. Cases

`Case { id, number: n|null, ref: "#123", name, email, category, topic, message, source, status: "new"|"closed", priority: "low"|"normal"|"high",
createdAt, ageHours, hasAccount: bool, accountAtOpen: bool|null, answers: n, closedAt, closedBy: "reply"|"owner"|"", caseNote }`

An older message has no number: `ref` is then made of the end of its id, like `#a1b2`. An older one that was answered or done reads as `closed`.

### `GET cases?status=&category=&priority=&age=&q=`
`age`: `today`, `week` (1 to 7 days), `older`. `q` looks in name, number and words.
```
{ ok, cases: [Case], total,                       // newest first; high priority first among the new ones; 300 at most
  counts: { status: { new, closed }, category: { id: n }, priority: { low, normal, high }, age: { today, week, older } },   // category, priority and age count the new ones
  categories: [{ id, name }], avgHours: n|null }     // hours from asking to our first answer, last 90 days
```
### `POST case-read { id }`
`{ ok, case: { ...Case, replies: [{ at, subject, text }] }, person: Person|null, others: [Case], answers: [Answer], fields: ["name","first","number","date"] }`
### `POST case-reply { id, text, subject?, template? }` gives `{ ok, case, reply: { at, subject, text } }`
Sends the answer (Markdown) with what they wrote quoted under it and the case number in the subject, then closes the case. Fields in `{braces}` are filled in.
The words around the answer are the `reply` email under `templates`. `template` (kind `case`) uses its theme, and its words where they hold `{answer}`.
The same answer twice within two minutes is refused.
### `POST case-preview { id, text, subject?, template? }` gives `{ ok, subject, html }`
### `POST case-close { id }`, `case-reopen { id }`, `case-set { id, priority?, category?, caseNote? }` give `{ ok, case }`
### `GET answers`, `POST answers { answers: [{ id?, title, text }] }` give `{ ok, answers: [{ id, title, text }], fields }`
The whole list is saved, 50 at most, 80 and 4000 characters.

## 5. Analytics

### `GET signals?days=7|14|30|90`
```
{ ok, ready: bool, days, from, to,                   // ready false: nothing is recorded yet (or the table is not there)
  totals: { visits, views, actions }, before: { visits, views, actions },
  perDay: [{ day, visits, views, before }],            // before: visits on the same day of the period before
  sources, countries, regions, devices, pages, enters, exits, actions: [{ id, name, n, before }],   // most first, 50 at most
  hours: [24 numbers, UTC], steps: [{ from, to, n }] }    // 60 at most
```
`regions[].id` is `IN/Maharashtra`, `countries[].id` is `IN` and `name` is `India`.
### `GET signals-journeys?days=7|14|30|90`
`{ ok, ready, visits: [{ id, visitor, person: { email, name }|null, at, site, secs, country, region, device, from, steps: [Step] }], linkedOnly: bool }`
Only visitors who pressed Allow. `linkedOnly: true` says the list holds only visitors we could link to a person.
### `GET signals-funnel?days=`
`{ ok, ready, days, steps: [{ id: "visit"|"form"|"joined"|"account"|"opened", name, n: n|null, share: 0..1|null }] }`
`form` is left out when no such action was ever counted. `share` is out of the step before.

## 6. Templates and components

The built-in emails (`GET templates`, `POST template`, `template-preview`, `template-test`) work as before. `GET templates` also has:
```
{ …, custom: [Template], components: [Component], kinds: [{ id, name }], fonts: [{ id, name, css }], themeDefault: Theme,
  colours: [{ id, name, hex }], fields: [{ key, label, sample, kinds: [kind] }] }
Template { id, name, kind: "newsletter"|"case"|"journey"|"one-to-one"|"outreach", subject, preheader, heading, body, theme: Theme, archived, ready: bool, changed: bool, updatedAt }
Theme { accent: "#ff5a1f", background: "#f6f4ee", width: 660, font: "system", header: true, footer: true }
```
`ready: true`: one that comes with the console; it can be edited, and `template-remove` puts it back as it came.
`width` 480 to 720. `footer: false` leaves out the reason and address line; the unsubscribe link is always kept.

- `POST template-save { id?, name, kind, subject, preheader, heading, body, theme }` gives `{ ok, template }`
- `POST template-copy { id, name? }` gives `{ ok, template }`. `id` may be a built-in email (`welcome`, `update`, `reply`).
- `POST template-archive { id, on }` gives `{ ok, template }`
- `POST template-remove { id }` gives `{ ok }`. 422 with `usedIn: [journey name]` while a journey sends it.
- `POST template-look { id }` or `{ template: {…fields, unsaved} }` gives `{ ok, subject, html }`
- `POST template-try` takes the same and sends it to you.

`Component { id, name, kind: "title"|"picture"|"text"|"button"|"video"|"mix", body, updatedAt }`: a saved piece of Markdown. Putting it in copies its words.
- `GET components` gives `{ ok, components }`; `POST component-save { id?, name, kind, body }` gives `{ ok, component }`; `POST component-remove { id }`; `POST component-look { body }` gives `{ ok, html }` (a full page for a frame).

A newsletter may carry `theme` too (`campaign`, `campaign-preview`).

### Blocks in Markdown, for emails and posts
All blocks from before stay. A new block starts with `:::word` on its own line and ends with `:::` on its own line. Words after the first one are choices, in any order.
A reader that does not know a block shows its lines as plain text. A block that is never closed is plain text too. Blocks do not go inside blocks.
Colours: `ink`, `accent`, `teal`, `sun`, `paper`, `plain`. Align: `left`, `center`, `right`.

```
:::title accent center           a title band. First line: the big words. Other lines: smaller, under it. Default: ink left
It is open
The first version is live
:::

![what it shows](https://flexmywork.com/media/a.png#wide)      #wide: to the edges of the card (site: fig-wide). #full: the whole width (site: fig-full; same as wide in an email)
*The line under it*

[![what it shows](https://flexmywork.com/media/a.png)](https://example.com)      a picture that is a link; the caption goes on the next line as above

:::video                         line 1: a YouTube address. Then, in any order: a cover picture of ours, and a title
https://www.youtube.com/watch?v=aqz-KE-bpKQ
![cover](https://flexmywork.com/media/cover.png)
How a work log looks
:::

:::cols                          two columns; --- alone on a line parts them. Each side: text, headings, lists, pictures, buttons
## Left
Words
---
## Right
Words
:::

:::card paper                    a card. Inside: the same as in a column. Default: plain (white with a line)
### One line a day
Words, and **bold** ones.
:::

:::button accent left            one line, a link. Default: ink center. Colours: all but plain; plain is a button with a line round it
[Open Flexmywork](https://flexmywork.com)
:::

:::space large                   empty space: small (12), medium (28), large (56). Nothing inside
:::

:::social center                 one link a line, shown as words in a row, 8 at most
[LinkedIn](https://www.linkedin.com/company/example)
[YouTube](https://www.youtube.com/@example)
:::
```
The older one-line forms still work: `> **Note:** words`, `[**Words**](address)`, `[Title](address)`.
On the site (`mdPage`): `fig-wide`, `fig-full` (on `figure`), `callout`, `btn` (on the `a`; its row is `p.cta`), `video`, `cols` (two `div`), `card`, `title-band`, `space`, `social`. Colours and align are extra class names: `is-accent`, `to-left`.
A video on the site is `<figure class="video" data-video="ID" data-title="…"><a href="https://www.youtube-nocookie.com/embed/ID">…</a></figure>`: nothing is asked from YouTube until it is pressed. The site's script swaps the link for a frame; without a script the link opens the player.

## 7. Email journeys

```
Journey { id, name, on, kind: "marketing"|"service", topic, trigger: { type, days?, label? }, conditions: { match: "all"|"any", list: [Condition] },
          steps: [Step], includeExisting: bool, startedAt, ready: bool, updatedAt,
          counts: { entered, going, finished, stopped, sent, steps: { [stepId]: n } } }
Condition { field, op: "is"|"not"|"over"|"under", value }
Step { id, type: "wait", days?, hours? } | { id, type: "send", template } | { id, type: "label", do: "add"|"remove", label } | { id, type: "stopif", field, op, value }
```
Trigger types: `joined`, `account`, `never` (`days`), `away` (`days`), `caseClosed`, `notePinned`, `label` (`label`: a tag or a label id).
Condition fields: `status`, `plan`, `country`, `source`, `tag`, `label`, `topic`, `account` (`yes`|`no`): `is`/`not`. `daysSinceJoined`, `daysSinceSeen`, `daysSinceAccount`, `opens`, `entries`: `over`/`under` a number.

- `GET journeys` gives `{ ok, journeys: [Journey], triggers: [{ id, name, needs: ""|"days"|"label" }], fields: [{ id, name, kind: "choice"|"text"|"number", choices? }], timer: { lastAt: ISO|null, sent, note }, limits: { perRun: 40, perPersonDays: 1, steps: 20 }, emailStopped }`
- `POST journey-save { id?, name, kind, topic, trigger, conditions, steps }` gives `{ ok, journey }`. A new one is off. Steps without an `id` get one; keep the ids you were given.
- `POST journey-switch { id, on, includeExisting? }` gives `{ ok, journey, waiting }`. `waiting`: people it takes in now (0 unless `includeExisting: true`). A journey with no steps, or whose template is gone, cannot be turned on (422).
- `POST journey-copy { id }`, `POST journey-remove { id }` (only while it is off; 422 otherwise; a `ready` one goes back as it came).
- `POST journey-try { id }` or `{ journey }`, and optional `email`. Sends and saves nothing.
  `{ ok, match: n, sample: [{ email, name }], person: null | { email, enters: bool, why: [text], steps: [{ id, type, at, text, would: bool }] } }`
- `POST journey-runs { id }` gives `{ ok, runs: [{ email, name, state: "going"|"done"|"stopped", step, at, dueAt, why }] }`, 100 at most.

The rules, which cannot be changed from the console: one run per person per journey, ever. Each step sends once per person. One journey email per person in 24 hours, over all journeys.
40 sends in a run of 15 minutes. `marketing` goes only to people with status `active` who chose the journey's topic. `service` never goes to anyone who unsubscribed. Every one has an unsubscribe link.
While a journey, or the main email switch, is off, nothing is sent and nobody moves on.
The answer of `GET email` still has its own `journeys` list: those are the fixed emails, not these.

## 8. Roadmap and changelog

`GET content`: as before, and each card may have `status` (`idea`, `planned`, `building`, `testing`, `done`), `priority`, `start`, `due`, `tags`, `cover`, `video`, `details`, `x`, `y`, `public` (bool), `doneAt`, `logId`. Each changelog entry may have `cover`, `video`, `fromCard`. Done and private cards are in the list too, for the console only.
- `POST content`: as before. A card that leaves out a new field keeps the one it had. A card sent with `status: "done"` is handled like `card-done`.
- A changelog entry is a release (services/DATA.md, section 4): it is made first, and `items` are put in it. `POST card` takes `releaseId` to put a card in a release, or `""` to take it out.
- `POST card { id?, title, …any card field }` saves one card and gives `{ ok, card, board }`. `POST card-remove { id }` gives `{ ok, board }`.
- `POST card-done { id }` gives `{ ok, card, entry, made: bool, board }`. The card leaves the public roadmap. In no release yet, it joins the planned release with the earliest date (`made: true`); with none planned, `entry` is null.
- `POST card-undo { id }` gives `{ ok, card, entry, board }`. The card keeps its place in the release, hidden from the site until it is done again.
- `POST cards-place { places: [{ id, x, y }] }` gives `{ ok, placed }`.
- `GET calendar?from=&to=` (days, 370 apart at most; the month around today when left out) gives `{ ok, from, to, items: [{ date, kind: "start"|"due"|"done"|"changelog"|"post"|"newsletter", id, title, section, status }] }`

`state` (`later`, `planned`, `building`) stays the column: later, next, now.

## 9. Blog
`GET posts` and `POST post`: `rebuild` is `{ ready, auto: true, everyMinutes: 30, nextAt, expectedBy, lastAt, note }`. `ready` says only whether a rebuild can be asked for at once. Without it the site looks by itself every half hour. Show `note`; never "not set up".
`POST site-rebuild` without a token gives 200 `{ ok, asked: false, rebuild }`. With one: `asked: true`.

## 10. Library (`media`)
`GET media` gives `{ ok, files: [{ url, name, bytes, at, alt, usedIn, kind: "picture"|"film", folder, tags }], videos: [{ id, url, embed, thumb, title, folder, tags, at, usedIn }], folders: [text], tags: [text], more, limits: { bytes: 4194304, types: ["image/png","image/jpeg","image/webp","image/gif","video/mp4"] } }`
- `POST upload { name, type, data, folder?, tags? }` gives `{ ok, url }`. 4 MB at most, for every type. A longer film goes on YouTube.
- `POST media-set { url, folder?, tags? }`; `POST media-video { url, title?, folder?, tags? }` gives `{ ok, video }` (the same address again changes it); `POST media-video-remove { id }`. `media-alt` and `media-remove` as before.

## 11. Outreach (leads)
```
Lead { id, name, found, link, email, why, stage, nextStep, nextAt: day|null, notes, history: [{ at, what, text? }], createdAt, updatedAt, isUser: bool, due: bool }
```
Stages: `found`, `contacted`, `replied`, `trying`, `customer`, `notnow`, `dnc` (do not contact).
- `GET leads` gives `{ ok, leads: [Lead], stages: [{ id, name, n }], todo: [{ id, text }], templates: [{ id, name }] }`
- `POST lead { id?, name, found?, link?, email?, why?, stage?, nextStep?, nextAt?, notes? }` gives `{ ok, lead }`. 422 with `duplicate: { kind: "user"|"lead", id }` when we know them already, and 422 when they asked not to be contacted.
- `POST lead-draft { id, template?, subject?, body? }` gives `{ ok, subject, text, mailto: "mailto:…"|"" }`. Fields: `{name}`, `{first}`, `{why}`, `{found}`. **We never send it.** You copy it into your own mailbox or LinkedIn.
- `POST lead-mark { id, how: "email"|"linkedin"|"other" }` notes that you wrote, moves `found` to `contacted`, gives `{ ok, lead }`.
- `POST lead-note { id, text }` adds to the history. `POST lead-remove { id }`.

`dnc` is for good: the stage cannot change again, and the address and link are remembered in scrambled form even after the lead is deleted. A person on the list with that address is unsubscribed.

## 12. Search: `POST find { q }`
`{ ok, results: [{ kind, title, detail, section, id }], filters: [{ key, value }], unknown: [text] }`, best first, 40 at most, 8 of a kind.
Kinds: `user`, `case`, `chat`, `post`, `newsletter`, `template`, `journey`, `roadmap`, `changelog`, `lead`, `media`, `note`, `help`. `section` is one of `users`, `cases`, `support`, `blog`, `newsletter`, `templates`, `journeys`, `roadmap`, `changelog`, `outreach`, `pictures`, `guestbook`, or for `help` the page it opens.
Every word must be found; one wrong letter is forgiven in a word of four or more. Filters: `is:` (`premium`, `free`, `active`, `quiet`, `away`, `never`, `invited`, `newsletter`, `left`, `power`, `draft`, `published`, `on`, `off`), `country:IN`, `case:open|closed|high`, `tag:`, `label:`, `source:`, `lead:<stage>`, `in:<kind>`. A filter alone is enough. `search` stays as it was until nothing calls it.

## 13. Support inbox and guestbook
- `GET support`: each thread also has `name` ("" when we know none) and `lastText`, the first 120 characters of the last message from either side. `lastText` is "" when it was not looked up (only the 60 newest threads are).
- `GET wall`: each note is `{ id, message, gif?, createdAt, email, name }`: who wrote it, for this console only. `id` is what `wall-remove` takes. The public `GET /wall` of the site has no address and does not change.

## 14. Usage
`GET usage`: `functions` now has the app's function too, and `tables` the support and visits tables. A table that is not there yet is left out.

## 15. Projects for the board
- `GET projects` gives `{ ok, ready, week, ends, rate, projects: [{ id, state, shown, card, next, reason, sentAt, decidedAt, email, name, cents, place }], boosts: [{ id, project, name, cents, at, test, week }] }`. `card` stands on the board, `next` waits. `boosts`: this week and last. `ready` is false while there is no table.
- `POST project-decide { id, sentAt, do: approve | refuse | hide, reason }` gives `{ ok }`. `sentAt` is the version that was looked at; when the person changed it meanwhile the answer is 422. Refusing and hiding need a reason, which the person reads. Money is given back by hand (`docs/payments.md`, "Boosts").
- `GET overview`: `needs.projects` is how many wait.

## 16. Planning (planning.mjs)
```
Issue { id, key: "FMW-12", title, type: epic|feature|request|bug|task, status: inbox|ready|doing|review|done, priority: urgent|high|normal|low, epic: id|"", area, size: s|m|l|"", polish: bool,
        details, from, checks: [{ text, done }], notes: [{ at, what, text? }], rank, createdAt, updatedAt, doneAt }
```
The owner's own list of what to build, mend and polish. Nothing of it is public. `node scripts/plan.mjs` lists the same cards on a maintainer's machine.
- `GET planning` gives `{ ok, issues: [Issue], types, statuses, priorities, areas, sizes }`, each list `[{ id, name }]`, the cards in the order of the board.
- `POST issue { id?, title, …any field }` gives `{ ok, issue }`. A field that is left out keeps what it had. An epic stands on its own, and stays an epic while it has cards (422).
- `POST issues-add { text, type?, priority?, epic? }`: each line becomes a card in the inbox, 50 at a time. Gives `{ ok, issues }`.
- `POST issue-move { id, status | priority, before? }` puts a card in a column, above the card `before` or at the end. `POST issue-note { id, text }`.
- `POST issue-remove { id }` gives `{ ok, loose }`: how many cards of a deleted epic now stand without one.
