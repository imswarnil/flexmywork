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
- **The data.** One DynamoDB table, encrypted, with point-in-time recovery and delete protection.
  The API's role can read and write single rows and the two public lists, nothing else.

The AWS account ID and resource names in this repository are identifiers, not credentials.
