# Contributing

Thank you for wanting to help. This is a small project built by one person, so the process is short.

## Before you start

- For anything bigger than a typo, open an issue first and say what you want to change.
- Security problems go through a private report, not an issue. See [SECURITY.md](./SECURITY.md).

## Working on it

```bash
pnpm install
pnpm dev                              # the site, http://localhost:4321
pnpm --filter @flexmywork/api test    # the API tests (no AWS needed)
pnpm build && pnpm check:site         # what CI runs
```

You do not need an AWS account. The site runs without the API: the waitlist and wall forms report
that the service is not reachable, and the wall keeps notes in your browser.

## Sending a change

1. Fork the repository and branch from `staging`.
2. Keep the change small and say in the pull request what it does and how you checked it.
3. Open the pull request into `staging`. CI builds the site and runs the tests.

The maintainer reviews every pull request. Changes to `.github/`, `infra/`, `scripts/` and
`services/api/` are looked at with extra care because they can affect the AWS account or people's
email addresses. Please do not add new third-party scripts, trackers or services to the site.

## Words

The site speaks plainly: short sentences, no hype. Match the voice that is already there.

## Licence

By contributing you agree that your work is released under the [MIT licence](./LICENSE).
