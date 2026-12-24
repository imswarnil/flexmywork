# Flexmywork — notes for Claude Code

A fresh start (Dec 2026): the career-workspace product, rebuilt to run cheaply on
**AWS, pay-per-use**, as a **static Astro site** plus small Lambdas. Open-core: free to
self-host, paid hosted version.

## Current state
- `apps/web/` is the public site: **Astro 5 (static) + Tailwind v4 + GSAP**, one page built from
  `src/components/*.astro` (Hero, Film, Idea, Founder, Game, Wall, Faq, Share). Build with
  `cd apps/web && pnpm exec astro build`; preview with `pnpm exec astro preview --port 4399`.
- The idea in one line: a work log of what you really did, which AI reads as its memory of you
  (retrieval over your own entries) to build résumés, learning plans and find documents. It never invents.
- For search and AI assistants: `public/robots.txt`, `public/llms.txt`, `public/llms-full.txt`, sitemap,
  JSON-LD (Organization, WebSite, SoftwareApplication in `layouts/Base.astro`; FAQPage in `Faq.astro`). When the copy changes, change the visible text, the JSON-LD and the two
  llms files together.
- The page's Film section is an HTML slide story (`Film.astro`), no video file. `video/film-ae/` holds the
  one minute After Effects film for social and YouTube: `build.py h|v` writes the After Effects project JSON for the
  16:9 film and the 9:16 reel, `make-sfx.py` makes the sound effects. Renders go to
  `video/film-ae/renders/` (gitignored, never pushed).
- Two environments, `staging` (branch `staging`, not indexed) and production (branch `main`). Deploy with
  `pnpm deploy:staging` / `pnpm deploy:production`; the full flow is in `docs/deploying.md`.
- API calls from the page go through `src/lib/api.ts` (`postJson`): a POST to a Lambda URL behind CloudFront
  must carry `x-amz-content-sha256`, or AWS rejects it.
- `services/api/` (subscribe, wall) is written but not deployed. `web/` is the old plain HTML landing.
- Later: a Claude connector (MCP server) so a person can log work and query their log from Claude.
  Not started; keep data shapes simple (dated entries with text, tags and links) so it stays easy.

## AWS
- Account `424052746059`, **region ap-south-1 (Mumbai)** — an org **SCP region-locks**
  the account to ap-south-1 (calls in other regions get an explicit deny).
- Available in-region: S3, CloudFront, Lambda, DynamoDB, Cognito, IAM, **Bedrock (Claude)**,
  **SES (sandbox: 200/day, 1/sec — needs production-access request before emailing the public)**.
- Auth: a persistent CLI profile **`flexmywork`** (IAM user `flexmywork-deploy`, long-lived key in
  `~/.aws`) — use `aws <cmd> --profile flexmywork --region ap-south-1` (no `aws login` needed). The
  older `aws login` assumed-role still works but expires.

## Stack (target)
Static site on **S3 + CloudFront**; waitlist/app API on **Lambda Function URLs + DynamoDB**;
auth via **Cognito**; AI via **Bedrock (Claude, in-region)**; email via **SES**; IaC via
**SST** (one-command deploy, powers self-host). Keep it cost-effective and scale-to-zero.

## Rules
- Commits: plain messages, **no Co-Authored-By or AI attribution**.
- Secrets live in `~/.config/flexmywork/env`, **never in the repo** (`.env*` is gitignored).
- Treat the maker's name/email as private — don't put them in external requests or published
  content. Public/outward actions (deploys, deletes, sends) need a clear go-ahead.
- Keep it **simple, sweet, generic**. No framework unless we decide to add one.
