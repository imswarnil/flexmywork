# The product: app, admin panel, one database

How the pieces fit, what exists today, and how a change reaches people. Most of this is a skeleton
with placeholders: the shape is decided, the features are not built.

## The pieces

| Piece | Where | What it is | State |
| --- | --- | --- | --- |
| Website | `apps/web` | the public site, www.flexmywork.com | live |
| App | `apps/app` | **one** codebase (Expo) that becomes the web app, the iOS app and the Android app | skeleton, four placeholder sections |
| Admin panel | `apps/admin` | for the team only: users, newsletter, email journeys, cases, roadmap votes, money, releases | skeleton, sample numbers, not deployed |
| API | `services/api` | one function: newsletter, wall, scores today; accounts and the log later | live (newsletter part) |
| Data shapes | `packages/shared` | one description of the data that the app, admin and API all use | written, not stored yet |

## One database for web, iOS and Android

The three apps never talk to a database. They all call the same API, and the API owns the data. So
there is one copy of everything, whichever device a person uses.

- Sign-in: Amazon Cognito (email + code, Google and Apple later). Not created yet.
- Data: one DynamoDB table, `flexmywork-app`, laid out in `packages/shared/src/model.ts`. Not created yet.
- Files (documents): an S3 bucket, private, one folder per person. Not created yet.
- The newsletter list stays in `flexmywork-newsletter`, linked to a person by email.
- All of it is pay-per-use: with no users it costs nothing.

## The admin panel

`apps/admin` is a static site whose sections come from one file, `src/sections.ts`. Run it with
`pnpm --filter @flexmywork/admin dev` (port 4400). Every number is a sample until a section is wired
to the API. **It is not deployed, and must not be until it has sign-in**: it will be limited to
people in the Cognito group `admin`, and the API checks that group again on every admin request.

## How a change reaches people

| What changed | How it ships | Time |
| --- | --- | --- |
| Website | merge `staging` into `main` | minutes |
| Web app | the same, once it has its own address (app.flexmywork.com) | minutes |
| App screens, text, logic | over-the-air update (`eas update`): phones fetch it on next open | minutes |
| Anything native (a new permission, a new native library, an Expo upgrade) | a new store build (`eas build`), then `eas submit`, then Apple and Google review | 1 to 3 days |
| API | `scripts/deploy-api.sh`, by hand | minutes |

Versions: the app's version (`0.1.0` in `apps/app/app.json`) is what people see in the store; raise it
for each store release. The build number is counted up by Expo automatically (`eas.json`). Risky
features go out switched off and are turned on for a few people first (feature switches, `Flag` in
the data shapes).

Automatic store deploys come last: a GitHub workflow that runs `eas build --auto-submit` when a
version tag is pushed. It needs the accounts below and one secret (an Expo token), so it is not set up.

## What only the owner can do

- An Expo account (free) to build the phone apps.
- An Apple Developer account (99 USD a year) for the App Store and TestFlight.
- A Google Play developer account (25 USD, once).
- A payments provider, when there is something to sell.

## Build order

1. Sign-in and the app table: a person can write and read their own log (web first).
2. Wire the admin overview and users to real numbers; give the panel sign-in; deploy it.
3. Résumé from the log (the AI part).
4. Phone builds to TestFlight and Play internal testing.
5. Cases, roadmap votes, email journeys, payments: in the order people ask for them.
