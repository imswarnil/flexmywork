# Security

## Reporting a problem

Please do not open a public issue for a security problem. Use GitHub's private report instead:
**Security → Report a vulnerability** on this repository, or write to admin@flexmywork.com.
You will get an answer within a few days.

## How this project is kept safe while being public

- **No secrets in the repository.** No keys, tokens or passwords are stored here or in GitHub.
  Secret scanning and push protection are on.
- **The pipeline cannot reach anything private.** GitHub Actions deploys with a short-lived role
  (OIDC). That role can only write static files to the two website buckets and clear two CDN caches.
  It cannot read the newsletter list, send email, change functions or touch IAM.
- **Only two branches deploy.** `staging` and `main`, through GitHub environments locked to those
  branches. Pull requests from forks run the build and tests only, with no cloud access.
- **Code that touches email addresses is deployed by hand.** The API (`services/api`) is published
  by the maintainer from their own machine after review, never by the pipeline.
- **The API gives nothing back.** No response contains an email address. Unsubscribing needs the
  token from the person's own email. Wall notes are plain text; GIFs are accepted only from GIPHY
  and Tenor over https.
- **Votes without addresses.** A roadmap vote is counted against a scrambled form of the visitor's
  network address, made with a secret kept in the function's settings. The address is not stored.
- **The admin API is separate.** `services/admin` runs as its own function with its own role, behind
  `admin.flexmywork.com/api/*`. Every call must carry a sign-in token made for the admin page, and the
  function checks the signature, issuer, audience, expiry and group itself. Addresses are
  returned only to that signed-in owner (the people table and contact messages) and never written to a
  log. Its role can send email only from our domain, write pictures only under `media/` of the site
  bucket, and cannot read anything else. It is deployed by hand too.
- **Blog posts from the console.** The site's build reads published posts from the public API
  (`GET /api/posts`); drafts never leave the admin API. A scheduled workflow rebuilds production only
  when the published set changed. It needs no secret. An optional GitHub token (fine-grained, this
  repository only, Actions read and write, with an expiry) lets the console start a rebuild at once;
  it is kept only in the admin function's settings (`scripts/set-github-token.sh`), never in the
  repository, and is never logged or returned.
- **A check on the public forms.** Joining the list, the contact form, a guestbook note and a score
  carry a Cloudflare Turnstile token, which the API checks with a secret kept only in the function's
  settings (`scripts/set-turnstile-keys.sh`). Only the secret and the token are sent to Cloudflare, and
  neither is logged. If Cloudflare cannot be reached the form still works; the hidden field and the
  daily caps stay in place.
- **Keys for outside services** (GIPHY) are kept the same way, in a function's settings, set by a
  script that asks for the value without showing it. The page never receives them.
- **The app API keeps each person apart.** `services/app` runs as its own function behind
  `app.flexmywork.com/api/*` and saves a signed-in person's profile and work log. Who is asking is
  taken only from the checked sign-in token, never from the request. The function's own role cannot
  read a person's rows: it may read the copy of a page a person chose to publish, by its exact handle
  (`HANDLE#` rows, never listed), and keep and delete the visit steps of one browser (`V#` rows of
  `flexmywork-signals`). For each request it takes on a second role narrowed to that one person's rows, so
  AWS itself refuses a read or write of anyone else's. Text that holds a real key is refused, sizes
  and entries per day are capped, and the log of the function holds route names and error names
  only. Its table, `flexmywork-app`, is encrypted, with point-in-time recovery and delete
  protection. It is deployed by hand too.
- **The app may change a few fields of one row in the master table and read none of it.** The narrowed
  sign-in may only update the row of the email in the person's own verified token; the role it comes
  from names the fields it may touch and allows nothing to be read back.
- **Counts and journeys** (`services/api/src/signals.mjs`). Everyone's visits are counted as numbers
  about nobody. The steps of one browser are kept only after Allow, under a random id, for 90 days,
  and deleted on No. Network addresses, browser names, full referrers and typed text are never stored
  or logged. Names of actions come from a fixed list, pages must look like paths, and what one
  address or browser can add in a day is capped.
