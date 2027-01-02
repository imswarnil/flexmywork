# Flexmywork — notes for Claude Code

A fresh start (Dec 2026): the career-workspace product, rebuilt to run cheaply on
**AWS, pay-per-use**, as a **static Astro site** plus small Lambdas. Open-core: free to
self-host, paid hosted version.

## Current state
- `apps/web/` is the public site: **Astro (static) + Tailwind v4 + GSAP**. Homepage built from
  `src/components/*.astro` (Hero, Film, Idea, Founder, Game, Wall, Faq, Share with Scene). Build with
  `cd apps/web && pnpm exec astro build`; preview with `pnpm exec astro preview --port 4399`.
- `apps/app/` is the product app: **Expo** (one codebase for web, iOS and Android). Designed
  screens on SAMPLE DATA (`src/data/sample.ts`), no sign-in and nothing saved yet; screens are built from
  `src/components/ui.tsx`. `apps/admin/` is the team's admin panel, ten designed pages with charts on SAMPLE DATA (`src/data.ts`), **not
  deployed and not to be until it has sign-in**. `packages/shared` holds the data shapes. How it all
  fits, and how changes ship: `docs/product.md`. Follow `apps/app/AGENTS.md` for Expo work.
- **What is released is one word a page**: `state` (`off` or none) in `apps/app/src/constants/tabs.ts`; the phases are in `docs/releases.md`. Held back now: Ask, Prepare, Practice interview,
  Pay, Upskill, Plan, Goals, Documents and Website. Nothing says "coming soon", in the app or on the site. Link to a page only after `isOpen(href)`. Notes below on those parts describe code that is kept, not shown. The site's words about opening:
  `apps/web/src/data/launch.ts` and `packages/shared/launch.json`; never write a date for it anywhere else.
- Logo, colours and type: `docs/brand.md`. One logo, kept in `apps/web/public/logo/`.
- **Flexa** is the product's character, a small sheet of paper with a folded orange corner, who loves writing: drawing, moods and character
  sheet live in `apps/web/src/flexa/` (read its README before using or changing him).
- The idea in one line: a work log of what you really did, which we read as our memory of you (site copy says "we", not "AI")
  (retrieval over your own entries) to build resumes, learning plans and find documents. It never invents.
- For search and AI assistants: generated `robots.txt`, `/llms.txt` and `/llms-full.txt` (`src/pages/llms*.txt.ts`), sitemap, JSON-LD
  (Organization, WebSite, WebPage on every page and SoftwareApplication on the homepage, in `layouts/Base.astro`; FAQPage in `Faq.astro`).
  The plain facts and the homepage questions live once in `src/data/faq.ts`: change them there and the page, the JSON-LD and both
  llms files follow. `scripts/check-site.mjs` checks every built page.
- `services/api/` is the newsletter API, one Lambda (`flexmywork-subscribe`) behind CloudFront `/api/*`:
  subscribe, unsubscribe, preferences, wall, scores, contact (its own table, `flexmywork-contact`), and `hit` / `stats` (counts of visits, sign-ups and pages open now; numbers only, nothing about the visitor). One DynamoDB table, `flexmywork-newsletter`, one row
  per email: `status`, `topics` (what the person chose to get) and `segments` (labels we set), plus that
  person's wall note (text + optional GIF) and best score. Topics and segments: `services/api/src/topics.mjs`.
  Tests: `pnpm --filter @flexmywork/api test`. Deploy by hand: `scripts/deploy-api.sh`.
- GIF search for the guestbook (`POST /gifs`): the API asks GIPHY with a key kept only in the function's settings
  (`scripts/set-giphy-key.sh`), capped per day; without a key the form falls back to a pasted link.
