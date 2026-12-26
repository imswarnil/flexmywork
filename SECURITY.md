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
  read a person's rows: the one thing it may read is the copy of a page a person chose to publish,
  by its exact handle (`HANDLE#` rows, never listed). For each request it takes on a second role narrowed to that one person's rows, so
  AWS itself refuses a read or write of anyone else's. Text that holds a real key is refused, sizes
  and entries per day are capped, and the log of the function holds route names and error names
  only. Its table, `flexmywork-app`, is encrypted, with point-in-time recovery and delete
  protection. It is deployed by hand too.
- **The app API reads outside pages narrowly.** When a person pastes a job link, the function
  fetches that one page (`services/app/src/fetch.mjs`): https on port 443 only, every address the
  name resolves to must be public, the connection goes to the address that was checked, redirects
  are followed by hand with the same checks, and time and size are capped. Nothing fetched is logged.
- **Embeddings.** The function's role may call one Bedrock embedding model and nothing else in
  Bedrock. Private entries and entries of a confidential company are never sent.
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
- **The Claude connector is not switched on.** Its code is in the repository; `infra/create-connector.sh`
  has not been run. It would add an address that AWS does not sign, guarded by a header only
  CloudFront knows and by the person's own token on every call.
- **The data.** One DynamoDB table, encrypted, with point-in-time recovery and delete protection.
  The API's role can read and write single rows and the two public lists, nothing else.

The AWS account ID and resource names in this repository are identifiers, not credentials.

## Files in the app
A person's uploaded files live in a private, encrypted bucket, one folder per person. Nothing in it is public. The app API signs a short-lived address as that one person, narrowed to their folder; its own role has no access to the bucket. Uploaded bytes are not inspected, so files are only ever served back to the person who uploaded them.
