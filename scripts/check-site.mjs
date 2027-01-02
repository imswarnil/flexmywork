// Checks the built site before it is published: the things that silently break SEO.
//   node scripts/check-site.mjs apps/web/dist production
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { RESERVED } from '../services/app/src/names.mjs';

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
need(pick(/<link rel="canonical" href="([^"]*)"/) === 'https://flexmywork.com/', 'canonical must be https://flexmywork.com/');
need((html.match(/<h1[\s>]/g) || []).length === 1, 'the page needs exactly one h1');
need(/property="og:image" content="https:\/\/flexmywork\.com\/og\.png"/.test(html), 'og:image missing');
need(live ? robots.startsWith('index') : robots.startsWith('noindex'), `robots meta is "${robots}" for ${env}`);

const types = [];
for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
  try { const d = JSON.parse(m[1]); for (const n of d['@graph'] || [d]) types.push(n['@type']); }
  catch { problems.push('a JSON-LD block does not parse'); }
}
for (const t of ['Organization', 'WebSite', 'WebPage', 'SoftwareApplication', 'FAQPage'])
  need(types.includes(t), `JSON-LD ${t} missing`);

const robotsTxt = existsSync(join(dir, 'robots.txt')) ? readFileSync(join(dir, 'robots.txt'), 'utf8') : '';
need(live ? /Sitemap: https:\/\/flexmywork\.com\/sitemap-index\.xml/.test(robotsTxt) : /Disallow: \/\s*$/m.test(robotsTxt), `robots.txt is wrong for ${env}`);
need(!/<img(?![^>]*\balt=)[^>]*>/.test(html), 'an <img> has no alt text');

// Every page, not only the homepage. A page meant for search has one h1, a title and a description of a
// sane length, a canonical link to its own address (no slash at the end), a place in the sitemap, and
// structured data that parses. Pages kept out of search (404, unsubscribe, /brand/) must say noindex.
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : p.endsWith('.html') ? [p] : []; });
const sitemap = existsSync(join(dir, 'sitemap-0.xml')) ? [...readFileSync(join(dir, 'sitemap-0.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]) : [];
const text = (h) => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ');
const pages = [];

// One word after the address is a person's page unless it is a name of ours (services/app/src/names.mjs), so every
// folder at the top of the site must be in that list: a page that is not could be taken as somebody's handle.
for (const name of readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory() || f.endsWith('.html')).map((f) => f.replace(/\.html$/, '')))
  need(!/^[a-z0-9-]{3,30}$/.test(name) || RESERVED.has(name), `/${name} is not in services/app/src/names.mjs: add it to SITE`);
// A person's page is the same file for everyone, so it holds nothing about anyone, and nothing that runs or styles from inside it.
const person = existsSync(join(dir, 'p/index.html')) ? readFileSync(join(dir, 'p/index.html'), 'utf8') : '';
need(person && !/<script(?![^>]*\ssrc=)|<style|\sstyle=|\son\w+=/i.test(person) && /http-equiv="Content-Security-Policy" content="default-src 'none'/.test(person), 'p/index.html is missing, or has something inline');
for (const [, file] of person.matchAll(/(?:src|href)="\/(p\/[^"?]+)/g)) need(existsSync(join(dir, file)), `p/index.html asks for ${file}, which is not there`);
need(!/name="robots"/.test(person), 'p/index.html must not say noindex itself: its script does, unless the person wants to be found');
need(!existsSync(join(dir, 'p/preview.html')), "p/preview.html is the app's own and does not belong on the site");
for (const file of walk(dir)) {
  const page = readFileSync(file, 'utf8');
  const at = (re) => (page.match(re) || [])[1] || '';
  const path = file.slice(dir.length).replace(/\\/g, '/').replace(/\/?index\.html$/, '').replace(/\.html$/, '');
  const url = 'https://flexmywork.com' + (path || '/');
  if (path === '/p') continue;
  const hidden = /^\/(404|unsubscribe|brand|roadmap)(\/|$)/.test(path);
  const meta = at(/<meta name="robots" content="([^"]*)"/);
  if (hidden) {
    need(meta.startsWith('noindex'), `${path}: must be noindex`);
    need(!sitemap.includes(url), `${path}: must not be in the sitemap`);
    continue;
  }
  pages.push(url);
  const t = at(/<title>([^<]*)<\/title>/), d = at(/<meta name="description" content="([^"]*)"/);
  need(t.length >= 20 && t.length <= 70, `${path || '/'}: title should be 20 to 70 characters, is ${t.length}`);
  need(d.length >= 80 && d.length <= 165, `${path || '/'}: description should be 80 to 165 characters, is ${d.length}`);
  need(at(/<link rel="canonical" href="([^"]*)"/) === url, `${path || '/'}: canonical must be ${url}`);
  need((page.match(/<h1[\s>]/g) || []).length === 1, `${path || '/'}: needs exactly one h1`);
  need(/<html lang="en"/.test(page), `${path || '/'}: <html lang> missing`);
  need(/property="og:image" content="https:\/\/flexmywork\.com\//.test(page) && /name="twitter:card"/.test(page), `${path || '/'}: link preview tags missing`);
  need(!/<img(?![^>]*\balt=)[^>]*>/.test(page), `${path || '/'}: an <img> has no alt text`);
  need(!/<style[\s>]/.test(page.slice(0, page.indexOf('</head>'))), `${path || '/'}: CSS written into the page head (it belongs in a stylesheet)`);
  if (live) need(sitemap.includes(url), `${path || '/'}: not in the sitemap`);
  const seen = text(page);
  for (const m of page.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    let nodes;
    try { const d2 = JSON.parse(m[1]); nodes = d2['@graph'] || [d2]; } catch { problems.push(`${path || '/'}: a JSON-LD block does not parse`); continue; }
    for (const n of nodes) {
      need(!n.aggregateRating && !n.review, `${path || '/'}: no ratings or reviews in structured data`);
      // what search engines are told must be on the page, word for word
      const said = n['@type'] === 'FAQPage' ? n.mainEntity.flatMap((q) => [q.name, q.acceptedAnswer.text])
        : n['@type'] === 'HowTo' ? n.step.flatMap((st) => [st.name, st.text]) : [];
      for (const line of said) need(seen.includes(line.replace(/\s+/g, ' ')), `${path || '/'}: ${n['@type']} text is not on the page: "${line.slice(0, 50)}"`);
    }
  }
}
if (live) for (const u of sitemap) need(pages.includes(u), `sitemap lists ${u}, which is not a page`);

// The two files for AI assistants name every post.
const llms = ['llms.txt', 'llms-full.txt'].map((f) => (existsSync(join(dir, f)) ? readFileSync(join(dir, f), 'utf8') : ''));
for (const u of pages.filter((p) => /\/blog\/./.test(p))) need(llms.every((l) => l.includes(u)), `llms.txt and llms-full.txt must both list ${u}`);
if (live) for (const bot of ['Googlebot', 'Bingbot', 'GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'PerplexityBot', 'Google-Extended', 'Applebot'])
  need(new RegExp(`User-agent: ${bot}\\s`).test(robotsTxt), `robots.txt does not name ${bot}`);

if (problems.length) { console.error(`Site check failed (${env}):\n- ` + problems.join('\n- ')); process.exit(1); }
console.log(`Site check passed (${env}): ${pages.length} pages for search, ${sitemap.length} in the sitemap; homepage has ${types.length} structured data nodes, title ${title.length} chars, description ${desc.length} chars.`);