- Captcha on the public forms (join, contact, guestbook note, score; not votes or page counts): Cloudflare Turnstile.
  The page gets the site key at build time (`PUBLIC_TURNSTILE_SITE_KEY`, `apps/web/src/lib/captcha.ts`, loaded when a form is first
  focused); the API checks the token (`services/api/src/captcha.mjs`) with `TURNSTILE_SECRET` from the function's settings
  (`scripts/set-turnstile-keys.sh`). With either one missing the check is skipped.
- Visits and sign-ups are also counted per day (`#day#<date>` rows) for the trend in the admin console.
- Roadmap votes (`GET /votes`, `POST /vote`): one vote per visitor, counted by a scrambled network address,
  three for a signed-in person (token in the body). The visitor's address reaches the API only in `x-fmw-ip`, written by a
  CloudFront Function on `/api/*` (`infra/cf-api-viewer.js`); never trust `x-forwarded-for` there. The cards that can be voted on are listed in
  `services/api/src/board.mjs` and must match `apps/web/src/data/board.ts` (a test checks it).
- `services/admin/` is the admin API, its own Lambda (`flexmywork-admin-api`) and role, behind
  `admin.flexmywork.com/api/*`: the people table, newsletters written and sent from the console (`#campaign#` rows),
  contact messages and replies, guestbook notes, the email switches (a `#settings` row the public API obeys), the
  roadmap and changelog (a `#content` row, served by `GET /board`), pictures (`media/` in the site bucket, which
  site deploys never delete), the welcome email's words (`#email#welcome`, which the public API reads), usage and cost. Changing parts are in `src/manage.mjs`. Owner and admin group only, checked on every call
  (`services/api/src/token.mjs`). Created once with `infra/create-admin-api.sh`, published with
  `scripts/deploy-admin-api.sh`. The console page that reads it is one file, `infra/admin/index.html`
  (`PAGE_ONLY=1 infra/create-site.sh admin`). `apps/admin` stays the design reference on sample data.
- More in the admin API: the support inbox (`src/support.mjs`, table `flexmywork-support`, which belongs to the app API; row shapes in
  `services/app/API-next.md`), the email that carries the sign-in code (`src/signin.mjs`: it lives in the user pool's sign-in settings, is
  read whole and written back whole, and must keep `{####}`), moving a file post into the console with its pictures (`postImport` in
  `src/blog.mjs`; since December 2026 posts live only in the console and the site reads no blog files), and changelog drafts (kept beside `board` in the
  `#content` row, never handed to the public API).
- One writer for the blog, newsletters, email templates, answers to messages and changelog entries: `infra/admin/js/editor.js`. It keeps
  Markdown (`js/markdown.js`). An email only gets blocks that `services/api/src/emails/md.mjs` can build from tables. A new block needs
  all three: the writer, `md.mjs` (email) and `mdPage` in `services/admin/src/blog.mjs` (site), with tests.
- Console pieces live in `infra/admin/js/ui.js`: use `datePick` for every date (no native date inputs), `choice` for an icon dropdown,
  and `flexa()` (`js/flexa.js`, a copy of the drawing in `apps/web/src/flexa/`) for the loader and empty states.
