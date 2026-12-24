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

## One-time setup for GitHub Actions

The workflow has no AWS keys. It assumes a role through GitHub's identity token.

1. An account admin runs the command at the top of `infra/github-oidc.yml` (the everyday deploy user
   is not allowed to create roles).
2. In the GitHub repository, add the variable `AWS_DEPLOY_ROLE_ARN` with the role's ARN.
3. Create two GitHub environments, `staging` and `production`. Limit `production` to the `main` branch
   and, if you want a pause before going live, add yourself as a required reviewer.

## The domain

`www.flexmywork.com` is the one public address. DNS is at Hostinger: `www` is a CNAME and the root an
ALIAS, both to `d3qanum1ftbksl.cloudfront.net`. The certificate is in ACM (us-east-1) and renews itself as
long as its two `_…` validation CNAMEs stay in DNS. The CloudFront function `flexmywork-rewrite`
(`infra/cf-rewrite.js`) sends `flexmywork.com` to `www`. The MX records carry the mailbox: leave them alone.
