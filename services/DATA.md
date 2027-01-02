# People, signals and cases: the shared shapes

Three functions write about people: the public API (`services/api`), the app API (`services/app`) and the
admin API (`services/admin`). This page is the one place their shared rows are described.

## 1. One row per person: `flexmywork-newsletter`, key `email`
This is the master table of everyone: list, accounts, guestbook, contact. There is no second one.
Rows whose key starts with `#` are not people. Every field below is optional except `status`; old rows stay valid.

| Field | Written by | Meaning |
|---|---|---|
| `status` | all | `active` (gets newsletters), `unsubscribed`, or `none` (known to us, never joined the list). **Only `active` may ever be sent a newsletter or a marketing journey** |
| `topics`, `segments`, `token`, `source`, `consentAt`, `createdAt`, `updatedAt`, `welcomeSentAt`, `lastSentAt`, `lastEmail`, `sentCount`, `unsubscribedAt`, note and score fields | public, admin | as before |
| `name` | public (contact form), app (profile), admin | the app's value wins over the form's; what the owner typed wins over both (`nameBy`: `form`, `app`, `owner`) |
| `accountId` | app | the sign-in id. Present means the person has an account and has signed in |
| `plan`, `planBy` | admin, billing | `free` (default), `plus` or `premium` (Pro), and who said so: `owner` (given) or `dodo` (paid). A copy for the console: the truth is section 6 |
| `accountAt`, `lastSeenAt` | app | first and latest time the app was opened signed in |
| `seenDays` | app | set of `yyyy-mm-dd`, the last 60 kept |
| `opens`, `entries` | app | numbers only: days opened, entries saved. Never what was written |
| `headline`, `place` | app | from the profile, only what the person typed there |
| `visitors` | public, app | set of up to 5 visitor ids (section 2) linked to this person |
| `country`, `region`, `device` | public, app | the latest known: two-letter country, region name, `phone`, `tablet` or `computer` |
| `firstFrom`, `firstPage` | public | the source name and page of the first visit we know of |
| `tags` | admin | set of free labels typed by the owner, up to 20 of 24 characters |
| `note_owner` | admin | the owner's private note about the person |
| `caseCount`, `lastCaseAt` | public | contact cases opened |
| `labelAt` | admin | map of label to when it was put on; a journey may start from it |
| `mails` | admin | the letters the owner wrote to this one person |
| `journeyMailAt` | admin | the latest journey email, so journeys never crowd one person |

A row made by a contact case or by the app for someone new has `status: "none"`, `createdAt`, `source`
(`contact` or `app`) and no `token`. When that person later joins the list, `subscribe` must turn the row into
a full list row (token, topics, consent, welcome email) and keep everything else. `none` never becomes `active`
in any other way.

## 2. Signals: `flexmywork-signals`, keys `pk` and `sk`, `expiresAt` as time to live
**Counts, for every visit, about nobody.** `pk: DAY#<yyyy-mm-dd>`, `sk: <kind>#<value>`, `n`. Kept 400 days.
Kinds: `visit#all`, `view#<page>`, `from#<source>`, `country#<XX>`, `region#<XX>/<name>`, `device#<kind>`,
`hour#<00-23>` (UTC), `action#<name>`, `enter#<page>`, `exit#<page>`, `step#<page>><page>` (one page to the next).
At most 400 different values a day; past that they go to `<kind>#other` (`CAP#<date>` counts them, two days). An unknown country is `ZZ`.

**Journeys, only after the visitor pressed Allow to the question that says so.** `pk: V#<vid>`,
`sk: <iso time>#<4 hex>`, `type` (`view` or `action`), `page`, `name` (of an action), `site` (`web` or `app`),
`secs` (time on the page), `visit` (id of one visit). Kept 90 days. Also `pk: V#<vid>`, `sk: ABOUT`:
`firstAt`, `lastAt`, `visits`, `country`, `region`, `device`, `from`, `email` (once linked), and `dayAt`, `dayN` (how much it sent today, a limit).
`vid` is random, 22 characters of `[A-Za-z0-9_-]`, made in the browser after Allow and removed on No.

