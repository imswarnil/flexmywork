# The Claude connector

Flexmywork can be connected to Claude, so a person can say "log that I shipped the export today" or "what
did I do on the billing project last quarter?" and Claude reads from, or writes to, their own Flexmywork. It
is a remote MCP server at one address:

```
https://app.flexmywork.com/api/mcp
```

**Status.** The connector's function, its sign-in client and its paths are live (`infra/create-connector.sh`
has been run). What lets a person connect with the address alone is in `infra/connector-easy.sh`, **not run
yet**. Until it has run nobody can connect at all: the client's sign-in page has no look of its own, and the
user pool then answers "Login pages unavailable". The first real connection from Claude is still to be made.

## How a person connects

The page is `app.flexmywork.com/connect`.

- **Claude, anywhere** (web, desktop, phone: they share one account). Press **Open Claude**. It opens Claude's own
  "Add custom connector" with the name and the address filled in. Press Add, then Connect, and sign in.
  By hand: Customize, Connectors, Add, Add custom connector, paste the address. On a Team or Enterprise plan an
  owner adds it first. The free plan allows one custom connector.
- **Claude Code**: `claude mcp add --transport http flexmywork https://app.flexmywork.com/api/mcp`, then `/mcp`
  and choose flexmywork to sign in.
- **If Claude asks for a client id** (it should not): Advanced settings, paste the id shown on the page, leave the secret empty.

**To disconnect**: disconnect it in Claude. For one person, from our side: sign them out everywhere from the
console; the last token works for an hour at most. For everyone: empty `CONNECTOR_CLIENT` on the function.

## How sign-in works

1. Claude calls without a token and gets a `401` that says where to look:
   `/.well-known/oauth-protected-resource/api/mcp`, which names our Cognito user pool.
2. The user pool says it knows **client id metadata documents**: a client may name itself by the address of a
   public document about it. A policy in our pool allows two such addresses and no others, both published by Anthropic:
   `https://claude.ai/oauth/mcp-oauth-client-metadata` and `https://claude.ai/oauth/claude-code-client-metadata`.
3. The person signs in on our page (password, then the emailed code). Sign-up stays closed. The pool sends them back
   only to an address in the document, and gives the tokens only to whoever holds the PKCE verifier.
4. Each call carries the token. `bearer.mjs` checks the signature, the issuer, the expiry, that it was made for
   the connector's client or one of those two documents, and, when an access token says who it is for (`aud`), that it is us.

Why not a registration endpoint of our own? Cognito has read client documents itself since November 2026, the MCP
specification now prefers them to registration, and with them the tokens keep the issuer the metadata names. A
sign-in document of our own would name one issuer while the tokens name another, which Claude's docs warn against.
It would also be one more public endpoint to guard.

**Claude Code's `localhost`.** Its document lists `http://localhost/callback` and `http://127.0.0.1/callback`; the port is
free, as the standard for apps on a computer says. That is safe with PKCE: the code goes to the person's own
computer, and is of no use without the verifier, which never leaves Claude Code. So no fixed port is needed and none
was added to our client.

**The 401.** A Lambda address renames `WWW-Authenticate`, and CloudFront runs no function on an answer of 400 or
more, so it cannot be renamed back. Instead `infra/cf-connector-viewer.js` answers a request that has no token at all,
on `/api/mcp` only. For a token that has run out the renamed header remains; Claude then looks at the
`/.well-known` address by itself.

## Why it needs its own way in

Everything under `/api/*` goes through an origin CloudFront signs, which replaces `Authorization` and needs a hash
Claude does not send. So a second function (`flexmywork-app-connector`, the same code and role, set to serve the
connector only) has two paths ahead of `/api/*`: `/api/mcp` and `/.well-known/oauth-protected-resource*`. Its address is
not signed. It answers only requests with a header whose value only CloudFront knows (kept in the function's
settings, never printed), and every call still needs a good token.

## What Claude can do

24 tools in five areas. Each runs as the signed-in person, through the same functions, checks and daily limits as the app.

| Area | Reads | Writes |
| --- | --- | --- |
| Always | `get_overview` | |
| Log | `search_log`, `list_entries`, `ask_log` | `add_entry`, `update_entry`, `remove_entry` |
| Projects | `list_projects`, `get_project` | `save_project`, `save_company` |
| Learning | `get_learning`, `get_plan` | `save_skill`, `save_goal`, `tick_step` |
| Jobs | `list_jobs`, `get_job`, `get_preparation` | `save_job`, `save_dream_role`, `save_preparation` |
| Resumes | `list_resumes`, `get_resume` | |

Three ready prompts: weekly review, write my appraisal from my log, log today. No MCP resources: a person would have to
pick them by hand, and the tools give the same.

- `remove_entry` takes back only an entry added from Claude in the last 24 hours. Nothing else can be removed.
- It never reaches files, documents, the imported resume, the account, support, the website or talks with recruiters. The
  gate opens only the kinds of row it names, so a new kind is shut until someone opens it.
- It does not open web pages. It cannot make a resume yet: the editor's document is still changing shape.
- An entry taken from an imported resume has no exact day: its date starts with "about".
- If an entry that is on the person's published page is changed, the page follows, as it does in the app.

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

1. Update the AWS command line to 2.41.2 or newer (`brew upgrade awscli`).
2. `scripts/deploy-app-api.sh`: the code, on both functions.
3. `infra/connector-easy.sh` looks and changes nothing. `infra/connector-easy.sh apply` changes it, shows before and after, and
   checks from outside. Safe to run again.
4. `scripts/deploy-app.sh`: the page.
5. Connect once from claude.ai and once from Claude Code before telling anyone.

To go back: `infra/connector-easy.sh undo`.

## Only a real connection can show

- that Claude picks the client document by itself, and that the prefilled link opens as its docs say;
- what the user pool writes as the client in a token made this way (we accept the document's address and our client's id);
- whether Claude gets a refresh token. The Cognito docs list only the code flow for such clients. Without one, a person signs in again
  about every hour, and pasting the client id is the better way until that changes.

## Where things are

`services/app/src/`: `mcp.mjs` (protocol), `oauth.mjs`, `bearer.mjs`, `redact.mjs`, `mcp/` (gate, settings, words, one file per
area). Page: `apps/app/src/app/connect.tsx`. Routes: `services/app/API.md`. Tests: `test/mcp.test.mjs`, `test/redact.test.mjs`.

Read on 26 December 2026: the [MCP specification 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28), Claude's
[connector sign-in](https://claude.com/docs/connectors/building/authentication.md) and [adding a custom connector](https://claude.com/docs/connectors/custom/add-unlisted.md),
[MCP in Claude Code](https://code.claude.com/docs/en/mcp.md), Cognito's
[client id metadata documents](https://docs.aws.amazon.com/cognito/latest/developerguide/cognito-user-pools-client-id-metadata.html), and
[what CloudFront Functions may do](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-function-restrictions-all.html).
