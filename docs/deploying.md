# Deploying the marketing site

The site in `apps/web` is static. It is built by Astro, stored in a private S3 bucket and served by
CloudFront. There are two environments.

| | Staging | Production |
|---|---|---|
| Branch | `staging` | `main` |
| Address | https://d5iuajm8yhbwa.cloudfront.net | https://www.flexmywork.com |
| Bucket | `flexmywork-web-staging-424052746059` | `flexmywork-web-424052746059` |
| CloudFront | `E6A7N09RR3B5J` | `E3NYV6QR2SS78M` |
| Search engines | blocked (`noindex`, `Disallow: /`) | welcome |
| Waitlist API | none (the form reports an error) | `/api/*` goes to the `flexmywork-subscribe` Lambda |

## How a change travels

1. Branch from `staging`: `git switch -c feature/short-name staging`.
2. Open a pull request into `staging`. CI builds the site both ways and runs `scripts/check-site.mjs`.
3. Merge. The `Deploy site` workflow publishes to staging. Look at it there.
4. Open a pull request from `staging` into `main`. Merge. The same workflow publishes to production.

A fix that cannot wait: branch from `main`, pull request into `main`, then merge `main` back into `staging`.

## By hand

```bash
pnpm deploy:staging
pnpm deploy:production
```

Both use the `flexmywork` AWS profile, build with the right settings, run the site check, upload, and
clear the CloudFront cache. The check stops the deploy if the title, description, canonical address,
robots rules or structured data are wrong.

## What the check and the cache rules do

- `_astro/*` files have a fingerprint in the name and are cached for a year.
- Pages, `robots.txt`, the sitemap and the `llms` files are always revalidated, so a deploy shows at once.
- `/brand/*` pages are for local review and are never uploaded.
- Unknown addresses return the 404 page with a real 404 status.

## How GitHub gets into AWS

The workflow stores no AWS keys. Each deploy job asks GitHub for a short-lived identity token and swaps
it for the role `flexmywork-github-deploy`, which can only write the two site buckets and clear the two
CloudFront caches. The role comes from the CloudFormation stack `flexmywork-github-deploy`
(`infra/github-oidc.yml`) and trusts only this repository's `staging` and `production` environments.
Its ARN is the repository variable `AWS_DEPLOY_ROLE_ARN`. The `production` environment accepts deploys
only from `main`, `staging` only from `staging`.

If the repository is ever deleted and recreated, its ID changes: redeploy the stack with the new name
(the template's header says how to read it).

## The domain

`www.flexmywork.com` is the one public address. DNS is at Hostinger: `www` is a CNAME and the root an
ALIAS, both to `d3qanum1ftbksl.cloudfront.net`. The certificate is in ACM (us-east-1) and renews itself as
long as its two `_…` validation CNAMEs stay in DNS. The CloudFront function `flexmywork-rewrite`
(`infra/cf-rewrite.js`) sends `flexmywork.com` to `www`. The MX records carry the mailbox: leave them alone.
