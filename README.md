<p align="center">
  <img src="apps/web/public/logo/lockup.png" alt="Flexmywork" width="300">
</p>

<h3 align="center">Log what you did. We remember the rest.</h3>

<p align="center">
  A work log of what you really did, learned and shipped.<br>
  AI reads it as its memory of you. It never invents.
</p>

<p align="center">
  <a href="https://flexmywork.com">Website</a> ·
  <a href="https://flexmywork.com/blog/">Blog</a> ·
  <a href="./docs/architecture.md">Architecture</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a> ·
  <a href="./LICENSE">MIT license</a>
</p>

> **Status:** first launch is 1 January 2027. The web app works: you sign in, and what you write is
> saved. On our own address accounts open one by one, from the waitlist. You can
> [run your own copy](#run-your-own-copy) today. The admin panel in `apps/admin` is a design on sample data.

## The problem

You do good work all year, then forget half of it. When a job opens or an appraisal comes, you
rebuild your resume from memory, and an AI asked to help fills the gaps with things that sound
right and never happened.

## The idea

Write one or two lines a day about what you did. That log becomes the only source an AI may use.

```mermaid
flowchart LR
    A[You write a line a day] --> B[(Your work log)]
    G[GitHub pushes, later] -.-> B
    B --> C{AI reads only your log}
    C --> D[Resume matched to a job]
    C --> E[Answers with the entry they came from]
    C --> F[Roadmap to the role you want]
    C --> H[Your documents, found]
```

Three rules the product is built on:

1. **It never invents.** Every line of a resume or an answer points back to a dated entry.
2. **Your log is yours.** Stored encrypted, in a space only you can open. Entries can be marked
   private, and a company can be marked confidential so it is never named outside your log.
3. **Open core.** Free to host yourself; a paid hosted version pays for the work.

## What we are building

Low-fidelity sketches of the main screens. The real ones live in `apps/app`.

**Work log**: the one thing you do every day.

```
┌────────────┬──────────────────────────────────────────────────────┐
│ flexmywork │  Search your log                       [+ New entry] │
├────────────┼──────────────────────────────────────────────────────┤
│ Home       │  What did you do today?                              │
│ Work log ▾ │  ┌────────────────────────────────────────────────┐  │
│  Entries   │  │ Cut the report export from 40 s to 6 s  #api   │  │
│  Companies │  └────────────────────────────────────────────────┘  │
│ Ask        │  (Shipped) (Learned) (Helped)             [ Save ]   │
│ Resumes    │  Company: Acme   Project: Reports   [ ] Private      │
│ Jobs       │ ──────────────────────────────────────────────────── │
│ Learn      │  Today                                               │
│ Documents  │  • 11:40 SHIPPED  Cut the report export ...          │
│ You        │  • 09:15 HELPED   Paired with the new teammate ...   │
└────────────┴──────────────────────────────────────────────────────┘
```

**Ask your log**: answers only from what you wrote, each with its source.

```
┌──────────────────────────────────────────────────────────────────┐
│  You: What did I do this quarter that made something faster?     │
│                                                                  │
│  From your log:                                                  │
│   1. Report export went from 40 s to 6 s     [entry of 25 Dec]   │
│   2. Nightly reports went from 50 min to 9   [entry of 18 Dec]   │
│   I found nothing about cost savings, so I left that out.        │
│                                                                  │
│  [ Copy ]  [ Use in a resume ]                                   │
└──────────────────────────────────────────────────────────────────┘
```

**Tailor a resume for a job**: three steps, real work only.

```
 1 The job              2 Entries that fit         3 The resume
┌──────────────────┐   ┌──────────────────────┐   ┌──────────────────┐
│ Paste a role,    │   │ [x] Report export    │   │ Name             │
│ a description    │ → │ [x] Billing move     │ → │ ─────            │
│ or a link        │   │ [ ] On-call guide    │   │ • line → entry   │
│                  │   │ (private ones are    │   │ • line → entry   │
│                  │   │  never offered)      │   │ [ Download PDF ] │
└──────────────────┘   └──────────────────────┘   └──────────────────┘
```

**Career roadmap**: from where your log says you are, to the role you want.

```
 Backend engineer ●━━━━━━━━●━━━━━━━━○━━━━━━━━○ Senior backend engineer
                  today    months   months   months
                           1 to 3   4 to 6   7 to 9
 each stage: what your log already proves · skills to add · a project to build
```

## Plan

| Stage | What | State |
| --- | --- | --- |
| 1 | Public site, waitlist, newsletter, blog | Live |
| 2 | Sign-in and the real work log | Live, by invitation |
| 3 | Ask your log, resumes, jobs, documents, goals | Live, by invitation |
| 4 | Connector for Claude, so you can log and ask from there | Live, by invitation |
| 5 | Run your own copy | In this repository |
| 6 | Entries from GitHub | Later |
| 7 | iOS and Android apps from the same code | Later |

The thinking behind accounts, private storage, encryption and limits is in
[`docs/architecture.md`](./docs/architecture.md).

## How it is built

Runs on AWS, pay-per-use, so an idle day costs close to nothing.

```mermaid
flowchart TB
    V[Visitor] --> CF[CloudFront]
    CF --> S3[S3: static site]
    CF -->|/api/*| L[Lambda: newsletter API]
    L --> DB[(DynamoDB)]
    L --> SES[SES: email]
    P[Signed-in person] --> CA[CloudFront: the app]
    CA --> SA[S3: the app's pages]
    CA -->|/api/*| A[Lambda: app API]
    A -->|as that one person| DA[(DynamoDB)]
    A -->|signed addresses| F[S3: private files]
```

```
flexmywork/
├─ apps/web/        the public site: Astro (static) + Tailwind + GSAP
├─ apps/app/        the product app: Expo, one codebase for web, iOS and Android
├─ apps/admin/      the design of the team's admin panel, sample numbers, not deployed
├─ packages/shared  the shapes of the data, shared by app, admin and API
├─ services/api/    the newsletter API: signup, preferences, wall notes, contact (one Lambda)
├─ services/app/    the app API: the work log and everything built from it, each person apart
├─ services/admin/  the admin API, for the team
├─ services/billing/ payments, in test mode
├─ selfhost/        your own copy of the app on one computer, without AWS
├─ infra/           environments, CloudFront function, GitHub deploy role template
├─ scripts/         deploys, the pre-deploy site check, newsletter and wall tools
└─ docs/            deploying, product, architecture, brand
```

## Run it locally

```bash
pnpm install
pnpm dev                               # the public site, http://localhost:4321
pnpm --filter @flexmywork/api test     # the API tests
```

The app: `cd apps/app && pnpm exec expo start --web`. The admin panel: `cd apps/admin && pnpm dev`.
Both show sample data this way and need no account or keys.

## Run your own copy

The app runs on your own computer or a small server, with no AWS account. Your log stays in one folder there.

```bash
pnpm install && node selfhost/build.mjs
node selfhost/user.mjs add you@example.com
node selfhost/server.mjs                 # http://localhost:8210
```

Docker, https, backups, updating and what is not included: [`docs/self-hosting.md`](./docs/self-hosting.md).

## Branches and deploys

`staging` deploys to the staging site, `main` to production. Work on a feature branch, open a pull
request into `staging`, then one from `staging` into `main`. Details in
[`docs/deploying.md`](./docs/deploying.md).

## Contributing and security

Ideas, bug reports and pull requests are welcome: see [CONTRIBUTING.md](./CONTRIBUTING.md). No
keys, tokens or personal details belong in this repository; to report a security problem, follow
[SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE). The name Flexmywork and the logo are not part of the licence: a service or a changed version you
publish needs a name and a logo of its own.
