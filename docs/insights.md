# Google, and the Insights page

Two things need something made in Google Cloud: **Continue with Google** in the app, and the **Insights** page of the console, which reads
Google Search Console and Google Analytics. Both can live in one Google Cloud project. Nothing here costs money. PostHog has a key of its own.

## Continue with Google

1. In [Google Cloud](https://console.cloud.google.com) make a project, such as `flexmywork`.
2. **Google Auth Platform**, Branding: the name Flexmywork, a support email, the logo, `https://flexmywork.com`, its privacy page and terms,
   and the authorised domains `flexmywork.com` and `amazoncognito.com`. Audience: External. Data access: only `openid` and `email`.
3. **Clients**, create one: type *Web application*, authorised redirect URI
   `https://flexmywork.auth.ap-south-1.amazoncognito.com/oauth2/idpresponse`.
4. In this repository, with an administrator profile:
   - `infra/create-signin-check.sh` sets up the check of who may join. It starts **closed**: only people invited from the console.
   - `infra/add-google-signin.sh <client id>` asks for the client secret and keeps it in the user pool.
   - `EXPO_PUBLIC_GOOGLE_SIGNIN=1 scripts/deploy-app.sh` shows the button.
5. In Google's Audience page press **Publish app**, or only the test users you list can come in.
6. When everybody may join: `infra/create-signin-check.sh open`. Back again: `closed`.

Somebody who was invited by email and then comes with Google gets the account they have, not a second one (`services/signin`).

## Insights: Google Search and Google Analytics

1. In the same project, **APIs and services**, switch on the **Google Search Console API** and the **Google Analytics Data API**.
2. **IAM and admin, Service accounts**, create one, such as `insights-reader`. It needs no role in the project. Under Keys add a **JSON** key:
   a file is downloaded. Its address looks like `insights-reader@<project>.iam.gserviceaccount.com`.
3. **Search Console**, Settings, Users and permissions: add that address as **Restricted**. The property is the domain `flexmywork.com`.
   Another one: set `INSIGHTS_SEARCH_SITE` in the admin function's settings (`sc-domain:example.com` or `https://example.com/`).
4. **Google Analytics**, Admin, Property access management: add the address as **Viewer**. Property details shows the property's number.
5. `scripts/set-insights-keys.sh google <the JSON file> <property number>`, then delete the file.

## Insights: PostHog

1. In PostHog, your account's settings, **Personal API keys**: make one with the single right **Query, read**, for this project only.
2. The project's number is in Settings, Project.
3. `scripts/set-insights-keys.sh posthog <project number>` asks for the key.

## What it does with them

The keys may only read, and are kept only in the settings of the admin function. The page is for the owner and the admin group. It shows numbers
and the names of searches, pages and events, never a person. Answers are kept for an hour; **Ask again** asks anew, at most once a minute.
One tool that fails or has no key leaves the others as they are. Take a key away with `scripts/set-insights-keys.sh remove google` or `remove posthog`.
