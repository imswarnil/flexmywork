// What infra/cf-rewrite.js must do, one line each: host, address, and either the file it asks for or the address it
// sends the visitor to. Used by services/app/test/names.test.mjs here, and by infra/publish-rewrite.sh in AWS.
//   node infra/rewrite-cases.mjs <n>        the nth case as an event for `aws cloudfront test-function`, or nothing
//   node infra/rewrite-cases.mjs <n> check  reads the function's answer and says whether it is right
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const SITE = "flexmywork.com", APP = "app.flexmywork.com", STAGING = "staging.flexmywork.com", PAGE = "/p/index.html";
export const CASES = [
  // a person's page
  [SITE, "/asha", PAGE], [SITE, "/asha/", PAGE], [SITE, "/Asha-Rao", PAGE], [SITE, "/a1b", PAGE], [STAGING, "/asha", PAGE],
  // the site's own names always win, and so does what cannot be a handle
  [SITE, "/", "/index.html"], [SITE, "/pricing", "/pricing/index.html"], [SITE, "/pricing/", "/pricing/index.html"], [SITE, "/Pricing", "/Pricing/index.html"], [SITE, "/404", "/404/index.html"],
  [SITE, "/login", "/login/index.html"], [SITE, "/blog/a-post", "/blog/a-post/index.html"], [SITE, "/asha/work", "/asha/work/index.html"], [SITE, "/ab", "/ab/index.html"],
  [SITE, "/a--b", "/a--b/index.html"], [SITE, "/-asha", "/-asha/index.html"], [SITE, "/as_ha", "/as_ha/index.html"], [SITE, "/%61sha", "/%61sha/index.html"], [SITE, `/${"a".repeat(31)}`, `/${"a".repeat(31)}/index.html`],
  [SITE, "/robots.txt", "/robots.txt"], [SITE, "/p/p.css", "/p/p.css"], [SITE, "/p/themes/brutal.css", "/p/themes/brutal.css"], [STAGING, "/p/themes/card.css", "/p/themes/card.css"], [APP, "/p/themes/card.css", "/p/themes/card.css"], [SITE, "/fonts/inter.woff2", "/fonts/inter.woff2"], [SITE, "/unsubscribe.html", "/unsubscribe/index.html"], [SITE, "/api/public", "/api/public"],
  // the leaderboard was at /projects for a few days; in the app that is a page of its own
  [SITE, "/projects", "https://flexmywork.com/leaderboard"], [SITE, "/projects/", "https://flexmywork.com/leaderboard"], [STAGING, "/projects", "https://staging.flexmywork.com/leaderboard"], [APP, "/projects", "/projects/index.html"],
  // where many crawlers look for a sitemap first
  [SITE, "/sitemap.xml", "https://flexmywork.com/sitemap-index.xml"], [SITE, "/sitemap-index.xml", "/sitemap-index.xml"], [APP, "/llms.txt", "/llms.txt"],
  // the older address
  [APP, "/p/asha", "https://flexmywork.com/asha"], [APP, "/p/asha/", "https://flexmywork.com/asha"], [APP, "/p/asha/tracking-api", "https://flexmywork.com/asha#project-tracking-api"],
  [SITE, "/p/asha", "https://flexmywork.com/asha"], [STAGING, "/p/asha", "https://staging.flexmywork.com/asha"], [APP, "/p/preview.html", "/p/preview.html"], [SITE, "/p/", PAGE],
  // the app and the console have no handles, and www has one address
  [APP, "/log", "/log/index.html"], [APP, "/asha", "/asha/index.html"], ["admin.flexmywork.com", "/people", "/people/index.html"], ["www.flexmywork.com", "/asha", "https://flexmywork.com/asha"],
];
export const eventOf = ([host, uri]) => ({ version: "1.0", context: { eventType: "viewer-request" }, viewer: { ip: "192.0.2.1" }, request: { method: "GET", uri, querystring: {}, headers: { host: { value: host } }, cookies: {} } });
/** "" when the answer (a request, or a response that sends the visitor on) is right, else what it was. */
export const wrong = ([, , want], out) => { const got = out?.headers?.location?.value || out?.uri; return got === want ? "" : `${got}, not ${want}`; };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const one = CASES[Number(process.argv[2])];
  if (one && process.argv[3] !== "check") process.stdout.write(JSON.stringify(eventOf(one)));
  if (one && process.argv[3] === "check") {
    const out = JSON.parse(readFileSync(0, "utf8")), bad = wrong(one, out.response || out.request);
    if (bad) { console.error(`${one[0]}${one[1]}: ${bad}`); process.exit(1); }
  }
}