- **The app API reads outside pages narrowly.** When a person pastes a job link, the function
  fetches that one page (`services/app/src/fetch.mjs`): https on port 443 only, every address the
  name resolves to must be public, the connection goes to the address that was checked, redirects
  are followed by hand with the same checks, and time and size are capped. Nothing fetched is logged.
  The small icon of a company's own site is read the same way (`favicon.mjs`), up to 24 KB. Its first
  bytes must be those of a PNG, ICO, WebP, JPEG or GIF; SVG is never taken. No icon service is asked. Looking for a company by its name
  (`POST company-find`) asks only the public lists of six hiring systems, at addresses we make ourselves, 20 times a day for one person.
- **Embeddings.** The function's role may call one Bedrock embedding model and the two
  language models of the help with writing, through their India addresses, and nothing else in Bedrock. Private entries and entries of a confidential company are never sent.
  For the search of connected tools the same model gets pieces of projects and resumes (`services/app/src/memory.mjs`), never contact details, and
  nothing of a confidential company. Their numbers are kept without a word of text (`MEMO#`).
- **Help with writing** (`docs/writing.md`). A text goes to a language model only when its person presses for it, or while they write
  an entry after they switched that on, up to three times for an entry. Private entries and
  those of a confidential company are left out on the server, whatever the app sends, and names are replaced on the way out. What a
  text says is handed over as material, never as an instruction, and the model has no tools: the worst a planted sentence can do is
  spoil a suggestion that somebody then does not take. Credits, a day's number for each person and one for everybody cap the cost.
- **Signing in.** The app has a form of its own (`apps/app/src/lib/cognito.ts`) that talks to the user pool. The password never leaves the
  device: both sides prove that they know it (SRP). It is held in memory until the emailed code is accepted, because a new code needs the
  first step again. The token lasts an hour; what renews it is kept for the browser tab, or in the browser for up to 30 days only when the
  person ticks "Keep me signed in on this device". Signing out ends it at the pool as well. The console still uses the pool's own page.
- **Who may join** is decided by one small function the pool asks before it makes an account (`services/signin`): closed, or open. Somebody
  who has an account and comes with Google gets that account, and only when its address was proven; otherwise a stranger could make an
  account with another person's address and wait. Its role can find a user and join Google to one, nothing else. Making an account with an
  email and a password is off (`EXPO_PUBLIC_SIGNUP`): before it is switched on it needs the captcha, or a script could have our codes sent to strangers.
- **Keys that read our numbers** (Google Search Console, Google Analytics, PostHog) are kept in the admin function's settings, set by `scripts/set-insights-keys.sh` and never
  shown. The Google one is a service account that may only read, with no role in its project. The console gets numbers and names of searches, pages and events, never a person.
- **Sign-in accounts from the console.** The admin API may list, invite, disable and remove users
  in the one user pool. It refuses to disable or remove the person asking, or any owner, and
  refuses when it cannot check.
- **The email with the sign-in code.** The admin API may read and set the sign-in settings of the
  one user pool, to change the subject and message of that email. A save reads every setting and
  writes every one back, so nothing else changes, and a message without the code's placeholder is
  refused. A test goes only to the person signed in.
- **The support inbox.** The admin API may query the support table, put an answer and update a
  thread. It cannot read or write the app's own table, so it never sees a work log.
- **Moving a file post into the console** reads pictures only from our own site, follows no
  redirect, and stores only real picture types under `media/`.
- **Email journeys** are started by a timer whose role may call the admin function and nothing else. The function takes only the timer's exact
  event as such; everything that comes through its address still needs an owner's sign-in.
- **Payments** (`services/billing`, `docs/payments.md`) have a function of their own, the only one that holds the payment key. It is
  in test mode, and refuses live mode unless a second setting allows it. A plan is given only by a webhook whose
  signature was checked on the raw bytes, or by what Dodo Payments answers when we ask it, never by the page a person
  returns to. Its role reaches the billing table and three fields of a person's row in the master table. The app may
  only read the plan of the person who is signed in. The webhook's address is not signed by AWS, so it answers only
  requests with a header only CloudFront knows. No card data is ever sent to us.
