# Flexmywork — notes for Claude Code

A fresh start (Dec 2026): the career-workspace product, rebuilt to run cheaply on
**AWS, pay-per-use**, as **plain HTML/CSS/JS** (no framework). Open-core: free to
self-host, paid hosted version. Full plan lives in [`aws.md`](./aws.md).

## Current state
- `web/` is a static **waitlist landing** (plain HTML/CSS/JS, single-file `index.html`).
  It captures emails for product updates + changelog; `unsubscribe.html` handles opt-out.
- No framework, no build step. SEO + AI-crawler friendly (`robots.txt`, `sitemap.xml`,
  `llms.txt`, JSON-LD in `index.html`).
- `infra/` (IaC) and `api/` (Lambda subscribe/unsubscribe) are the next pieces.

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