**Linking.** When someone with a `vid` joins the list, sends the contact form, pins a note (public API) or opens the
app signed in (app API), the id is added to `visitors` on their row and `email` to `ABOUT`.
Pressing No later, or deletion of the person, deletes the linked `V#` rows.
Never kept anywhere: network addresses, full referrers, user agents, typed text, page query strings.
Names of actions are a fixed list in `services/api/src/signals.mjs`; anything else is dropped.

## 3. Cases: `flexmywork-contact` (the contact form)
A message is a case. Existing fields stay; new ones, all optional:
`number` (short, counting up, shown as `#123`), `status` (`new`, `closed`; old `done` reads as `closed`),
`priority` (`high` when the email has an `accountId` or the topic is `privacy` or `bug` from an account; else `normal`; the owner may set
`low`, `normal`, `high`), `category` (the form's topic, the owner may change it), `accountAtOpen` (true or false),
`replies` (list of `{ at, subject, text }`), `closedAt`, `closedBy` (`reply` or `owner`), `caseNote`.
One answer from the console closes the case. It goes from `admin@flexmywork.com`; the talk goes on in the mailbox.
In-app support stays a one-to-one chat in `flexmywork-support`. That table also holds one row per account the team switched off
(`USER#<sub>` / `SHUT`): the app API reads it, so no connection or key of that person works.

## 4. Roadmap and changelog: the `#content` row, `board`
A roadmap card may also have: `status` (`idea`, `planned`, `building`, `testing`, `done`), `priority` (`low`, `normal`, `high`),
`start` and `due` (dates), `tags`, `cover` (picture address), `video` (YouTube address), `details` (Markdown), `x`, `y` (canvas place),
`doneAt`, `logId` (the release it is in). The columns stay `now`, `next`, `later`; a card marked `done` leaves the public roadmap.
**The changelog is a list of releases**: `title`, `date`, `version`, `body`, `cover`, `status` (`draft` means planned) and `items`. An item has `title`,
`note`, `tag` (`new`, `improved`, `fixed`), `cover`, `video`, and `card` when it came from the roadmap; it follows that card until the owner writes over it
(`own`). A video belongs to an item, never to a release. A card is in one release at most. The public sees a published release, and in it only items
that are done. The public API passes these through; `x`, `y` and `priority` are never public. The full cards are in `cards` on the same row,
published releases in full in `releases`, planned ones in `drafts`; `board` holds only what the public may see. Folders, tags and videos of the Library are on `#admin#media` (`meta`, `videos`).

## 5. Email journeys
`#journey#<id>` rows: `name`, `on` (false when made), `trigger`, `conditions`, `steps`. `#run#<journey>#<email>` rows: where one person is.
`#journeys` holds the ids that are on and when the timer last looked. Kept and run by the admin function on a timer. Nothing is ever sent while a journey, or the main email switch, is off.

Also in this table, never people: `#issue#<number>` (a card of the owner's planning board; `#issues` holds the next number), `#lead#<id>` (someone the owner wants to reach), `#dnc#<hash>` (never contact, kept as a scramble),
`#sent#<day>` (how many letters to one person went out today), `#owner` (the name and line the owner signs letters with).

## 6. Plans and payments: `flexmywork-billing`, keys `pk` and `sk`, `expiresAt` as time to live
Encrypted, with point-in-time recovery and delete protection. Written by the billing function (`services/billing`) and, for one
row, by the admin API. The app API may only get the PLAN row, as that one person. No card data is ever sent to us, so none is here.

**`USER#<account>` / `PLAN`: the plan.** No row means the free plan. `planOf` in `services/app/src/plan-limits.mjs` is the one
place that says what a row means today; use it, do not read the fields by hand.

| Field | Written by | Meaning |
|---|---|---|
| `plan` | billing, admin | `plus`, `premium` (this is Pro: it was the only paid plan at first) or `free` |
| `by` | billing, admin | `dodo` (paid for) or `owner` (given in the console) |
| `state` | billing, admin | from billing: `active`, `cancelling` (runs to `periodEnd`, will not renew), `late` (a renewal failed, a few days of grace), `cancelled`, `expired`, `paused`, `failed`, `refunded`, `disputed`, `none`. From admin: `active` or `ended`. `paused`, `failed`, `refunded`, `disputed` and `none` always come with `plan: "free"` |
| `periodEnd` | billing | ISO time: renews on, or ends on. A given plan has none, or the day it ends |
| `until` | billing | ISO time the plan counts until if we hear nothing more: `periodEnd` and the grace. Only read when `by` is `dodo` |
| `period` | billing | `monthly` or `yearly` |
| `next` | billing | `{ plan, period, at }`: a smaller plan, or the other way to pay, that starts when the paid time ends |
| `live`, `renews` | billing | there is a subscription at Dodo that has not ended; it will charge again |
| `env` | billing | `test_mode` or `live_mode`. A row paid with a test card never counts once we are live |
| `customerId`, `subscriptionId`, `email` | billing | ids at Dodo, and the row to copy the plan to in `flexmywork-newsletter`. Never logged or shown |
| `updatedAt`, `rev` | both, billing | billing writes only if neither changed since it read the row, so the console and a webhook never undo each other |

Who wins: a subscription that counts now takes the place of a given plan. News about an old or ended subscription never touches a given plan.

**`USER#<account>` / `SUB#<subscription id>`**: what we last heard of one subscription (Dodo's `status`, `paidUntil`, `heldAt`, `eventAt`, the
newest payment's id, a refund or dispute that stopped it). The PLAN row is worked out again from all of them each time.
**`USER#<account>` / `ASKED`**: the person opened a checkout with us, and which one is open. 60 days. **`COUNT#<day>`**: tries today. 2 days.
**`EVENT#<webhook id>` / `EVENT`**: a webhook we have dealt with. 60 days.

**When a person is deleted** the rows here stay, because a subscription must end at Dodo first and its last news must still find them. They
clean themselves up: once no subscription is running any more, the PLAN and SUB rows get an `expiresAt` 400 days on (long enough for refunds and
disputes) and DynamoDB deletes them. Deleting an account in the app is refused while a subscription would go on charging, and the person is told
where to cancel. A plan given by the owner has no `expiresAt`: whoever deletes the person should set it to `free`, and must also
remove `expiresAt` when giving a plan on a row that has one.

## 7. Talks of public pages: `flexmywork-sitechat`, keys `pk` and `sk`, `expiresAt` as time to live
Encrypted, no backups on purpose: a talk that was removed must not live on in one. What each key is and who may reach it is at the top of
`services/app/src/sitechat.mjs`: `USER#` and `DROP#` (the person's side), `LINK#`, `DESK#` and `SEEN#` (the function's own). A talk is kept
a year after its last message.

**`DESK#<account>` / `DAY#<yyyy-mm-dd>`** (UTC, kept 13 months): the counts of one page's day. `views` (visits), `people` (different visitors that day), `asks`, `none` (questions without an
answer), `talks`, and names with a count: `from#`, `device#`, `saw#`, `open#`, `step#`, `topic#`, `asker#`, `writer#` from the lists in `services/app/src/sitestats.mjs`, `project#` and `about#` with ids of that
person's own published projects, `skill#` with names from their own page. About nobody: no visitor, address, link or word is on it. `says`, `kept` and `marks` are for the limits.
**`SEEN#<hash>` / `<day>`** (two days): how much one visitor did today, for the limits and for counting them once. The hash holds the day and the page.
`as` on a talk is who the writer said they are (`recruiter`, `manager`, `other`), if they did.

## 8. What a person lets in: `flexmywork-app`, in their own rows, `expiresAt` as time to live
Connected tools, API keys and their own apps (`services/app/src/grants.mjs`, `docs/connector.md`). All under `USER#<account>`, reached only with that person's narrowed
sign-in. Secrets are kept only as SHA-256 hashes. No tool, and not the console, can read these rows.

**`GRANT#<id>`**: one connection. `client` (a hash of the client id), `name`, `kind` (`claude`, `app`, `other`), `write`, `access` (up to eight live tokens: hash `h`, end `x`, may it write `w`), `refresh` and `before` (hashes
of this refresh token and the last one), `beforeAt`, `until`, `createdAt`, `lastUsedAt` (once an hour at most), `rev`. With `own: true` it holds the tokens an app of the person got for their own data, and has the app's id.
**`CODE#<id>`**: the one-time code, 90 seconds. The connection made from it has the same id. **`KEY#<id>`**: an API key: `name`, `write`, `h`, `end`, `until`, `lastUsedAt`.
**`DEVAPP#<id>`**: an app the person made: `clientId`, `name`, `redirectUris`, `h`, `end`.
**`MEMO#<hash>`**: the numbers (an embedding, packed small) of one piece of a project or a resume, for the search of connected tools. The hash is of the piece's words, so a changed
piece gets a new row and the old one is dropped. No text is in it, and it can be thrown away at any time (`services/app/src/memory.mjs`). It has no time to live.
A client that registers itself has no row anywhere. The day's counts are on `COUNT#<day>` (`consents`, `keys`, `devApps`, `tokens`, `clientDocs`).

## 9. Chats with the log: `flexmywork-app`, in the person's own rows, `expiresAt` as time to live
Made in `services/app/src/chats.mjs`. The one thing here that a limit may delete (`docs/payments.md`). A row past its `expiresAt` is treated as gone, though DynamoDB may
take a few days to remove it.

**`CHAT#<id>`**: `title`, `count` (questions), `over` (more than the plan keeps, so it has a date), `days` (the plan's days when it was last settled), `expiresAt`, `rowsUntil` (the
date its messages were given), `rev`, `createdAt`, `updatedAt` (the last question: only asking counts as use).
**`CHATMSG#<chat>#<id>`**: one question and its answer: `q`, `at`, `filter`, `text` (the counted line), `mode`, `total`, `sources` (ids of entries, never a copy of them), `expiresAt`
a little after the chat's. Without its chat a message cannot be read. No tool and not the console can read either row.

## 10. The project board: `flexmywork-projects`, keys `pk` and `sk`, `expiresAt` as time to live
Encrypted, with point-in-time recovery and delete protection. Who may write what is in `SECURITY.md`, "The project board".

| Key | What | Written by |
|---|---|---|
| `CHECK` / `<card>` | what a person sent in: `owner`, `state` (`waiting`, `live`, `refused`, `hidden`), `next` (the card that waits), `shown`, `reason`, `sentAt`, `decidedAt` | app, admin |
| `LIVE` / `<card>` | the card as approved: `name`, `line`, `link`, `icon`, `tech`, `handle`, `owner`, `liveAt` | admin (the app may only delete) |
| `WEEK#<monday>` / `<boost>` | one confirmed boost: `project`, `cents` (US cents that count now), `at`, `env`. 400 days | billing |
| `COUNT#<card>` / `<yyyy-mm-dd>` | `board`, `app`, `click`, `maker`: numbers about nobody. 13 months | app |
| `MARK#<hash>` / `<yyyy-mm-dd>` | which cards one visitor was counted for that day. Two days | app |

A person's own copy is `flexmywork-app`, `USER#<account>` / `LISTING#<project>` (card id, the fields, `showPage`, `sentAt`, `off`): it is in the export and goes with the account, and `CHECK`, `LIVE` and
`COUNT#` go with it. In `flexmywork-billing`: `USER#<account>` / `BOOST#<id>` (what was asked, what was paid, `counted`, `state`, `week`, `refunds`, `disputes`, the receipt's address; 400 days,
60 when never paid) and `BOOSTING` (the open checkout). A boost never touches the PLAN row.
