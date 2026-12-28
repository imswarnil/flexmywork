<p align="center">
  <img src="apps/web/public/logo/lockup.png" alt="Flexmywork" width="300">
</p>

<h3 align="center">Log what you did. We remember the rest.</h3>

<p align="center">
  A work log of what you really did, learned and shipped.<br>
  We read it as our memory of you, and build from it. We never invent.
</p>

<p align="center">
  <a href="https://flexmywork.com">Website</a> ·
  <a href="https://flexmywork.com/blog/">Blog</a> ·
  <a href="https://flexmywork.com/guides">Guides</a> ·
  <a href="./docs/architecture.md">Architecture</a> ·
  <a href="./CONTRIBUTING.md">Contributing</a> ·
  <a href="./LICENSE">MIT license</a>
</p>

> **Status:** first launch is 1 January 2027. The web app works: you sign in, and what you write is
> saved. On our own address accounts open one by one, from the waitlist. You can
> [run your own copy](#run-your-own-copy) today. The team's console is live too; `apps/admin` is only its first design, on sample data.

## The problem

You do good work all year, then forget half of it. When a job opens or an appraisal comes, you
rebuild your resume from memory, and a tool asked to help fills the gaps with things that sound
right and never happened.

## The idea

Write one line a day about what you did. That log is the only thing we build from.

```mermaid
flowchart LR
    A[You write a line a day] --> B[(Your work log)]
    R[A resume you already have] --> B
    C[A chat with Claude] --> B
    B --> D[A resume for each job]
    B --> E[Answers, with the entries they came from]
    B --> F[Interview practice]
    B --> G[A plan to the role you want]
    B --> H[Your own page, with a chat]
```

Three rules it is built on:

1. **It never invents.** Every line of a resume or an answer points back to a dated entry.
2. **Your log is yours.** Encrypted, in a space only you can open. Entries can be private, and a
   confidential company is never named outside your log.
3. **Open core.** Free to host yourself; a paid hosted version pays for the work.

## What it looks like

The person in these pictures is made up.

| | |
| --- | --- |
| ![The home page of the app](docs/pictures/home.jpg) | ![A resume, with its sections beside it](docs/pictures/resume.jpg) |
| ![Openings that fit](docs/pictures/jobs.jpg) | ![Preparing for an interview](docs/pictures/prepare.jpg) |

## What it does

| | |
| --- | --- |
| **Log** | A line, a voice note, or several days pasted at once. Tags, projects, skills, a GIF if you like. A reminder in your own calendar. The week as a note to send. |
| **Ask** | Questions in plain words. The answer comes with your own entries under it, and says when there is nothing. |
| **Resumes** | A builder with sections you drag, templates, a check, a fit to each job, PDF and Word. Every line can lead back to its day. |
| **Jobs** | Openings that fit from the companies you follow, a search by role, a board of applications. |
| **Apply** | A [Chrome extension](https://flexmywork.com/extension) saves the job you are looking at and fills in the form. You read it and send it. |
| **Prepare** | Questions made for that job, your own stories beside them, and a practice interview that counts and never scores. |
| **Grow** | A plan to the role you want, skills to close, projects worth doing next. |
| **Your page** | A website of your own at `flexmywork.com/you`, with a designer and a chat that only quotes what you published. |
| **Claude** | A [connector](https://flexmywork.com/connect): log and ask from a chat. You choose what it may see. There is a REST API too. |

Help with writing is a press away and never by itself. It sends only the lines it needs to a model on
AWS Bedrock, never private entries, confidential companies, pay or interview answers. What comes back is
checked for figures and names you did not give. Without a model, everything else still works.
[How it works](./docs/writing.md).

## Where it stands

| What | State |
| --- | --- |
| The public site, waitlist, newsletter, blog, guides, project board | Live |
| The app: everything in the table above | Live, by invitation |
| The connector and the API | Live, by invitation |
| Paid plans | Built, in test mode. Nobody can pay yet |
| Your own copy, without AWS | In this repository |
| iOS and Android from the same code, entries from GitHub | Later |

## How it is built

On AWS, pay-per-use, so an idle day costs close to nothing.

```mermaid
flowchart TB
    V[Visitor] --> CF[CloudFront] --> S3[S3: the site]
    CF -->|/api| L[Lambda: site API] --> DB[(DynamoDB)]
    L --> SES[SES: email]
    P[Signed-in person] --> CA[CloudFront: the app] --> SA[S3: the app]
    CA -->|/api| A[Lambda: app API]
    X[Claude, other tools] -->|OAuth| M[Lambda: connector]
    A & M -->|as that one person| DA[(DynamoDB)]
    A -->|signed addresses| F[S3: private files]
    A -->|only by a press| BR[Bedrock]
```

The function that serves you takes on a role narrowed to your own rows for each request, so AWS itself
refuses anything of anybody else's. More in [`docs/architecture.md`](./docs/architecture.md).

```
flexmywork/
├─ apps/web/        the public site: Astro (static) + Tailwind + GSAP
├─ apps/app/        the product app: Expo, one codebase for web, iOS and Android
├─ apps/admin/      the design of the team's admin panel, sample numbers, not deployed
├─ apps/extension/  the Chrome extension: plain files, no build step
├─ packages/shared  the shapes of the data, shared by app, admin and API
├─ services/api/    the newsletter API: signup, preferences, wall notes, contact (one Lambda)
├─ services/app/    the app API and the connector: the log and all that is built from it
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

The app: `cd apps/app && pnpm exec expo start --web`. It shows a made-up person this way and needs no
account or keys. The extension: `scripts/pack-extension.sh`, then load the folder it names in Chrome.

More to read: [writing help](./docs/writing.md), [asking the log](./docs/ask.md), [applying](./docs/applying.md),
[the connector](./docs/connector.md), [the API](./docs/integrations.md), [public pages](./docs/site-file.md), [payments](./docs/payments.md).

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