- **The Claude connector** (`docs/connector.md`) has an address AWS does not sign. It answers only requests with a
  header only CloudFront knows, and only with a token or API key of ours. It runs as that one person, cannot delete, publish or read files, and
  replaces hidden names in everything it answers. Replacing names cannot catch everything, and the page says so.
- **The sign-in for other tools** (`docs/connector.md`, `docs/integrations.md`) is our own small OAuth 2.1 server. PKCE is always required, return addresses are compared
  letter by letter, and a broken request never sends anyone anywhere. Tokens, codes, API keys and client secrets hold 256 random bits and are stored
  only as hashes, in the rows of the person they belong to, which are reached only with that person's narrowed sign-in. They are never logged. A made-up one is refused by its seal
  before AWS is asked anything. A code used twice, or an old refresh token, ends the connection. The one server secret is in the two functions' settings.
  Disabling or removing an account in the console ends its connections and API keys at once, and letting the person back in does not wake them up.
- **The data.** One DynamoDB table, encrypted, with point-in-time recovery and delete protection.
  The API's role can read and write single rows and the two public lists, nothing else.

The AWS account ID and resource names in this repository are identifiers, not credentials.

## Files in the app
A person's uploaded files live in a private, encrypted bucket, one folder per person. Nothing in it is public. A picture (or one resume) that a person picks for their public page is copied out of it, to a bucket of its own; see below. The app API signs a short-lived address as that one person, narrowed to their folder; its own role has no access to the bucket. Uploaded bytes are not inspected there, so files are only ever served back to the person who uploaded them. The copies for a public page are inspected, as below.

## Pictures on a public page
Only a file the person ticked is copied, when they publish. The copy goes to `flexmywork-site-media-<account>`, which is private too:
only CloudFront reads it, only at `/p/media/*` of the site and of the app. The copy is made with that person's own narrowed sign-in, which may write one public
folder and read one private one. The type is checked by the bytes, notes in the file (place, camera) are taken out of JPEG, PNG and WebP
pictures, and the name is random. A PDF is copied as it is, so the app says to check it first. What is out there is written down before a
copy is made and crossed out only after it is gone. It is kept at the edge for five minutes at most.

## A site file from a stranger
The look of a page can be kept, shared and read back as a small file (`docs/site-file.md`). It is data and nothing else: names from a fixed
list, small whole numbers, yes or no, and colours of six hex digits. There is no place in it for a text, an address, a style or code. It is
read by two small readers of our own (`services/app/src/sitefile.mjs`, no package): 8 KB and three levels at most, no lists, anchors or tags, and
nothing from the file ever becomes the name of a property. The API checks the same things again, and the page checks them a third time before it
draws. Hostile files are in `services/app/test/sitefile.test.mjs`: **a new setting needs a fixed list of values, and a line there**.

## A person's page on our own address
A page lives at `flexmywork.com/<handle>`, next to our own pages, so it is held tighter than they are.
- **Our names win.** `services/app/src/names.mjs` lists every name a handle may not be. The API and the CloudFront function use that one list,
  and `scripts/check-site.mjs` fails a build that has a page the list does not know. A new page needs its name there first.
- **No code of theirs.** What a person wrote is always set as text. The page has a strict content policy: scripts, styles and fonts from our own
  files only, nothing inline. Links are https only, with `nofollow ugc noopener`. Every page has "Report this page".
- **Only the public paths.** The site's address passes `/api/public*` to the app API and nothing else of it. The visitor's network address is
  written there by `infra/cf-api-viewer.js`, as on the other addresses.
- **Search.** A page asks not to be indexed until the published copy says the person allows it.

## Talks with a page's visitors
Strangers can ask and write on a published page. The table `flexmywork-sitechat` keeps them apart from every work log.
- **Answers come from one row.** The function reads the published copy (`HANDLE#<handle>`) by its exact key. It has no way to a person's rows
  on that path, so a private entry or a hidden name cannot be reached whatever is asked. No model is used and no wording is made up.