- `services/app/` is the app API, its own Lambda (`flexmywork-app-api`), behind `app.flexmywork.com/api/*`:
  a signed-in person's profile (`GET`/`POST /me`) and work log (`GET /entries`, `POST /entry`, `POST /entry-remove`).
  Table `flexmywork-app`: `pk` is `USER#<sub>`, `sk` is `PROFILE`, `ENTRY#<id>` or `COUNT#<day>`. The person is only
  the token's `sub`. Every key is made in `keyOf` and the table is reached only through `tableFor` (`src/scope.mjs`),
  which takes on `flexmywork-app-data-role` narrowed to that one person. Limits: `src/limits.mjs`. Checks and the
  secret check: `src/check.mjs`. Never log entry text, names or ids. Tests: `pnpm --filter @flexmywork/app-api test`.
  Created once with `infra/create-app-api.sh`, published with `scripts/deploy-app-api.sh`.
  It also holds companies, projects, skills, saved jobs, an imported resume, search and export; every route is in
  `services/app/API.md`. The app asks for a page's reads in one call (`POST read`, up to 12): add new reads there, not as extra calls. It reads one public page when a person pastes a job link, and the open job list of six hiring systems for the companies a person follows (`src/boards.mjs`). Only openings that fit are kept: `src/match.mjs`,
  fixed rules. Lists are read again when the app is opened (`watch-refresh`), never by a timer. Searching by role (`src/find.mjs`) asks only lists whose terms allow it: show the source and leave its link as it is. Career plans are goals with a `situation`: steps in `src/journey-steps.mjs`, shared with the app. `src/fetch.mjs`: https only, public
  addresses only, checked again on every redirect; do not loosen it. Entries get an embedding from one Bedrock model
  when that is switched on (`src/embed.mjs`); private entries and confidential companies are never sent. Counts of
  routes used go to CloudWatch (`Flexmywork/App`), names only. Settings: `scripts/set-app-key.sh`.
- **Read `services/DATA.md` before touching people, signals, cases, the roadmap, journeys or plans.** One row per person in
  `flexmywork-newsletter`; `status: none` means known to us but never joined, and is never sent news. Counts of visits are about
  nobody; journeys (`flexmywork-signals`) exist only after Allow (`fmw-consent`). Action names are a fixed list in `services/api/src/signals.mjs`.
- A person's public page is `flexmywork.com/<handle>`: one page, everything else a window over it (`apps/app/public/p/`, plain files, copied into the
  site by `apps/web/src/lib/public-page.mjs`). Names nobody can have: `services/app/src/names.mjs`; **add a new site page's name there first**, then
  `infra/publish-rewrite.sh`. The app's preview is `p/preview.html`. No inline code or styles there, and what a person wrote is only ever set as text.
- The look of a public page is data: the choices and checks are in `services/app/src/sitefile.mjs`, drawn by `apps/app/public/p/design.js`, `layout.css` and `themes/`.
  Read `docs/site-file.md` before adding one. The resume journey, layouts and widgets: `apps/app/src/components/resume/`, `src/data/resume-{layout,widgets}.ts`.
- The full-page designer of a public page is `apps/app/src/components/website/designer/`: it draws over the real `p/preview.html` and adds one style sheet, `apps/app/public/designer/canvas.css`
  (raise its `?v=` in `canvas.web.tsx` when it changes). Nothing of it may reach the published files; a test checks.
- The Website page saves a draft (`draft: true`): a public page changes only when it is published again, though what is made private leaves it at once. Visits are counted by name
  (`services/app/src/sitestats.mjs`, sent by `apps/app/public/p/p.js`): numbers about nobody. A new name needs its words in `apps/app/src/components/website/visitors-names.ts`; change `privacy.astro` if more is counted.
- The chat of public pages (`services/app/src/{siteask,sitechat,sitemedia}.mjs`, table `flexmywork-sitechat`): answers are quotes from the
  published page only, sometimes with a sentence written from those quotes above them (`sitewords.mjs`); a stranger's message goes to a door the function can put into and never read. Published pictures are cleaned copies
  in a bucket of their own (`infra/create-site-media.sh`), never the private one.
- Pay (`services/app/src/{pay,pay-text}.mjs`, app page `/pay`, `apps/app/src/data/pay{,-math}.ts`): the most private rows there are, for the person alone (`SECURITY.md`, "Pay"). What roles
  are paid comes only from `packages/shared/pay-data.json`, made by `scripts/pay-data.mjs` from published sources; never write a figure by hand, estimate one or convert a currency.
- Skills, strengths and Upskill (`services/app/src/{skills,upskill}.mjs`, `apps/app/src/data/{skill-groups,upskill}.ts`): strengths and what a person works on are private to them;
  they never go to a public page, a resume or the connector. Put a skill on Upskill with `useUpskill().save({ name, reasons })`.
