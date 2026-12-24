# Flexmywork

**You did the work. Keep the proof.**

A work log of what you really did, learned and shipped. AI reads it as its memory of you: a résumé
matched to a job, what to study next, your documents found. It never invents.

> **Status:** not open yet. The site at https://www.flexmywork.com is a waitlist. The app follows.

## Structure

```
flexmywork/
├─ apps/web/       # the public site: Astro (static) + Tailwind + GSAP
├─ services/api/   # Lambda handlers: subscribe / unsubscribe (live), wall (not deployed)
├─ infra/          # environments, CloudFront function, GitHub deploy role template
├─ scripts/        # deploy-web.sh and the pre-deploy site check
├─ video/          # film sources (After Effects generator), not part of the site
├─ docs/           # deploying.md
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

## License

[MIT](./LICENSE).
