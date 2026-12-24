// Checks the built site before it is published: the things that silently break SEO.
//   node scripts/check-site.mjs apps/web/dist production
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const [dir = 'dist', env = 'production'] = process.argv.slice(2);
const live = env === 'production';
const problems = [];
const need = (ok, msg) => { if (!ok) problems.push(msg); };

for (const f of ['index.html', '404.html', 'robots.txt', 'sitemap-index.xml', 'llms.txt', 'llms-full.txt', 'og.png', 'favicon.ico', 'site.webmanifest'])
  need(existsSync(join(dir, f)), `missing ${f}`);

const html = readFileSync(join(dir, 'index.html'), 'utf8');
const pick = (re) => (html.match(re) || [])[1] || '';
const title = pick(/<title>([^<]*)<\/title>/);
const desc = pick(/<meta name="description" content="([^"]*)"/);
const robots = pick(/<meta name="robots" content="([^"]*)"/);
need(title.length >= 20 && title.length <= 65, `title should be 20 to 65 characters, is ${title.length}`);
need(desc.length >= 80 && desc.length <= 165, `description should be 80 to 165 characters, is ${desc.length}`);
need(pick(/<link rel="canonical" href="([^"]*)"/) === 'https://www.flexmywork.com/', 'canonical must be https://www.flexmywork.com/');
need((html.match(/<h1[\s>]/g) || []).length === 1, 'the page needs exactly one h1');
need(/property="og:image" content="https:\/\/www\.flexmywork\.com\/og\.png"/.test(html), 'og:image missing');
need(live ? robots.startsWith('index') : robots.startsWith('noindex'), `robots meta is "${robots}" for ${env}`);

const types = [];
for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
  try { const d = JSON.parse(m[1]); for (const n of d['@graph'] || [d]) types.push(n['@type']); }
  catch { problems.push('a JSON-LD block does not parse'); }
}
for (const t of ['Organization', 'WebSite', 'WebPage', 'SoftwareApplication', 'FAQPage', 'VideoObject'])
  need(types.includes(t), `JSON-LD ${t} missing`);

const robotsTxt = existsSync(join(dir, 'robots.txt')) ? readFileSync(join(dir, 'robots.txt'), 'utf8') : '';
need(live ? /Sitemap: https:\/\/www\.flexmywork\.com\/sitemap-index\.xml/.test(robotsTxt) : /Disallow: \/\s*$/m.test(robotsTxt), `robots.txt is wrong for ${env}`);
need(!/<img(?![^>]*\balt=)[^>]*>/.test(html), 'an <img> has no alt text');

if (problems.length) { console.error(`Site check failed (${env}):\n- ` + problems.join('\n- ')); process.exit(1); }
console.log(`Site check passed (${env}): ${types.length} structured data nodes, title ${title.length} chars, description ${desc.length} chars.`);