- Applying (`services/app/src/apply.mjs`, `apps/app/src/components/apply/`, the Chrome extension in `apps/extension/`; read `docs/applying.md`): the details are private to the person like
  strengths. The extension fills in only on the job's own page and never presses a button of it; private questions (`SENSITIVE`) are never kept or filled. We never send an application.
- Pictures of companies come only from the company's own site (`services/app/src/favicon.mjs`); no icon service is asked, and SVG is never taken. Show them with `components/marks.tsx`.
- `selfhost/` runs the app without AWS: the same `makeHandler` over SQLite, its own sign-in (read `docs/self-hosting.md`). `EXPO_PUBLIC_EDITION=self` hides what only we host.
  A new expression in a DynamoDB call must work there too: CI runs the app API's tests on it.
- Ask your log (`/ask`, `services/app/src/{chats,recall,ask-words}.mjs`, read `docs/ask.md`): saved chats, and practice interviews with them, are the one thing a plan's limit may delete. The seam for retrieval
  and a model is `recall.mjs`; whatever leaves us goes through its `outbound`.
- Help with writing (`services/app/src/{writer,writer-tasks,writer-words,model}.mjs`, app: `data/writer.ts`, `components/writer/`; read `docs/writing.md`): suggestions from Claude Haiku 4.5 on
  Bedrock, off without `WRITER`. Every job is a row in `writer-tasks.mjs` with its own prompt, model size and caps. Only by a press, never saved by itself, never private or confidential things, pay,
  strengths or interviews. Credits always count. Keep the checks for made-up figures and names.
- Prepare (`apps/app/src/app/prepare.tsx`, `components/prepare/`): opens on the next interview with one thing to do (`data/prepare-next.ts`). Practice interview (`/interview`,
  `services/app/src/interview.mjs`, rules in `interview-words.mjs`): Flexa asks, fixed rules count, never a score. Questions may be written for the job by `prepare-questions` (a model); the person's answers never go to one. Text only, private always: keep `INTERVIEW#` out of `mcp/gate.mjs`. Questions are read aloud only
  with a voice on the device (`lib/voice.ts`). They go after a while like chats do.
- Email journeys (`services/admin/src/journeys.mjs`) need the timer from `infra/create-admin-schedule.sh`; the deploy user may not create it.
- An entry's kind is `worked`, `learned` or `challenge`; `shipped` and `helped` from before 2027 are taken and kept as `worked`. `private` in the data is shown as **Personal**.
- While somebody writes: grey words go on with the sentence (`components/log/ghost.tsx`, `data/finish.ts`, `data/phrases.ts`; Tab takes them), from their own log and fixed rules, and with endings by a model (`finish`) when they pause: always with blanks, never facts, a few times an entry and for half of a month's credits at most. Only `finish` and `resume`
  (closer reading of an imported resume, `services/app/src/resume-closer.mjs`: the model answers with line numbers, never words) may run without a press, and only after `asIWrite()`.
- Dream companies: the window is `apps/app/src/components/dream/add.tsx`. The names to pick from are `apps/app/public/companies.json`, made by `scripts/companies.mjs`, which asks each list once: read a few openings by eye
  before adding one, because another company may have the same name. A name not on the list: `POST company-find`.
- Windows (`Sheet`) are wide before they are tall, never over 680 high: stand long content in two columns with `Cols` (`components/popover.tsx`) and keep the main buttons in `foot`.
- Next job: Discover and Dream companies under Prepare; Overview (`data/next-job.ts`), Applications, Resumes and Tailor under Next job. Job alerts (`services/app/src/alerts.mjs`) ask the two lists again when the
  app is opened, never by a timer. Places come from `apps/app/public/places.json`, made by `scripts/places.mjs` (GeoNames, CC BY 4.0: keep the credit in the list).
