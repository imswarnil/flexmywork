// Is the app open to everybody? One word in packages/shared/launch.json. Every page that says so reads it here, so the day it opens one
// file changes and nothing is left that still says "soon". No day is named before it is certain.
import data from '../../../../packages/shared/launch.json';

export const LIVE: boolean = data.open;
/** Staging leads to its own app, so a change is looked at from the homepage on, as a visitor would see it. */
export const APP = (import.meta.env?.PUBLIC_SITE_ENV ?? 'production') === 'staging' ? 'https://staging-app.flexmywork.com' : 'https://app.flexmywork.com';
/** The same app with a made-up person in it: nothing is saved, and no account is needed. */
export const GUEST = `${APP}/?guest=1`;
export const TAG = LIVE ? 'Open now, free to start' : 'Opening soon';
/** Parts that are built and held back. True once the app shows them: a test in apps/app compares this with `state` in its tabs.ts. */
export const OPENED = { ask: false, interview: false, website: false, documents: false };
/** What the first version has, and what is coming. Keep in step with `state` in apps/app/src/constants/tabs.ts. */
export const FIRST = 'a work log that files itself under your companies, projects and skills, resumes built from it and tailored to one job, a search for openings that fit, and a connector for Claude';
export const LATER = 'a place for documents and a website of your own';
export const STATUS = LIVE ? `Open. Anyone can make an account and start for free. The first version has ${FIRST}. Coming later: ${LATER}.` : `Opening soon. Accounts open one by one, and anyone can look around as a guest at ${GUEST}. The first version has ${FIRST}. Coming later: ${LATER}.`;
