// robots.txt is generated so that staging can never be crawled, while production
// welcomes every crawler, search and AI alike.
import type { APIRoute } from 'astro';

const live = (import.meta.env.PUBLIC_SITE_ENV ?? 'production') === 'production';

// /api/public? is what draws a person's page (flexmywork.com/<handle>). A search engine must be able to read it to see
// whether that person wants to be found: the page itself says so, noindex unless they said yes.
const production = `# Flexmywork: everyone is welcome, search engines and AI assistants alike.
# A short description of the site for assistants: https://flexmywork.com/llms.txt
User-agent: *
Allow: /
Disallow: /brand/
Disallow: /unsubscribe
Disallow: /api/
Allow: /api/public?

# Named so there is no doubt: search engines, AI crawlers and assistants may read and quote this site.
User-agent: Googlebot
User-agent: Bingbot
User-agent: Applebot
User-agent: DuckDuckBot
User-agent: GPTBot
User-agent: OAI-SearchBot
User-agent: ChatGPT-User
User-agent: ClaudeBot
User-agent: Claude-User
User-agent: Claude-SearchBot
User-agent: PerplexityBot
User-agent: Perplexity-User
User-agent: Google-Extended
User-agent: Applebot-Extended
User-agent: DuckAssistBot
User-agent: CCBot
User-agent: meta-externalagent
User-agent: Amazonbot
Allow: /
Disallow: /brand/
Disallow: /unsubscribe
Disallow: /api/
Allow: /api/public?

Sitemap: https://flexmywork.com/sitemap-index.xml
`;

const staging = `# Staging: not for indexing.
User-agent: *
Disallow: /
`;

export const GET: APIRoute = () =>
  new Response(live ? production : staging, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
