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
- **Keys for outside services** (GIPHY) are kept the same way, in a function's settings, set by a
  script that asks for the value without showing it. The page never receives them.
- **The app API keeps each person apart.** `services/app` runs as its own function behind
  `app.flexmywork.com/api/*` and saves a signed-in person's profile and work log. Who is asking is
  taken only from the checked sign-in token, never from the request. The function's own role cannot
  read the table. For each request it takes on a second role narrowed to that one person's rows, so
  AWS itself refuses a read or write of anyone else's. Text that holds a real key is refused, sizes
  and entries per day are capped, and the log of the function holds route names and error names
  only. Its table, `flexmywork-app`, is encrypted, with point-in-time recovery and delete
  protection. It is deployed by hand too.
- **The data.** One DynamoDB table, encrypted, with point-in-time recovery and delete protection.
  The API's role can read and write single rows and the two public lists, nothing else.

The AWS account ID and resource names in this repository are identifiers, not credentials.
