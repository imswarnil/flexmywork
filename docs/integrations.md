# Connecting other tools

Three ways to let a program use a Flexmywork account. All three open the same two doors: the MCP server (`docs/connector.md`) and a small REST API.

| You want | Use |
| --- | --- |
| Your own script, on your own data | An API key |
| An assistant or editor that speaks MCP | Its address: `https://app.flexmywork.com/api/mcp`. It signs you in by itself |
| Your app, for other people | A client id and secret, with OAuth |

Everything goes the same way as Claude does. Personal entries are left out, names you hide stay hidden, and what you switch off under Connect your AI is off
here too. A tool gets `read`, or `read` and `write`. Nothing can publish, or delete anything but an entry a tool added in the last 24 hours.

You see every connection, key and app in Flexmywork, and can remove each one. It stops at once.

## API keys

Make one in Flexmywork, under Connections. Give it a name, pick reading only or reading and writing, and an end if you like. It is shown once. We keep
only a hash, so we cannot show it again.

```
curl https://app.flexmywork.com/api/v1/entries?limit=5 \
  -H "Authorization: Bearer YOUR_API_KEY"
```

Treat it like a password. Keep it out of code you share, and never put it in a web page. The API sends no CORS headers, so a page in a
browser cannot call it. Call it from a server or a script.

## REST

Base address: `https://app.flexmywork.com/api/v1`. JSON in, JSON out. The full description: `/api/v1/openapi.json`, open to anyone.

| Address | What |
| --- | --- |
| `GET /me` | Your profile, and whether this token may write |
| `GET /overview` | A short map of everything |
| `GET /entries` | Newest written first: `limit`, `before` (the `next` of the last answer) |
| `GET /entries?q=...` | Search: `q`, `kind`, `tag`, `project`, `from`, `to`, `limit` |
| `POST /entries` | Add one: `text`, and if you like `kind`, `date`, `project`, `tags`, `skills`, `links`, `private` |
| `PATCH /entries/{id}` | Change the fields you send |
| `DELETE /entries/{id}` | Take back one a tool added in the last 24 hours |
| `GET /projects`, `/projects/{id}` | Companies and projects |
| `GET /skills`, `GET /goals` | Skills, skills to learn, goals with steps |
| `GET /jobs`, `/jobs/{id}` | Saved jobs and followed companies |
| `GET /resumes`, `/resumes/{id}` | Resumes, as text |
| `POST /resumes/{id}` | Save a changed copy, for one job: `jobId`, `name`, `summary`, `change` (`was`, `text`, `entryId`), `add` (`under`, `text`, `entryId`), `leaveOut`. The first one stays as it is, and a new line may only say what its old line or its entry says |
| `GET /search?q=` | One search over entries, projects, resumes and jobs, by meaning and by words |
| `GET /evidence?jobId=` | For each thing a job asks for, the lines that show it. `perPoint` says how many |

```
curl -X POST https://app.flexmywork.com/api/v1/entries \
  -H "Authorization: Bearer YOUR_API_KEY" -H "Content-Type: application/json" \
  -d '{ "text": "Moved the nightly report to the new queue.", "kind": "worked", "tags": ["reports"] }'
```

When something is wrong the answer is `{ "error": "<a word>", "message": "<a plain line>" }`:

| Status | Meaning |
| --- | --- |
| 400 | The request is malformed, or there is nothing at that address or with that id |
| 401 | No token, or one that is wrong, over or removed |
| 405 | The address does not take that method |
| 422 | Refused: a field failed its check, a part is switched off (`switched_off`), or the token may only read (`insufficient_scope`) |
| 429 | Too many today. 200 requests a day for all tools of one person together, or what their plan gives |
| 500 | Our fault. Try again |

We never answer 403 or 404.

## An app for other people

Make it in Flexmywork, under Connections: a name and the addresses people come back to. You get a client id and a client secret. The secret is shown once.
You can make a new one at any time, and the old one stops at once.

This is OAuth 2.1 with PKCE. PKCE (S256) is needed with a secret too. Most libraries find the addresses by themselves at
`https://app.flexmywork.com/.well-known/oauth-authorization-server`.

1. Send the person to:

```
https://app.flexmywork.com/authorize?response_type=code&client_id=YOUR_CLIENT_ID
  &redirect_uri=https%3A%2F%2Fexample.com%2Fcallback&scope=read%20write&state=RANDOM
  &code_challenge=CHALLENGE&code_challenge_method=S256
```

2. They come back to your address with `code`, `state` and `iss`, or with `error=access_denied`. Check `state`, and that `iss` is `https://app.flexmywork.com`.

3. Trade the code within 90 seconds. It works once.

```
curl https://app.flexmywork.com/api/oauth/token -u "YOUR_CLIENT_ID:YOUR_CLIENT_SECRET" \
  -d grant_type=authorization_code -d code=THE_CODE \
  -d redirect_uri=https://example.com/callback -d code_verifier=VERIFIER
```

4. You get an access token for an hour and a refresh token. Read `scope`: the person may have allowed reading only.

```
curl https://app.flexmywork.com/api/oauth/token -u "YOUR_CLIENT_ID:YOUR_CLIENT_SECRET" \
  -d grant_type=refresh_token -d refresh_token=THE_REFRESH_TOKEN
```

**Keep the new refresh token each time.** The old one answers for one more minute, in case an answer got lost. Used later than that, the whole
connection ends and the person must connect again. Without use a connection ends after 60 days.

To give a token back: `POST /api/oauth/revoke` with `token`. A refresh token ends the connection.

**Your own data, with no person there** (`client_credentials`). The app gets a token for the account that made it, and nobody else's:

```
curl https://app.flexmywork.com/api/oauth/token -u "YOUR_CLIENT_ID:YOUR_CLIENT_SECRET" \
  -d grant_type=client_credentials -d scope=read
```

**Return addresses** are compared letter by letter. Use https, or `http://localhost` or `http://127.0.0.1` with any port for an app on the person's own computer.
Up to 8, with no `#`.

**No secret to keep?** An app on a computer can register itself at `/api/oauth/register`, or use the address of a public document about itself as its client id. Both
work with PKCE and no secret.

## Limits

10 API keys and 5 apps per person. 40 connections. All numbers are in `services/app/src/limits.mjs`.
