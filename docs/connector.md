# The connector for Claude, ChatGPT and other assistants

Flexmywork can be connected to an assistant, so a person can say "log that I shipped the export today" or "what
did I do on the billing project last quarter?" and it reads from, or writes to, their own Flexmywork. It
is a remote MCP server at one address, the same for every assistant:

```
https://app.flexmywork.com/api/mcp
```

**Status.** Live. Checked from outside on 28 December 2026: the discovery documents, the 401 that says where to sign in, registering a
client, and the page that asks the person, opened with Claude's own published client. The steps after Allow (code, tokens, refreshing,
every tool) run in the tests; the first connection by a real account is made when somebody presses Allow. What it does, in plain words
for everyone: `flexmywork.com/connect`.

The same sign-in opens a small REST API and serves other tools: `docs/integrations.md`.

## How a person connects

The page is `app.flexmywork.com/connect` (`?tool=chatgpt` opens it at one of them). The steps for every assistant are one list, `packages/shared/agents.json`, with the
page each was read on and the day. The app and the site (`flexmywork.com/connect`) both show it, and `apps/app/test/agents.test.mjs` checks it.
Where this page says Claude, the others work the same way.

- **Claude, anywhere** (web, desktop, phone: they share one account). Press **Open Claude**. It opens Claude's own
  "Add custom connector" with the name and the address filled in. Press Add, then Connect, sign in, and press Allow.
  By hand: Customize, Connectors, Add, Add custom connector, paste the address. On a Team or Enterprise plan an
  owner adds it first. The free plan allows one custom connector.
- **Claude Code**: `claude mcp add --transport http flexmywork https://app.flexmywork.com/api/mcp`, then `/mcp`
  and choose flexmywork to sign in.
- **ChatGPT**: on the web, with developer mode on, under Settings. OpenAI offers custom connections on the Business, Enterprise and Edu plans (read on
  2 January 2027). It signs in with a client document of its own, which lists more than one way to sign in: we take it as long as "none" (PKCE) is among them.
- **Codex, Gemini CLI, Cursor, VS Code**: a command or a link, in the list.
- **If Claude asks for a client id** (it should not): the older id shown on the page still works. Leave the secret empty.

**To disconnect**: the person removes the connection in Flexmywork, and it stops at once. Disconnecting in Claude is enough too.
For everyone: `infra/create-oauth.sh off`. That ends every connection and every API key for good.

## How sign-in works

We run a small OAuth 2.1 server for one thing, ourselves, inside the app API. The user pool still signs the person in to the
app. It has no part in what comes after.

1. Claude calls without a token and gets a `401` that says where to look: `/.well-known/oauth-protected-resource/api/mcp`. That names
   us, `https://app.flexmywork.com`, and `/.well-known/oauth-authorization-server` names our addresses.
2. Claude sends the person to `/authorize`, a page of the app. They sign in there as always, see who is asking and what for, and
   press Allow or No. They may allow reading only. The page asks our API (`consent-look`, `consent-answer`) as that signed-in person.
3. The person goes back to Claude with a one-time code, good for 90 seconds. The address also says who sent it (`iss`, RFC 9207).
4. Claude trades the code for tokens at `/api/oauth/token`. It must show the PKCE verifier. An access token lasts an hour. A
   refresh token lasts 60 days from its last use and is replaced each time.
5. Each call carries the access token. We read one row, in the space of the person the token names, and compare a hash.

**Why our own.** We first left this to the user pool. It knows nothing of the name Claude asks a token for (`resource`), and refused with
`invalid_grant`. It also has no reading-only choice, no list a person can look at, and no keys for other tools.

**Who may ask.** Four kinds of client, all in `clients.mjs`:

- Claude's two published documents, with their return addresses written down here. Shown as known.
- Any other public client document (`https://...`). It is fetched by `fetch.mjs`, more strictly than a page: JSON, 16 KB, no redirect.
- A client that registers itself. We store nothing: the client id is the registration, sealed by us. Change a letter and it is refused.
- An app a person made in Flexmywork, with a client secret.

A person is sent back only to an address the client gave before, compared letter by letter. Only the port of an address on the person's
own computer is free. If the client or the address is wrong, or the request is broken, we stop on our own page and send nobody anywhere.
A stranger's app cannot show the name Claude, Anthropic or Flexmywork: the page shows its address in its place. Names that only look alike can get
through, so the page always shows the address too, and marks only Claude as known. ChatGPT, OpenAI, Gemini, Google, Copilot and Microsoft are names only
their own addresses may show (`THEIRS` in `clients.mjs`).
`cursor://`, `vscode://` and `vscode-insiders://` are taken as well. Another program could claim such an address, but the code is of no use
without the verifier. No other kind of address is.