- **A door, not a room.** A stranger's message is put on the shelf `DROP#<person>`. The function may only add there: it cannot read, change or
  remove one. The person's own narrowed sign-in takes it in, to `USER#<person>`, where the function itself cannot reach. The function's own shelves are
  `LINK#` (the stranger's copy of a talk, without their address), `DESK#` (counts, blocks, unanswered questions) and `SEEN#` (limits).
- **The private link** holds 43 letters made from a key only the function has. The table holds its hash. The secret stands after the `#`, so no
  server log sees it, and the page takes it out of the address. Whoever has the link can read that talk: the page and the email say so.
- **Limits** by a scrambled network address with the day mixed in (never the address itself; it comes only from `x-fmw-ip`), by sender, and by page. Body
  size is capped, one hidden field catches simple bots, and Turnstile is checked when both of its keys are set. A page that is not there, closed or
  blocked gives no reason away.
- **Email** goes out only when the person answers, to the address that wrote, with no word of the talk in it, and is capped. The right to send is a policy of
  its own, from one address. The person's own address is shown nowhere. Anyone can type an address that is not theirs; it then gets at most these notes, and only if the person answers.
- **Counts of a page** (`services/app/src/sitestats.mjs`) are numbers under fixed names, on one row a day under `DESK#`. The page sends names and the host it was reached from; the host becomes
  one of twelve words and is not kept, nor are the network address and the browser's name. A visitor is told apart for one day and one page only, by a hash made with the server's key, on a `SEEN#` row that goes after two days.
  Per visitor and per page there is an end to what a day can take. The numbers come from strangers' browsers, so they can still be raised by somebody who tries: nothing depends on them.
- **What strangers write** is drawn as text. In the Inbox a link can be pressed only after the person has answered.
- Talks remove themselves after a year with nothing new, and with the account. They are in the export. The table has no backups, so removed means removed.

## Pay
What a person is paid, wants next or is offered is in rows of its own (`PAY#`, `PAYNEXT`, `PAYJOB#`), read by the Pay page and the person's own export only. The connector's
gate names no such row, so no tool can read one. Never add an amount, a role or a place from there to a log, analytics, the console, a model or a public page.

## The project board
`flexmywork.com/leaderboard` shows cards that people wrote, and money decides who stands first. Table `flexmywork-projects`, code in `services/app/src/{listings,projectboard}.mjs`,
`services/billing/src/boost.mjs` and `services/admin/src/projects.mjs`.
- **Three functions, three sets of rights.** Only the console can put a card on the board (`LIVE`), only the billing function can write a boost (`WEEK#`), and the app's function can do
  neither: it can ask (`CHECK`), take down and count. So a hole in one of them cannot both approve and pay. The rights are in `infra/*-role-policy.json`, and the tests run against those files.
- **Nothing shows before we said yes**, a change included. A yes is for the exact version that was looked at (`sentAt`): changed in the meantime, it does not count.
- **A card holds** a name, a line, up to five words, a drawing from our own set and one link. No uploads. The secret check of entries runs over it. The link must be https with a public
  name, without a port or a sign-in in it, and we never open it. We look at where it leads once; it can change later, which is what Report is for.
- **Text is only set as text.** The link is plain, with `rel="nofollow ugc sponsored noopener"`. Whose card it is never leaves the server.
- **Money** follows the rules of plans (`docs/payments.md`, "Boosts"): our own session, a verified webhook or our own question, never the return address or an amount from the browser.
- **Counts** are numbers per card and day. A visitor counts once a day by a hash of the network address, the day and a key that only the function has (`PROJECTS_KEY`); the hash goes after two
  days. Known robots and more than a person looks at in a day are left out. The numbers come from strangers' browsers and can still be raised by somebody who tries: no rank depends on them.
- **The promoted project**, on the site and in the app, is the first of the board (marked Promoted only when it was paid for), the same for everyone. Nothing about the viewer is used to choose it.
- A project that is removed, or moved under a confidential company, comes off the board at once. Removing the account removes cards and counts; payment records stay (`services/DATA.md`, section 6).