- Signing in is our own form (`apps/app/src/lib/cognito.ts`, SRP; a new code means proving the password again), or Google through the pool's page. `services/signin/` is asked before an account is made: `closed` (invited people only,
  the default) or `open`. Setting up: `docs/insights.md`, `infra/create-signin-check.sh`, `infra/add-google-signin.sh`. The product tour: `data/tour.ts` and `Spot` in `components/tour.tsx`.
- Console: **Insights** (`services/admin/src/insights.mjs`: Search Console, Google Analytics, PostHog, read only, each off without its key, `docs/insights.md`) and **Planning** (`planning.mjs`: epics, cards, priority;
  read it with `node scripts/plan.mjs`, also `next` and `polish`, before choosing what to work on).
- Keeping a log going: `apps/app/src/components/log/helpers.tsx` (several days at once, `data/catch-up.ts`, fixed rules; the week as a note, no model; a reminder in the person's own calendar, `data/remind.ts`, we send nothing), the first run
  (`welcome.tsx`) and "Your first week" on Home (`first-steps.tsx`). First steps are counted once in a person's life (`firstStep` in `services/app/src/usage.mjs`, a `FIRST#` row of theirs): the console gets a name and a number, never who.
- The app can be put on a home screen (`apps/app/public/manifest.json`, linked by `scripts/deploy-app.sh`). Do not add `app/+html.tsx`: this Expo version then leaves the scripts out. No offline copy, on purpose.
- Site pages that explain: `/guides` (texts in `apps/web/src/data/guides.ts`), `/extension` and `/connect`. No figures without a source.
- Payments (`services/billing/`, read `docs/payments.md`): its own Lambda (`flexmywork-billing`), **Dodo Payments, test mode only**, behind
  `app.flexmywork.com/api/billing/*`, live without a key, so nobody can pay (`infra/create-billing.sh`, then `scripts/set-dodo-keys.sh`). Three plans: Free, Plus, Pro (kept as `free`, `plus`, `premium`). Prices and the shown limits: `packages/shared/pricing.json`.
  Enforced limits: `services/app/src/plan-limits.mjs`, only while `PLAN_LIMITS` is `on`. `test/cost.test.mjs` fails when Plus or Pro used in full, credits included, would leave less than 60% of its price.
  Never put reading, editing, exporting or deleting a
  person's own things behind a plan, and never give Pro from a return address. Tests: `pnpm --filter @flexmywork/billing-api test`.
- The project board (`flexmywork.com/leaderboard`, app page `/boost`, console section Projects) and paid boosts: read `docs/payments.md`, "Boosts", and `SECURITY.md`, "The project board". Only the console puts a card up, only billing
  writes a boost. Rules: `services/app/src/boost-rules.mjs`, shown from `packages/shared/boost.json`. Never invent an entry, choose the promoted project by who is looking, or let a boost touch a plan.
- A project has a problem, what changed and up to 6 results in figures (`services/app/src/results.mjs`), features with pictures, and a private plan, a board from Idea to Done
  (`services/app/src/project-plan.mjs`, `apps/app/src/components/projects/plan/`). Its page has a place for each part (`components/projects/section.tsx`), and the form is a window with the same parts. "Write it from my log" (`story`) and "Suggest cards" (`cards`) are jobs in `writer-tasks.mjs`. Never fill in a result for a person: point at their own entries that hold a figure. Project ideas are
  fixed rules (`project-ideas.mjs`), and the page says so; a model would go in `choose` in `ideas.mjs`. Industries, one list: `services/app/src/industries.mjs`.
- Skills: `apps/app/src/data/skill-list.{ts,json}` and the logos in `apps/app/public/skills` are made by `scripts/skill-icons.mjs` (Devicon, Simple Icons); do not edit the
  JSON by hand. A skill being learned has no level, on the server too. Any list to pick from: `Select` in `apps/app/src/components/picker.tsx`.
- Files (`services/app/src/{files,bucket,sign}.mjs`): each person's pictures and documents sit in their own folder,
  `users/<sub>/`, of the private bucket `flexmywork-app-files-<account>` (`infra/create-app-files.sh`). The browser
  uploads and reads with a five-minute signed address made as that one person; the function's own role cannot reach
  the bucket. Off without `FILES_BUCKET`. Also there: saved resumes (`rdocs.mjs`), goals, and `POST ask`, which
  answers only with the person's own entries.
- The connector for Claude, ChatGPT and other assistants (`services/app/src/mcp.mjs` and `src/mcp/`, read `docs/connector.md`) is live as its own function
  (`infra/create-connector.sh`). How each assistant is connected is one list, `packages/shared/agents.json`, shown by the app's `/connect` and the site's. The search by meaning over entries, projects and
  resumes is `memory.mjs` (rows `MEMO#<hash>`, no text in them); an assistant gets a job's proof in one call (`get_evidence`) and may only save a copy of a resume. Every tool goes through `mcp/act.mjs` and `mcp/gate.mjs`: a filtered table in, names replaced (`redact.mjs`) on the
  way out. Never answer around it.
- Other tools sign in with **our own small OAuth server** in the same service (`oauth.mjs`, `clients.mjs`, `grants.mjs`, `authorize.mjs`, `oauth-api.mjs`), not with Cognito,
  which signs people in to the app only. Also personal API keys, developer apps (client id and secret) and REST at `/api/v1` (`rest.mjs`, the same tools under plain
  addresses). For builders: `docs/integrations.md`. Switched on by `infra/create-oauth.sh`; off without `OAUTH_SECRET`. A token names its person and is checked in that person's
  own rows, hashes only. Never send anyone to a return address that was not checked by `clientFor`, and never log a token.
- What the app read is kept in memory (`apps/app/src/lib/reads.ts`): shown at once, read again behind when it is older than 90 seconds, forgotten when something that touches it is saved. A new write needs its line in
  `TOUCHES`, or it clears everything; an answer with addresses that run out belongs in `SHORT`, one that must be fresh in `NEVER`. While a page waits it shows its own shape: `<Notice loading shape="rows">` (`components/skeleton.tsx`).
- Drawings for skills and projects come from a small font of our own (`components/drawing.tsx`, `apps/app/assets/drawings/`), cut from a 1.3 MB one: after naming a new drawing run `node scripts/drawing-font.mjs`.
- Number 1 on the leaderboard is shown by `Promoted.astro` (homepage, blog) and `PromotedCard` (Home and Projects in the app). Dodo's test products, webhook and settings: `scripts/setup-dodo.sh`.
- Pages of the app and the console say `noindex` themselves, so their robots.txt lets a crawler read them. `app.flexmywork.com/llms.txt` (`apps/app/public/llms.txt`) says how an assistant connects: change it with the connector.
- The app has guest mode ("Explore as a guest"): the made-up person, nothing sent or saved. App analytics
  (`apps/app/src/lib/analytics.ts`) send event names only and follow the same consent rule as the site.
- The console also lists sign-in accounts (invite, disable, remove; never yourself or an owner), app usage, and has
  one search over everything (`services/admin/src/{accounts,appusage,search}.mjs`). Blog and newsletter share one
  block editor (`infra/admin/js/editor.js`).
- `scripts/deploy-app.sh` publishes the app's web build to `app.flexmywork.com` in `live` mode (sign-in, then the saved log; `EXPO_PUBLIC_MODE=preview` gives sign-in, then
  sample data). Those files are public, so everyone in `src/data/sample.ts` is made up; keep it that way.