**What a token is.** `fmw_at_<whose>_<row>_<ends>_<secret><seal>`. It says whose it is, because a person's rows are reached only with that
person's narrowed sign-in and there is no list of tokens anywhere. The seal is made with the server's secret, so a made-up token is refused
before AWS is asked anything. Then the row decides. Only hashes are stored (SHA-256 of 256 random bits). Rows: `GRANT#`, `CODE#`, `KEY#`,
`DEVAPP#`, listed in `services/DATA.md`. No tool can read them.

**When something is stolen or lost.**

- A code used twice takes back the tokens it gave.
- The refresh token before the last one answers for one minute, with the same new one, for a client whose answer got lost. Later than that it is
  taken for a copy, and the whole connection ends.
- A new secret for a developer app ends the old one at once.
- Removing the account removes all of it first.

**When the team switches an account off.** Connections and keys do not ask the user pool, so disabling or removing an account in the
console also leaves a mark in the table both APIs share (`flexmywork-support`, `USER#<sub>` / `SHUT`, `services/admin/src/accounts.mjs`). While it is
there nothing of that person opens. Let back in, everything made before stays over, and they connect again (`stopped` in `grants.mjs`).

**The 401.** A Lambda address renames `WWW-Authenticate`, and CloudFront runs no function on an answer of 400 or
more, so it cannot be renamed back. Instead `infra/cf-connector-viewer.js` answers, on `/api/mcp` only, a request that has no token, one
that is not ours, or one whose time is over (the token says when). For one that was taken back the renamed header remains. Claude then
looks at the `/.well-known` address by itself.

## Why it needs its own way in

Everything under `/api/*` goes through an origin CloudFront signs, which replaces `Authorization` and needs a hash
Claude does not send. So a second function (`flexmywork-app-connector`, the same code and role, set to serve the
connector only) has its own paths ahead of `/api/*`: `/api/mcp`, `/.well-known/oauth-*`, `/api/oauth/*` and `/api/v1/*`. Its address is
not signed. It answers only requests with a header whose value only CloudFront knows (kept in the function's
settings, never printed), and every call still needs a good token.

## What Claude can do

28 tools in five areas and one search over all of them. Each runs as the signed-in person, through the same functions, checks and daily limits as the app.

| Area | Reads | Writes |
| --- | --- | --- |
| Always | `get_overview`, `search`, `fetch` | |
| Log | `search_log`, `list_entries`, `ask_log` | `add_entry`, `update_entry`, `remove_entry` |
| Projects | `list_projects`, `get_project` | `save_project`, `save_company` |
| Learning | `get_learning`, `get_plan` | `save_skill`, `save_goal`, `tick_step` |
| Jobs | `list_jobs`, `get_job`, `get_evidence`, `get_preparation` | `save_job`, `save_dream_role`, `save_preparation` |
| Resumes | `list_resumes`, `get_resume` | `save_tailored_resume` |

Seven ready prompts: weekly review, write my appraisal from my log, log today, fit my resume to a job, what am I missing for a job, practise an
interview, and what should I learn next.
`list_jobs` also tells what the person's job alerts found. No MCP resources: a person would have to
pick them by hand, and the tools give the same.

- A connection that may only read has no writing tools in its list, and they are refused if called. The person's own switches stand above that.
- `remove_entry` takes back only an entry added from Claude or another connected tool in the last 24 hours. Nothing else can be removed.
- It never reaches files, documents, the imported resume, the account, support, the website or talks with recruiters. The
  gate opens only the kinds of row it names, so a new kind is shut until someone opens it.
- It does not open web pages.
- An entry taken from an imported resume has no exact day: its date starts with "about".
- If an entry that is on the person's published page is changed, the page follows, as it does in the app.

## Finding the right lines in one call

An assistant that reads a whole log to answer one question is slow and spends the person's own allowance. Three tools do the looking here instead
(`mcp/find.mjs`, over `memory.mjs`):

- **`get_evidence`** takes a saved job and gives, for each thing it asks for, the few lines that show it, from entries, projects and resumes, and says plainly
  where nothing does. That is all a letter, a tailored resume or an interview needs.
- **`search`** looks through entries, projects, resumes and saved jobs at once. **`fetch`** opens one result by its id. Their names and the shape of their answers
  are the ones ChatGPT looks for.
- **`save_tailored_resume`** saves a copy of a resume with changed lines. The first one is never touched. Each new line is held against the line it replaces and
  the entry it names: a figure or a name that is in neither is refused, and nothing is saved until every line passes.

