# Flexmywork

**Log what you did. AI remembers the rest.**

A work log of what you really did, learned and shipped. AI reads it as its memory of you: a résumé
matched to a job, what to study next, your documents found. It never invents.

> **Status:** not open yet. The site at https://www.flexmywork.com is a waitlist. The app follows.

## Structure

```
flexmywork/
├─ apps/web/       # the public site: Astro (static) + Tailwind + GSAP
├─ apps/app/       # the product app, a skeleton: Expo, one codebase for web, iOS and Android
├─ apps/admin/     # the team's admin panel, a skeleton with sample numbers (not deployed)
├─ packages/shared # the shapes of the data, shared by app, admin and API
├─ services/api/   # the newsletter API: signup, preferences, unsubscribe, wall notes, welcome email (one Lambda)
├─ infra/          # environments, CloudFront function, GitHub deploy role template
├─ scripts/        # deploys, the pre-deploy site check, newsletter and wall tools
├─ docs/           # deploying.md, product.md (how the pieces fit), brand.md
└─ web/            # the first plain HTML landing, kept for reference
```

## Run locally

```bash
pnpm install
pnpm dev          # http://localhost:4321
pnpm build && pnpm preview
```

## Branches and deploys

`staging` deploys to the staging site, `main` to production. Work on a feature branch, open a pull
request into `staging`, then one from `staging` into `main`. Details in [`docs/deploying.md`](./docs/deploying.md).

## Contributing and security

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md).

## License

[MIT](./LICENSE).