- The app's look follows the console: colours, sizes and corners in `src/constants/theme.ts`, pieces in `src/components/ui.tsx`, the frame
  (sidebar, top bar, search window on `/`, account menu) in `src/components/frame/`. Every page is listed once in `src/constants/tabs.ts`.
  Anything that opens over a page is a window in the middle (`Sheet` in `components/popover.tsx`; from the bottom on a phone) with the page blurred behind it; its movement is in `components/window-motion.tsx`. No side panels.
  Text is 16px, small text 14.5px, never under 12.5px. Screens before the app (sign-in, "may this tool connect?" at `/authorize`) share
  `src/components/door/`: type and shapes only, no pictures, no character. AWS's own password and code pages get the same look from
  `infra/style-signin.py`. Connected tools, API keys and developer apps are on `/integrations` (`src/data/integrations.ts`).
- The app's base layer: `apps/app/src/lib/` (`config`, `session`, `api`) and `src/data/repo.ts` (sample or live,
  chosen by `EXPO_PUBLIC_MODE`). Screens read through `useStore()`. In `live` the profile and the work log are saved
  through the app API. Every page is real in `live`; never show the sample person to a signed-in one.
- Analytics on the public site, production only (`src/lib/analytics.ts`): PostHog without cookies until the visitor
  allows them; Google Analytics only after Allow. Events are named in one place, `report()` in `src/lib/api.ts`.
  Never send an email address, name or message to it. If what is collected changes, change `privacy.astro` too.
