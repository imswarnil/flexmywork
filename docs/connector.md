# The Claude connector

Flexmywork can be connected to Claude, so a person can say "add to my log that I shipped the export
today" or "what did I do on the billing project last quarter?" and Claude writes to, or reads from, their
own work log. It is a remote MCP server at:

```
https://app.flexmywork.com/api/mcp
```

Code: `services/app/src/mcp.mjs` and `bearer.mjs`. Contract: `services/app/API.md`. Status: **written and
tested, not switched on**. The steps to switch it on are at the end.

## What it can do

| Tool | What Claude can do with it |
| --- | --- |
| `add_entry` | Add one entry: the text, its kind (shipped, learned, helped), tags, a project and the day |
| `search_log` | Find entries by meaning and by words, with filters for kind, tag, project and dates |
| `list_entries` | Read recent entries, newest first, a page at a time |
| `get_profile` | Read the name, headline, target role, companies, projects and skills |

It cannot edit or remove an entry, read saved jobs or the resume, or change the profile.

## What it can never do

There is no side door. Each call runs as the signed-in person, inside their own private space, through the
same code, limits and checks as the app:

- It can reach one person's rows only: the one who signed in. AWS itself refuses anything else.
- **Private entries are never returned.** They are left out where entries are read for the assistant, not in
  Claude and not in a screen.
- **Confidential companies are never named.** The name of a company marked confidential, and the names of
  its projects, are replaced with the words the person chose ("a global freight firm") in every result.
- Text that holds a real key or password is refused, as in the app.
- The same daily limits apply: 100 new entries, 200 searches.
- Entries added by Claude are marked `source: "claude"`, so the app can show where each one came from.

## How a person connects it

1. In Claude, open **Settings → Connectors → Add custom connector**.
2. Name: `Flexmywork`. URL: `https://app.flexmywork.com/api/mcp`.
3. Open **Advanced settings** and paste the **OAuth Client ID** shown on the app's Connect page (the user
   pool does not hand out client ids by itself, so Claude has to be given ours; it is an identifier, not a
   secret). Leave the client secret empty.
4. Press **Connect**. The Flexmywork sign-in page opens: sign in as usual (password, then the emailed code).
5. Back in Claude, switch the connector on in a chat and try: "List my last five log entries."

## How to disconnect

- In Claude: **Settings → Connectors → Flexmywork → Disconnect**. Claude forgets its tokens at once.
- From our side, for one person: sign them out everywhere from the admin console (Cognito "global sign
  out"), which ends the connector's refresh token too. Its last access token stops working within the hour.
- For everyone: take `CONNECTOR_CLIENT` off the function (`scripts/set-app-key.sh CONNECTOR_CLIENT`, empty
  value). Every call is then refused.

## How sign-in works

- Claude calls the server without a token and gets `401` with
  `WWW-Authenticate: Bearer resource_metadata="https://app.flexmywork.com/.well-known/oauth-protected-resource/api/mcp"`.
- That address answers OAuth protected resource metadata (RFC 9728) naming our Cognito user pool as the
  authorization server. Claude reads the pool's own discovery document, sends the person to the pool's sign-in
  page with PKCE, and gets tokens made for the connector's client id.
- Every call then carries `Authorization: Bearer <token>`. The function checks the signature against the
  pool's public keys, the issuer, the expiry, and that the token was made for the connector's client
  (`CONNECTOR_CLIENT`) and no other. The app's own token is not accepted here, and the connector's token
  is not accepted by the app's routes.

## Why it needs its own way in

Everything under `/api/*` reaches the app API through an origin that CloudFront signs. Signing replaces the
`Authorization` header and needs the SHA-256 of the body in a header (`x-amz-content-sha256`) that Claude
does not send; a CloudFront Function cannot add it, because it never sees the body. So
`infra/create-connector.sh` makes a second function from the **same code and the same role**, set to serve
the connector only, and routes two paths to it ahead of `/api/*`:

- `/api/mcp`
- `/.well-known/oauth-protected-resource*`

That function's address is not signed, so anyone could call it directly. Two things stand in the way:
it answers only requests that carry a header whose value only CloudFront knows (made by the script, kept in
the function's settings, never printed), and every call still needs a valid token.

## Switching it on (the owner, once)

1. `infra/create-app-api.sh` (as an administrator): writes the role's new policy.
2. `infra/create-connector.sh` (as an administrator): makes the sign-in client (`claude-connector`), the
   second function and the two CloudFront paths. It prints the client id.
3. Show that client id on the app's Connect page, with the address above.
4. Try it from Claude with your own account before telling anyone.

Not built yet: a list in the app of what the assistant read and added, and a choice between read-only and
read-and-write when connecting (`docs/architecture.md` plans both).
