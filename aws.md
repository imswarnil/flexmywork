# Flexmywork on AWS — architecture, pricing, GTM & open-source plan

> **Status:** planning doc. Region: **ap-south-1 (Mumbai)**. Model: **pay‑per‑use / serverless**, open‑core.
> Replaces the earlier Nuxt‑SSR + Aurora + EU draft — this one assumes **plain HTML/CSS/JS** and a
> scale‑to‑zero stack. Prices are **early‑2026 estimates for ap‑south‑1** and move constantly — always
> confirm in the [AWS Pricing Calculator](https://calculator.aws) before committing money.

---

## 0. The one‑line bet

Flexmywork is a **career workspace**: log your work daily, and it quietly becomes your résumé, your
learning record, your project portfolio, a job‑switch readiness tracker, a career roadmap, and a
private document vault. The strategy is **open‑core**:

- **Self‑host it free** (your AWS, your keys) — the whole app is on GitHub with real docs.
- **Pay for the hosted version** — convenience, sync, backups, and the AI/crawling features that cost
  money to run.

At solo scale AWS is effectively free; the only cost that actually scales is **AI tokens**, which is
exactly what the paid tier exists to cover.

---

## 1. Technology & tools (full stack)

Deliberately boring, cheap, scale‑to‑zero. Frontend is **plain HTML/CSS/vanilla JS** (no framework),
built with a ~20‑line `esbuild` step, or none at all.

| Layer | Choice | Why | Pay model |
|---|---|---|---|
| **Frontend** | Plain HTML/CSS/JS, optional `esbuild` | No framework, no build server, trivially cacheable | — |
| **Static hosting** | **S3** (private bucket) | Holds the app + user document files | per‑GB + per‑request |
| **CDN + HTTPS** | **CloudFront** + **ACM** cert | Global cache, free TLS, 1 TB/mo always free | per‑GB (mostly $0) |
| **Auth** | **Cognito** user pool (email + magic link / Google) | 50k monthly users free | per‑MAU ($0 at your scale) |
| **API / backend** | **Lambda** (Node 20 / TypeScript) via **Function URLs** | No API Gateway fee; scales to zero | per‑request + per‑ms |
| **Data** | **DynamoDB** single‑table, on‑demand | Entries, workspace JSON, targets, goals, doc metadata | per‑request + per‑GB |
| **File storage** | **S3** (private bucket, `userId/…` prefixes) | The Documents vault | per‑GB |
| **AI** | **Amazon Bedrock** (Claude Haiku/Sonnet) *or* Anthropic API direct | Résumé rewrite, suggestions, roadmap, prep plans | per‑token (the real cost) |
| **Job crawling** | **Firecrawl** (external SaaS) | Fetch postings for Job‑switch targets | per‑page/credits |
| **Email (transactional)** | **Amazon SES** (or **Resend** to start) | Magic‑link, digests, nudges | per‑1k emails |
| **Newsletter** | **Resend + React Email**, or Buttondown/ConvertKit | Top‑of‑funnel audience | free tier → per‑email |
| **Payments** | **Dodo Payments** (Merchant‑of‑Record) *or* Stripe | MoR handles global GST/VAT for a solo Indian founder | % per transaction |
| **Analytics** | **PostHog** (cloud free tier) | Funnels, retention, feature flags | per‑event (free tier large) |
| **Secrets** | **SSM Parameter Store** (SecureString) | Free standard tier; no Secrets Manager fee | $0 |
| **DNS** | **Route 53** | Hosted zone + domain | $0.50/zone‑mo + domain |
| **Logs/metrics** | **CloudWatch** | 5 GB/mo ingest free | per‑GB |
| **IaC** | **SST v3 (Ion)** — or AWS SAM / Terraform | One‑command `sst deploy`; makes "deploy your own" real | $0 |
| **CI/CD** | **GitHub Actions** → OIDC → AWS | No long‑lived keys; free minutes for public repo | $0 |

**Request flow:** Browser → CloudFront → (static) S3 **or** (API) Lambda Function URL → DynamoDB / S3 /
Bedrock / SES. Cognito issues the JWT the Lambda validates.

**Why not EC2/RDS/Supabase?** An always‑on instance or Postgres bills 24/7 even when idle — the
opposite of pay‑per‑use (Aurora Serverless v2 alone has a ~$40+/mo floor). DynamoDB on‑demand + Lambda
scale to **zero** and cost nothing when nobody's active. Add Aurora/OpenSearch only once a real
relational‑query or vector‑search need appears.

---

## 2. Infrastructure pricing — what it costs *you* to run

Per‑unit rates (ap‑south‑1, pay‑per‑use). "Always free" = permanent; "12‑mo" = new‑account only.

| Service | Unit price (approx, Mumbai) | Free allowance |
|---|---|---|
| S3 Standard storage | ~$0.025 / GB‑mo | 5 GB (12‑mo) |
| S3 requests | ~$0.005 / 1k PUT · ~$0.0004 / 1k GET | 2k PUT / 20k GET (12‑mo) |
| CloudFront | India egress ~$0.109 / GB · ~$0.012 / 10k req | **1 TB + 10M req/mo (always)** |
| Lambda | $0.20 / 1M req · $0.0000166667 / GB‑s (Arm ~20% less) | **1M req + 400k GB‑s/mo (always)** |
| DynamoDB on‑demand¹ | ~$0.71 / 1M writes · ~$0.14 / 1M reads · ~$0.285 / GB‑mo | 25 GB storage (always) |
| Cognito | per monthly active user | **50,000 MAU (always)** |
| SES² | $0.10–$0.16 / 1,000 emails | $200 AWS credits (6‑mo) |
| Bedrock (Claude Haiku‑class)³ | ~$1 in / ~$5 out per 1M tokens (batch −50%) | — |
| Route 53 | $0.50 / hosted zone‑mo · $0.40 / 1M queries | — |
| ACM / SSM standard | free | — |
| Data transfer out | first 100 GB/mo free, then ~$0.109 / GB | 100 GB/mo (always) |

¹ DynamoDB on‑demand dropped ~50% on 1 Nov 2024 ([AWS blog](https://aws.amazon.com/blogs/database/new-amazon-dynamodb-lowers-pricing-for-on-demand-throughput-and-global-tables)). Mumbai runs ~10–14% above us‑east‑1.
² SES free tier ended for new accounts (Jul 2026); default **Essentials $0.16/1k**, à‑la‑carte **$0.10/1k** ([SES pricing](https://aws.amazon.com/ses/pricing/)).
³ Bedrock Claude Haiku 4.5 ≈ $1/$5, Sonnet ≈ $3/$15 per 1M tokens; regional endpoints ~10% above global; batch −50% ([Bedrock pricing](https://aws.amazon.com/bedrock/pricing/)).

### Monthly bill by scale (realistic)

Assumes a modest AI mix (avg user runs ~20 AI actions/mo, ~3k input + ~1k output tokens each) on
Haiku‑class. "Active user" = actually logs in that month.

| Scale | Compute + data + CDN | Storage (docs) | Email | **AI (Bedrock)** | **≈ Total / mo** |
|---|---|---|---|---|---|
| **You (1)** | $0 (free tier) | ~$0 | $0 | ~$0 | **$0–1** (+$0.50 if custom domain) |
| **100 active** | ~$0–3 | ~$1 | ~$0.10 | ~$16 | **~$20** |
| **1,000 active** | ~$15–30 | ~$5–10 | ~$1 | **~$160** | **~$180–200** |
| **10,000 active** | ~$150–350 | ~$30–60 | ~$8 | **~$1,600** | **~$1,800–2,000** |

**The headline:** servers are cheap; **AI is ~80–90% of the bill at scale**. Everything else stays in
pennies/dollars for a long time. That single fact drives the pricing model below — AI must be *priced
through*, not absorbed.

**Levers to cut the AI line:** Bedrock **batch** (−50%) for non‑interactive jobs (roadmaps, digests);
cache/reuse generations; default to **Haiku**, reserve Sonnet for "deep" actions; cap free‑tier AI and
sell top‑ups.

---

## 3. Product pricing — what *you* charge (pay‑per‑use + tiers)

Open‑core + a usage‑metered AI credit, so heavy users pay for the cost they create. INR headline, USD
for global (Dodo handles both).

### The 70 / 30 rule (your margin target)

Your rule: **AWS run-cost ≤ 30% of revenue, gross margin ≥ 70%.** For any metered unit,
**price = run-cost ÷ 0.30** (so margin = price − cost ≥ 70% of price). Since §2 shows infra is pennies
and **AI is ~80–90% of cost at scale**, in practice this is **price ≈ AI-cost ÷ 0.30** — which you can
only hold if you **meter AI per action off the real Bedrock bill** and price every unit from that
number, never a guess.

**Per-action cost basis** (Haiku-class, the §2 mix of ~3k in + ~1k out tokens): ≈ **$0.008/action**
(~**₹0.70**); with Bedrock **batch** ≈ **₹0.35**. To satisfy 70/30, a sold AI action must price at
**≥ ₹0.70 ÷ 0.30 ≈ ₹2.3** (≈ ₹1.2 batched).

> ⚠️ **Reprice the top-up.** The old ₹99 / 500-action top-up works out to **₹0.20/action — below even
> your ₹0.70 cost**, ~11× under the margin-safe ₹2.3. Fix it before launch: price top-ups at
> measured cost ÷ 0.30 (≈ **₹2.3/action** interactive, **₹1.2** batched) — e.g. **₹249 / 100 actions**
> (~72% margin) — or shrink the per-action token budget so the cost basis itself drops.

**The fixed-cost floor.** This is a *per-user marginal* rule, so it breaks below ~50–100 paying users,
where fixed dollars (Route 53 $0.50/mo, any always-on piece) dominate and margin is just whatever's
left — fine, it's a rounding error. The 70/30 math is what keeps you honest **once AI volume is the
bill.**

| Plan | Price | Who | Gets |
|---|---|---|---|
| **Self‑host** | **Free (MIT)** | Tinkerers, privacy‑first | Full app, your AWS + your AI key. Community support. |
| **Free (hosted)** | **₹0** | Everyone, to try | Local‑first storage, 1 workspace, **50 AI actions/mo**, 100 MB docs, no job‑crawl. |
| **Pro** | **₹599 / mo** (~$7) or **₹5,990 / yr** | The core customer | Cloud sync + backup, **1,000 AI actions/mo**, résumé tailoring, roadmap, **100 job‑crawls/mo**, 10 GB docs, priority email. |
| **AI credit top‑up** | **reprice — see 70/30 rule** (was ₹99/500) | Power users past the cap | Pure pay‑per‑use overflow — tracks real Bedrock cost + margin. |
| **Teams** *(later)* | ~₹449 / seat / mo | Managers, mentors | Shared catalogs, review digests, SSO. |
| **Early‑bird lifetime** *(launch only)* | **₹2,999 one‑time** (first ~200) | Bootstrapping | Pro forever. Caps CAC, funds the build, seeds testimonials. |

**Unit economics:** a Pro user's AI actions cost you roughly **₹60–150/mo** in Bedrock + pennies of
infra, on **₹599** revenue → ~75–85% gross margin. Top‑ups stay margin‑positive even for the heaviest
users.

**Why Dodo over raw Stripe:** as a solo founder in India selling globally, a **Merchant of Record**
collects and remits GST/VAT/sales‑tax worldwide for you and handles chargebacks — you skip registering
for tax in dozens of countries. Keep Stripe as the fallback rail.

---

## 4. Go‑to‑market strategy

### Positioning
> **"Log your work. Get your next job."** A daily work journal that turns into your résumé and your
> career plan — instead of scrambling to remember what you did when a recruiter calls.

Category: "brag doc" / work journal **×** résumé builder **×** career planner — three things people
cobble together from Notes, Google Docs and Canva, unified and made useful by AI.

### Ideal customer (ICP)
Ambitious individual contributors who **change jobs every 1.5–3 years** and hate résumé season:
software engineers first (they live on GitHub and will self‑host), then designers, PMs, data,
consultants. Secondary: bootcamp grads and career‑switchers who need a roadmap.

### Wedge
The **daily log is the habit**; résumé + job‑switch readiness is the **payoff**. Nothing else makes
"what did I accomplish this quarter" fall out of a 60‑second daily note. Lead with the log, upsell the
AI résumé the first time they need one.

### Channels (ranked for a solo founder)
1. **Open source as top‑of‑funnel.** The GitHub repo is marketing: stars, "deploy your own", HN/Reddit
   credibility, and a trust signal ("your career data, your server"). Self‑hosters evangelize and
   often convert to hosted once they tire of babysitting AWS.
2. **Content/SEO moat.** Evergreen posts: *"How to keep a brag doc," "Engineer résumé bullets that
   land," "Should I switch jobs? a readiness checklist."* Each ends in the product; compounds for years.
3. **Build‑in‑public** on X/LinkedIn — ship logs, metrics, revenue. On‑brand (the product *is* logging
   work in public), cheap, founder‑led.
4. **Launches:** Product Hunt, Hacker News ("Show HN: open‑source career workspace"), r/ExperiencedDevs,
   r/cscareerquestions, dev.to.
5. **Loops:** public, shareable résumé/portfolio pages (every share is an ad); referral credits
   (give/get AI actions); templates.

### 90‑day launch plan
- **Weeks 1–4:** ship hosted MVP (log + résumé + AI tailor) on AWS; open‑source the repo with real
  self‑host docs; stand up the newsletter.
- **Weeks 5–8:** 8–10 SEO posts; build‑in‑public cadence; 50 beta users from communities; early‑bird
  lifetime deal.
- **Weeks 9–12:** Show HN + Product Hunt; turn on Pro; public roadmap; first 20 paying users.

### North‑star & guardrail metrics
- **North star:** *weekly active loggers* (people who wrote ≥1 entry this week) — the habit that drives
  everything downstream.
- Activation: first entry within 10 min of signup. Retention: 4‑week logging streak. Revenue:
  free→Pro conversion (target 3–5%). Moat: GitHub stars + self‑host installs.

### Moat
Switching cost grows with every logged entry (your history lives here), the open‑source trust angle,
compounding SEO, and an AI layer that improves as it learns from *your* log.

---

## 5. Engagement — email, newsletter, push & journeys

Keep the jobs (and their sending reputations) separate. **One AWS caveat for late 2026:** Amazon
Pinpoint reached **end of support on 30 Oct 2026**, so journeys are now yours to build — AWS points
email at SES, push at End User Messaging, and journeys at Amazon Connect (which doesn't fully cover
them yet). That's fine: a journey is a few Lambdas (below).

**Transactional (the product talks to the user)** — start on **Resend** (great DX, free ~3k/mo), move
high volume to **SES** ($0.10–0.16/1k) once past the credits.
- Magic‑link / sign‑in codes (Cognito can hand off to SES).
- **Weekly digest:** "Here's what you logged this week" + streak + one suggested next move. The core
  retention loop — generate with Bedrock **batch** (cheap), send Sunday evening.
- Nudges: broken streak, "you haven't tailored a résumé for *Target* yet," cert deadline.
- Lifecycle drip (days 0/1/3/7): onboarding → first résumé → upgrade nudge.

**Newsletter (audience / top‑of‑funnel)** — a career‑growth publication, e.g. **"The Brag Doc"**:
short weekly piece on logging work, résumés, switching, salary. Tool: Resend + React Email, or
Buttondown/ConvertKit for built‑in subscriber management. Every blog post offers it. Segment by plan
(free / Pro / self‑host) for relevant upgrade mail. Double opt‑in, one‑click unsubscribe, and warm the
domain gradually (SPF + DKIM + DMARC from day one).

**Push notifications** — use **AWS End User Messaging Push** (or **SNS** with Webpush/FCM platform
endpoints): APNs for iOS + Safari, **FCM HTTP v1** for Android + web. One fan-out serves web, iOS and
Android. Uses: streak reminders, "your résumé is one tap from recruiter-ready," cert deadlines — mirror
the email nudges, opt-in only, with per-channel preferences the user controls. Not Pinpoint (retired);
legacy FCM server keys are gone — use the FCM v1 service-account JSON.

**Journeys (self-built)** — a small state machine you own and configure from §8's admin panel:
**EventBridge Scheduler + Step Functions + Lambda + SES/push.** A journey is a row of steps
(wait → send → branch on an event). Ship first: onboarding drip (day 0/1/3/7), broken-streak win-back,
free→Pro upgrade nudge, trial-ending, and the Sunday weekly digest. Every send honours
unsubscribe/preferences and logs to the admin analytics view (§8).

---

## 6. Open source & GitHub — self‑host, full docs

### License
Recommend **MIT for the core app** (maximum adoption; the hosted cloud is the business), with the few
commercial bits (billing, team SSO, hosted ops) in a separate private package. If stopping a SaaS
clone is a real worry, use **AGPL‑3.0** for the core instead — it still allows self‑hosting but forces
anyone offering it as a service to open their changes. **Pick MIT unless a clone is a genuine fear.**

### Repo shape
```
flexmywork/
├─ README.md            # what it is, screenshots, "Deploy your own" button
├─ LICENSE              # MIT (or AGPL-3.0)
├─ web/                 # plain HTML/CSS/JS frontend
├─ api/                 # Lambda handlers (TypeScript)
├─ infra/               # SST (or SAM/Terraform) — the whole stack as code
├─ docs/                # self-host guide, architecture, configuration, FAQ
├─ .github/workflows/   # CI + deploy via OIDC
├─ CONTRIBUTING.md  CODE_OF_CONDUCT.md  SECURITY.md
└─ .env.example         # every variable, documented
```

### Self‑host, start to finish (`docs/self-host.md`)

**Prerequisites**
- An AWS account (ap‑south‑1 or any region), Node 20+, AWS CLI configured (`aws configure`, an
  IAM user/role with admin or the scoped policy in `infra/`).
- Optional for AI: Bedrock model access **or** an Anthropic API key. Optional for crawling: a Firecrawl
  key. Without these, AI/crawl features degrade gracefully (the app already ships local fallbacks).

**Steps**
```bash
# 1. Get the code
git clone https://github.com/<you>/flexmywork && cd flexmywork
npm install

# 2. Configure — copy and fill in
cp .env.example .env
#   AWS_REGION=ap-south-1
#   APP_DOMAIN=flexmywork.yourdomain.com         # optional
#   BEDROCK_MODEL_ID=... | ANTHROPIC_API_KEY=...  # optional (AI)
#   FIRECRAWL_API_KEY=...                         # optional (job crawl)
#   SES_FROM="you@yourdomain.com"                 # optional (email)

# 3. Deploy the whole stack (S3 + CloudFront + Cognito + Lambda + DynamoDB)
npx sst deploy --stage prod
#   → prints your CloudFront URL (and wires the custom domain if APP_DOMAIN is set)

# 4. Open that URL, create your account. Done.
```

**Run locally** (no AWS): `npx sst dev` with DynamoDB Local in Docker, or just open `web/index.html`
for the local‑first UI (data stays in your browser via localStorage/IndexedDB).

**Teardown:** `npx sst remove --stage prod` deletes everything so you're billed nothing.

Also ship: a **"Deploy to AWS" one‑click** (CloudFormation `Launch Stack` URL), an **architecture doc**
(the §1 flow), a **configuration reference** (every env var, default, effect), and an **FAQ** ("Is my
data private?" → yes, your bucket/table; "What's the AWS cost?" → link §2).

### Support & the free→paid bridge
- **Self‑host / Free:** GitHub Issues + Discussions, community‑supported; the docs do the heavy lifting.
- **Pro / hosted:** priority email, we run and back up the infra, AI/crawl included — pitch: *"we'll
  host it so you don't babysit AWS."* The README links straight to hosted sign‑up.
- Public **roadmap** (GitHub Projects), `good-first-issue` labels to pull contributors, and a
  `SECURITY.md` disclosure contact (career data is sensitive — say how you handle it).

---

## 7. Security & privacy (also a GTM trust point)

Lean, but non‑negotiable for career/document data:
- **Private S3, Block Public Access ON;** files served only via short‑lived **pre‑signed URLs** — never
  a public object. Documents keyed `userId/…`.
- **Encrypt** at rest (SSE‑S3/KMS) and in transit (ACM + CloudFront HTTPS‑only, HSTS). Choose the S3 model deliberately — **SSE-S3** (AES-256, free) is the sane default; **SSE-KMS, one key per tenant** adds per-user isolation + a CloudTrail audit trail (~$1/key-mo, worth it only for a paid "vault" tier); **client-side / end-to-end** (you hold no key) is the strongest "we can't read your data" claim **but blocks AI and admin inspection** (Bedrock needs plaintext), so reserve E2E for an opt-in private-docs bucket and keep résumé/log data server-encrypted so the AI features still work.
- **Per‑user isolation:** every DynamoDB item partitioned by Cognito `sub`; each Lambda validates the
  JWT and scopes every query to the caller.
- **Least‑privilege IAM** per Lambda (exact table/bucket ARNs, no `*`). **No long‑lived keys** — GitHub
  Actions deploys via **OIDC**.
- **Secrets** in SSM Parameter Store (SecureString); never in the repo (`.env` gitignored, `.env.example`
  documents names only).
- **AWS WAF** on CloudFront for auth + any crawl‑facing endpoints (managed rules + rate‑limit); Shield
  Standard is free.
- **Privacy as a feature:** self‑hosters keep data on their own account; hosted users get a clear
  export + delete path that purges DynamoDB items **and** S3 objects. Put this in the README — it sells.
- **CloudTrail** on; CloudWatch **budget alarm** on AI spend and alarms on auth anomalies.

---

## 8. Admin & control panel — your cockpit, not the AWS console

You run the platform from **your own `/admin`**, not by logging into AWS. It's a Cognito-gated area of
the same app (admin group + **enforced MFA**, a separate `admin.` subdomain, its own WAF rule, and
every action written to an immutable audit log). It reads/writes the same DynamoDB plus a few config
items; it never needs AWS-console access for day-to-day work.

**What it controls**
- **Users & subscriptions** — find a user; see plan, AI usage vs cap, last active; comp a plan, grant
  credits, export/delete a user (GDPR), impersonate for support (logged).
- **Plans & pricing** — tier prices, caps, and the **AI actions/credit** values live as *config*, so you
  retune the 70/30 math (§3) without a deploy. A "what-if margin" readout: current avg Bedrock
  cost/action → the margin each plan actually earns right now.
- **AI governance** — per-plan model (Haiku vs Sonnet), free-tier AI cap, batch on/off, and a global
  **kill-switch + budget guard** if Bedrock spend spikes.
- **Templates** — create/publish **custom résumé & portfolio templates** (and email templates) as data,
  gate them by plan, feature them. Templates double as a growth loop (shareable, "made with Flexmywork").
- **Journeys & newsletter** — define the §5 drip/win-back steps, write & schedule the newsletter, watch
  subscribe/unsubscribe and open/click, manage segments.
- **Marketing & tags (GTM-the-tool)** — manage your **Google Tag Manager / analytics container ID** and
  consent settings per environment from config, plus UTM/referral campaigns — no redeploy to add a
  pixel. (This is GTM the product; the go-to-market plan is §4.)
- **Analytics in-house** — surface the numbers *inside* the panel instead of CloudWatch: signups, WAU
  loggers (your north star), activation, free→Pro conversion, MRR, churn, AI cost/user and realized
  margin. Source = your own events table (+ a PostHog embed, + CloudWatch metrics pulled via API). One
  screen answers "how's the business, and am I still at 70% margin?"

**Keep it safe:** admin is the highest-value target — least-privilege IAM for its Lambdas, no
destructive action without a confirm + audit entry, rate-limits, and alerts on admin logins from new
devices.

---

## 9. Honest take & next steps

- **Cost reality:** at one‑user scale this is **~$0–3/mo** and won't beat your current free
  Vercel+Supabase. You move to AWS for **ownership, the open‑source story, and a clean per‑token cost
  base** — not to save money today. The economics only matter with paying users, and there the model is
  built margin‑positive because **AI is the one cost that scales and it's priced through.**
- **Free credits ($200):** your new account's **$100 + up to $100 earned** credits expire **6 months
  after signup** (the post-Jul-2025 model) — runway to build and launch on, not a permanent subsidy.
  Spend them on dev/staging + the first prod months; don't architect as if they last. Set a **$0 budget
  alarm** so nothing keeps running unnoticed once they're gone.
- **Biggest risk:** AI spend outrunning revenue if free users get too much AI. Mitigate with a hard
  free‑AI cap, Haiku‑by‑default, batch jobs, and caching.
- **Don't prematurely scale infra:** DynamoDB + Lambda + S3 carry you to thousands of users with no
  re‑architecture.

### Suggested build order
1. **Infra skeleton** (`infra/` SST: S3 + CloudFront + Cognito + Lambda + DynamoDB) deploys an empty app.
2. **Port the app to plain HTML/CSS/JS**, keep local‑first; wire Cognito auth + a `save/load` Lambda.
3. **AI via Bedrock** behind a metered wrapper (count actions, enforce the plan cap).
4. **Payments (Dodo)** + plan gating; **SES** transactional + weekly digest.
5. **Open‑source the repo** with the §6 docs; stand up the newsletter + first SEO posts.
6. **Launch** (Show HN / Product Hunt), turn on Pro, publish the roadmap.

---

### Sources & caveats
Prices are early‑2026 estimates for **ap‑south‑1** and change often — verify in the
[AWS Pricing Calculator](https://calculator.aws). Key references:
[Bedrock pricing](https://aws.amazon.com/bedrock/pricing/) ·
[Lambda pricing](https://aws.amazon.com/lambda/pricing/) ·
[DynamoDB on‑demand](https://aws.amazon.com/dynamodb/pricing/on-demand) and its
[2024 price cut](https://aws.amazon.com/blogs/database/new-amazon-dynamodb-lowers-pricing-for-on-demand-throughput-and-global-tables) ·
[S3 pricing](https://aws.amazon.com/s3/pricing/) ·
[CloudFront pricing](https://aws.amazon.com/cloudfront/pricing/) ·
[Cognito pricing](https://aws.amazon.com/cognito/pricing/) ·
[SES pricing](https://aws.amazon.com/ses/pricing/) ·
[Route 53 pricing](https://aws.amazon.com/route53/pricing/).
Model names/rates (incl. "Haiku 5.5"‑class) shift frequently; treat token prices as directional and
reconfirm before pricing a plan.