- The API never answers 403 or 404 (CloudFront replaces those with the 404 page): it uses 422 and 400.
- API calls from the page go through `src/lib/api.ts` (`postJson`): a POST to a Lambda URL behind CloudFront
  must carry `x-amz-content-sha256`, or AWS rejects it.
- Email: SES from `admin@flexmywork.com`. Templates in `services/api/src/emails/` share `layout.mjs`.
  The welcome email is sent by the API at signup. Product updates are sent by hand with
  `scripts/newsletter.mjs`. `scripts/wall.mjs` lists and removes wall notes.
- The site's one address is `https://flexmywork.com` (no www); `www` redirects to it in `infra/cf-rewrite.js`.
- `app.flexmywork.com` and `admin.flexmywork.com` exist with one sign-in page each (own bucket and distribution,
  `infra/create-site.sh`). Sign-in is a Cognito user pool (`infra/create-signin.sh`): sign-up closed, password plus
  emailed code. The app and admin panel are not deployed there yet; the admin API must check the group itself.
- Two environments, `staging` (branch `staging`, not indexed) and production (branch `main`). The site
  deploys from GitHub Actions on push to either branch; the full flow is in `docs/deploying.md`. The app's staging is
  `staging-app.flexmywork.com`, published by a push to `staging` too (`scripts/deploy-app.sh staging`); the live app is by hand. Staging's own API and empty
  tables (`flexmywork-staging-*`): `infra/create-staging-api.sh`, code with `scripts/deploy-staging-api.sh`. Never copy live data there.
- The repository is public. Read `SECURITY.md` before touching `.github/`, `infra/`, `scripts/` or
  `services/api/`.
- How accounts, per-person private storage, encryption, retrieval over the log and the Claude connector
  are meant to work (decided, not built): `docs/architecture.md`. Read it before building any of them.

## AWS
- Region **ap-south-1 (Mumbai)**. CloudFront certificates live in us-east-1.
- In use: S3, CloudFront, Lambda, DynamoDB, SES, IAM, CloudFormation (the GitHub deploy role).
  Cognito for sign-in (pool `flexmywork`). Planned: Bedrock (Claude) for AI.
- Local access is a CLI profile named `flexmywork`:
  `aws <cmd> --profile flexmywork --region ap-south-1`. Its keys live outside the repository.

## Rules
- Commits: plain messages, **no Co-Authored-By or AI attribution**.
- Secrets live outside the repository, **never in it** (`.env*` is gitignored). The repo is public:
  no keys, tokens, personal email addresses or local file paths in any file or commit message.
- Never print or log an email address from the newsletter list.
- Treat the maker's name/email as private — don't put them in external requests or published
  content. Public/outward actions (deploys, deletes, sends) need a clear go-ahead.
- Keep it **simple, sweet, generic**.
