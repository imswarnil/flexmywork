# Run your own copy

You can run the app on your own computer or a small server. You need no AWS account and no key. It is one program, and
everything you write stays in one folder.

This is the app only: the work log, companies, projects, skills, resumes, jobs, goals, documents, search and "ask your log".
What is left out is listed below.

## What you need

- Node 24 and pnpm, **or** Docker with Compose.
- Room for the build. The app itself is small; your files take what they take.
- For any address other than your own computer: a name and https. Browsers only allow the sign-in there.

## Start it

Get the code first: `git clone https://github.com/imswarnil/flexmywork.git && cd flexmywork`

With Node, in three steps:

```bash
pnpm install && node selfhost/build.mjs          # once, and again after an update
node selfhost/user.mjs add you@example.com       # asks for a password, at least 10 characters
node selfhost/server.mjs                         # then open http://localhost:8210
```

With Docker, in two:

```bash
docker compose -f selfhost/compose.yml up -d --build
docker compose -f selfhost/compose.yml exec app node selfhost/user.mjs add you@example.com
```

Then open <http://localhost:8210>.

## Accounts

There is no sign-up page. Only someone who can use the server's command line can make an account. The email is just a
name to sign in with: nothing is sent to it.

```bash
node selfhost/user.mjs list
node selfhost/user.mjs password you@example.com    # a new password. It signs that person out everywhere
node selfhost/user.mjs remove you@example.com      # the account, the log and the files, for good
```

Several people can use one copy. Each has a space of their own, and the app never shows one person another's. Whoever
runs the server can read the data folder, and so everything in it.

## Settings

Copy `selfhost/.env.example` to `selfhost/.env`. Every line is optional.

| Setting | What it does | Without it |
| --- | --- | --- |
| `FMW_ORIGIN` | the address people open, exactly | `http://localhost:8210` |
| `FMW_PORT` | the port | `8210` |
| `FMW_HOST` | who can reach the server | `127.0.0.1`, this computer only |
| `FMW_DATA` | where everything is kept | `selfhost/data` |
| `FMW_TRUST_PROXY` | `yes` when your own proxy adds `x-forwarded-for` | `no` |
| `FMW_ALLOW_HTTP` | `yes` lets `FMW_ORIGIN` be `http://` on a network you trust | the server does not start |

With Docker only `FMW_ORIGIN` and `FMW_TRUST_PROXY` are read. The app answers only at `FMW_ORIGIN`. Another name for the
same server is sent there, or refused.

## Behind https

Put a proxy in front that has a certificate. [Caddy](https://caddyserver.com) gets one by itself:

```
log.example.com {
	encode
	reverse_proxy 127.0.0.1:8210
}
```

Then set these and start the app again:

```
FMW_ORIGIN=https://log.example.com
FMW_TRUST_PROXY=yes
```

- The proxy must pass on the `Host` header. Caddy does. In nginx add `proxy_set_header Host $host;`,
  `proxy_set_header X-Forwarded-For $remote_addr;` and `client_max_body_size 12m;`.
- Leave `FMW_HOST` alone, so that nobody can go around the proxy.
- Say `yes` to `FMW_TRUST_PROXY` only when there really is a proxy. It is used to slow down password guessing.
- A private network (a VPN) in front is better still. A log of your work does not need to be on the open internet.

## Backup, and bringing it back

Everything is in the data folder: the log and the accounts (`flexmywork.db`), your documents (`files/`) and the server's own
keys (`keys.json`). **A backup is a copy of that folder.** Stop the app first, so that the copy is whole:

```bash
cp -a selfhost/data /somewhere/safe/flexmywork-2027-01-01
```

With Docker:

```bash
docker compose -f selfhost/compose.yml stop
docker compose -f selfhost/compose.yml cp app:/data ./flexmywork-backup
docker compose -f selfhost/compose.yml start
```

To bring it back, stop the app, put the folder where it was, and start. With Docker the folder must belong to the user
`node` (number 1000) again.

The folder is not encrypted. Use disk encryption on the computer, and keep the copies as safe as the original. You can also take your
own things out in the app: You, then "Export my data".

## Updating

Make a backup, then:

```bash
git pull
pnpm install && node selfhost/build.mjs
```

Stop the server and start it again. With Docker: `git pull`, then the same `up -d --build` as before. Your data stays.

## What is not included

- **The public page** and the inbox behind it. Your copy shows nothing to people who are not signed in.
- **The Claude connector, API keys and developer apps.**
- **The public project board and boosts.**
- **Plans and payments.** There are no plan limits here. The fixed limits that keep one person from filling a server stay
  (`services/app/src/limits.mjs`).
- **Search by meaning.** Search and "ask your log" find words, not meanings.
- **GIF search, email, and the help chat with our team.**
- **The marketing site, the newsletter and the admin panel.**
- **The iOS and Android apps.** Use the browser on your phone.

## What leaves your server

Nothing goes to us, and there is no analytics. The server opens another site only for something you gave it: a link to a job, the
jobs of a company you follow, or a company's website for its icon. It opens public https addresses only, never one in
your own network. If you press Speak, your browser turns speech into text, and some browsers send the sound to
their maker for that.

## How it is made

One Node program, `selfhost/server.mjs`, with no packages of its own. It runs the same app and the same app API as the hosted version. In place of AWS there
is a SQLite file, a folder and a small sign-in. Passwords are kept only as scrypt hashes. The tests are in `selfhost/test`; they also
run the app API's own tests on the SQLite tables.

Found a security problem? See [SECURITY.md](../SECURITY.md). Everything else: open an issue. Please leave your own log out of it.

## The name and the logo

The code is under the [MIT licence](../LICENSE). The name Flexmywork and the logo are not part of it. Running a copy for yourself
or your team as it is, is fine. If you offer it to others as a service, or publish a changed version, give it a name and
a logo of your own.