**How it finds them.** By meaning and by words together. An entry carries its own embedding. A project and the three resumes used last are cut into short pieces, and each piece
has a row `MEMO#<hash>` with its embedding and no text. Nothing has to be told that a resume was saved: a changed piece has another hash, so the next search
makes its embedding and drops the old row. At most 60 new pieces a day, three seconds in one search, and one or two words ("SQL") are looked for as words only, so most
calls ask the model for one short embedding or none. Without embeddings, or when they are slow, the words alone answer. Saved jobs are found by words.
Nothing Personal, nothing of a confidential company and no contact details are ever embedded.

## What is replaced or left out

`mcp/gate.mjs` is the only way in and out. Tools read a filtered table, and every text they answer with passes
through `redact.mjs` last of all. A test walks over every tool and fails if a new one is added without it.

- **Private entries** are left out, also where the plan, interview preparation or a resume line draws on them. The person
  can switch on sharing them with names replaced.
- **Confidential companies** become the words the person chose, or "Company A"; their projects "Project A1". A stand-in never
  changes once given. From Claude, a confidential company cannot be renamed or made not confidential, and its
  projects cannot be renamed or moved out: each would uncover the name.
- **The person's own list**: up to 100 words, each with a stand-in ("Client 1", "Person 1"). Whole words, any capitals, longest first.
- **Always**: email addresses, phone numbers, long numbers, and anything that looks like a key. Amounts of money when switched on.
- **On the way back** an exact stand-in becomes the real name before anything is saved. A text that holds a mark such as
  `[email hidden]` is refused, so it cannot be saved over the real words.
- **Areas and writing** can be switched off one by one. The tools go from the list, are refused when called, and the rows
  are not there for the others either.

**What it cannot do.** It replaces what it knows. A nickname, a misspelling, a client's domain that is not its name, or a detail
that gives someone away goes through. Reading a word as a stand-in works both ways: if a stand-in is an ordinary phrase
and Claude uses that phrase, it becomes the name in the log. The page says the first; pick stand-ins that are not everyday words.

**Text that tries to give orders** (in an entry, or a saved job posting) comes back as data in its own field, and the
instructions tell Claude not to follow it. No text can be sure to stop that, so what a tool can do is what
protects the person: nothing can be deleted, published or sent to anyone, and names cannot be uncovered.

## The protocol

Streamable HTTP, stateless, JSON answers. Both kinds of client are answered: MCP 2026-07-28 (`server/discover`, version and client
in every request, headers that must match) and 2025-11-25 and older (`initialize`). Two answers differ from
the specification because CloudFront replaces 403 and 404 with a page: an unknown method is a 200 with error -32601, and an
unknown `Origin` is not refused (no cookie is ever used, so a page cannot borrow someone's sign-in).

## Switching it on, and back

1. `scripts/deploy-app-api.sh`: the code, on both functions.
2. `infra/create-oauth.sh`: the secret in both functions' settings, the paths, the function on `/api/mcp`. It checks from outside at the end. Safe to run
   again. It works with the AWS command line we have.
3. `scripts/deploy-app.sh`: the pages `/authorize`, `/connect` and the list of connections.
4. Connect once from claude.ai and once from Claude Code before telling anyone.

To switch it off: `infra/create-oauth.sh off`. The sign-in client `claude-connector` in the user pool is no longer used by anything and may be deleted
there. Its id stays in the setting `CONNECTOR_CLIENT`, as another name for Claude, for people who pasted it.

## Only a real connection can show

- that Claude picks its client document by itself, and that the prefilled link opens as its docs say;
- that Claude renews its token quietly after an hour.

## Where things are

`services/app/src/`: `mcp.mjs` (protocol), `memory.mjs` (the search by meaning), `redact.mjs`, `mcp/` (gate, act, settings, words, one file per area). The sign-in: `oauth.mjs` (addresses),
`credential.mjs` (the strings), `clients.mjs` (who asks), `grants.mjs` (rows), `authorize.mjs` (the person's side), `oauth-api.mjs` (the tool's side),
`bearer.mjs`. REST: `rest.mjs`. Page: `apps/app/src/app/connect.tsx`. Routes: `services/app/API.md`. Tests: `test/mcp.test.mjs`, `test/oauth.test.mjs`,
`test/rest.test.mjs`, `test/redact.test.mjs`.

Read on 26 December 2026: the [MCP specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28), Claude's
[connector sign-in](https://claude.com/docs/connectors/building/authentication.md) and [adding a custom connector](https://claude.com/docs/connectors/custom/add-unlisted.md),
[MCP in Claude Code](https://code.claude.com/docs/en/mcp.md), and
[what CloudFront Functions may do](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-function-restrictions-all.html).
