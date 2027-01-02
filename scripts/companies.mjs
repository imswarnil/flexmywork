// Builds apps/app/public/companies.json: companies a person can follow by typing a few letters, each with its website and the public list
// of openings its hiring system gives to anyone (services/app/src/boards.mjs reads the same lists).
//   node scripts/companies.mjs            asks every list below once and writes only those that answered with openings, under that company's name
//   node scripts/companies.mjs --try      says what it would do and writes nothing
// Add a line, run it, look at what was left out. A company is never written on trust: a short name can belong to somebody else. Read a few
// openings of a new one yourself too: "porter" and "runway" on Ashby are other companies of that name, and no rule here could tell.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { boardOf, boardOpenings } from "../services/app/src/boards.mjs";

const OUT = join(dirname(dirname(fileURLToPath(import.meta.url))), "apps/app/public/companies.json");
const LINK = { g: (n) => `https://job-boards.greenhouse.io/${n}`, l: (n) => `https://jobs.lever.co/${n}`, a: (n) => `https://jobs.ashbyhq.com/${n}`, s: (n) => `https://careers.smartrecruiters.com/${n}`, w: (n) => `https://apply.workable.com/${n}`, r: (n) => `https://${n}.recruitee.com` };
// Name | website | system:short name there (several to try, with commas) | what it does, in a word or two
const LIST = `
Airbnb|airbnb.com|g:airbnb|Travel
Affirm|affirm.com|g:affirm|Payments
Airtable|airtable.com|g:airtable|Productivity software
Algolia|algolia.com|g:algolia|Search
Anthropic|anthropic.com|g:anthropic|AI
Apollo.io|apollo.io|g:apolloio|Sales software
Asana|asana.com|g:asana|Productivity software
Atlan|atlan.com|a:atlan,l:atlan|Data
Axon|axon.com|g:axon|Public safety
Binance|binance.com|l:binance|Crypto
Bitpanda|bitpanda.com|g:bitpanda|Crypto
Block|block.xyz|g:block|Payments
Bolt|bolt.eu|g:boltv2|Transport
Brex|brex.com|g:brex|Finance software
Calendly|calendly.com|g:calendly|Productivity software
Canonical|canonical.com|g:canonical|Open source
Canva|canva.com|s:Canva,l:canva|Design
Carta|carta.com|g:carta|Finance software
Chime|chime.com|g:chime|Banking
CircleCI|circleci.com|g:circleci|Developer tools
Cloudflare|cloudflare.com|g:cloudflare|Internet infrastructure
ClickUp|clickup.com|a:clickup,g:clickup|Productivity software
Cockroach Labs|cockroachlabs.com|g:cockroachlabs|Databases
Coinbase|coinbase.com|g:coinbase|Crypto
Confluent|confluent.io|a:confluent,g:confluent|Data
Contentful|contentful.com|g:contentful|Content software
Coursera|coursera.org|g:coursera|Education
CRED|cred.club|l:cred|Payments
Cursor|cursor.com|a:cursor,a:anysphere|Developer tools
Databricks|databricks.com|g:databricks|Data
Datadog|datadoghq.com|g:datadog|Monitoring
dbt Labs|getdbt.com|g:dbtlabsinc|Data
Deel|deel.com|a:deel|HR software
Deliveroo|deliveroo.co.uk|a:deliveroo,g:deliveroo|Food delivery
Delivery Hero|deliveryhero.com|s:DeliveryHero|Food delivery
Discord|discord.com|g:discord|Social
DoorDash|doordash.com|g:doordashusa,g:doordash|Food delivery
Dropbox|dropbox.com|g:dropbox|Productivity software
Duolingo|duolingo.com|g:duolingo|Education
Elastic|elastic.co|g:elastic|Search
ElevenLabs|elevenlabs.io|a:elevenlabs|AI
Epic Games|epicgames.com|g:epicgames|Games
Faire|faire.com|g:faire|Online shops
Figma|figma.com|g:figma|Design
Fivetran|fivetran.com|g:fivetran|Data
Flexport|flexport.com|g:flexport|Logistics
Freshworks|freshworks.com|s:Freshworks|Business software
GitLab|gitlab.com|g:gitlab|Developer tools
Glean|glean.com|g:gleanwork|AI
GoCardless|gocardless.com|g:gocardless|Payments
Grafana Labs|grafana.com|g:grafanalabs|Monitoring
Grammarly|grammarly.com|g:grammarly,a:grammarly|Writing
Groww|groww.in|g:groww|Investing
Gusto|gusto.com|g:gusto|HR software
Harness|harness.io|g:harnessinc|Developer tools
HashiCorp|hashicorp.com|g:hashicorp|Internet infrastructure
HelloFresh|hellofresh.com|g:hellofresh|Food delivery
Hightouch|hightouch.com|g:hightouch|Data
HubSpot|hubspot.com|g:hubspotjobs,g:hubspot|Sales software
Hugging Face|huggingface.co|w:huggingface|AI
InMobi|inmobi.com|g:inmobi|Advertising
Instacart|instacart.com|g:instacart|Food delivery
Intercom|intercom.com|g:intercom|Customer support software
JetBrains|jetbrains.com|g:jetbrains|Developer tools
Klaviyo|klaviyo.com|g:klaviyo|Marketing software
Lattice|lattice.com|g:lattice|HR software
LaunchDarkly|launchdarkly.com|g:launchdarkly|Developer tools
Linear|linear.app|a:linear|Productivity software
Lyft|lyft.com|g:lyft|Transport
Meesho|meesho.com|l:meesho|Online shops
Mercury|mercury.com|g:mercury|Banking
Miro|miro.com|g:realtimeboardglobal,g:miro|Design
Mistral AI|mistral.ai|l:mistral,a:mistral|AI
Mixpanel|mixpanel.com|g:mixpanel|Analytics
Modern Treasury|moderntreasury.com|a:moderntreasury,g:moderntreasury|Payments
MongoDB|mongodb.com|g:mongodb|Databases
Monzo|monzo.com|g:monzo|Banking
N26|n26.com|g:n26|Banking
Navan|navan.com|g:tripactions,g:navan|Travel
Netlify|netlify.com|g:netlify|Developer tools
New Relic|newrelic.com|g:newrelic|Monitoring
Notion|notion.so|a:notion,g:notion|Productivity software
Nubank|nubank.com.br|g:nubank|Banking
Okta|okta.com|g:okta|Security
OpenAI|openai.com|a:openai|AI
Opendoor|opendoor.com|g:opendoor|Homes
OYO|oyorooms.com|s:OYO|Travel
PagerDuty|pagerduty.com|g:pagerduty|Monitoring
Palantir|palantir.com|l:palantir|Data
Patreon|patreon.com|a:patreon,g:patreon|Creators
Paytm|paytm.com|l:paytm|Payments
Perplexity|perplexity.ai|a:perplexity|AI
PhonePe|phonepe.com|g:phonepe|Payments
Pinterest|pinterest.com|g:pinterest|Social
Plaid|plaid.com|a:plaid,l:plaid|Payments
Pleo|pleo.io|a:pleo,g:pleo|Finance software
Postman|postman.com|g:postman|Developer tools
Postscript|postscript.io|g:postscript|Marketing software
PostHog|posthog.com|a:posthog|Analytics
Qonto|qonto.com|l:qonto|Banking
Ramp|ramp.com|a:ramp|Finance software
Razorpay|razorpay.com|g:razorpaysoftwareprivatelimited,g:razorpay|Payments
Reddit|reddit.com|g:reddit|Social
Remote|remote.com|g:remotecom|HR software
Replit|replit.com|a:replit|Developer tools
Retool|retool.com|a:retool,g:retool|Developer tools
Rippling|rippling.com|g:rippling,a:rippling|HR software
Riot Games|riotgames.com|g:riotgames|Games
Robinhood|robinhood.com|g:robinhood|Investing
Roblox|roblox.com|g:roblox|Games
Roku|roku.com|g:roku|Streaming
Rubrik|rubrik.com|g:rubrik|Security
Samsara|samsara.com|g:samsara|Connected machines
Scale AI|scale.com|g:scaleai|AI
Shield AI|shield.ai|l:shieldai|Defence
Sigma Computing|sigmacomputing.com|g:sigmacomputing|Analytics
SoFi|sofi.com|g:sofi|Banking
SoundCloud|soundcloud.com|g:soundcloud71,s:SoundCloud|Music
Spotify|spotify.com|l:spotify|Music
Squarespace|squarespace.com|g:squarespace|Websites
Stripe|stripe.com|g:stripe|Payments
SumUp|sumup.com|g:sumup,s:SumUp|Payments
Supabase|supabase.com|a:supabase|Databases
Swiggy|swiggy.com|s:Swiggy|Food delivery
Talkdesk|talkdesk.com|g:talkdesk|Customer support software
The Browser Company|thebrowser.company|a:the-browser-company,a:thebrowsercompany|Internet
Toast|toasttab.com|g:toast|Restaurants
Tripadvisor|tripadvisor.com|g:tripadvisor|Travel
Trade Republic|traderepublic.com|g:traderepublicbank|Investing
Twilio|twilio.com|g:twilio|Communication
Twitch|twitch.tv|g:twitch|Streaming
Udemy|udemy.com|g:udemy|Education
Unity|unity.com|g:unity3d|Games
Upstox|upstox.com|l:upstox|Investing
Upwork|upwork.com|g:upwork|Freelance work
Vercel|vercel.com|g:vercel|Developer tools
Verkada|verkada.com|g:verkada|Security
Vimeo|vimeo.com|g:vimeo|Video
Voi|voi.com|l:voi|Transport
Waymo|waymo.com|g:waymo|Self-driving cars
Webflow|webflow.com|g:webflow|Websites
Wise|wise.com|s:Wise|Payments
Wolt|wolt.com|g:wolt|Food delivery
Workato|workato.com|g:workato|Automation
Yelp|yelp.com|g:yelp|Reviews
Zapier|zapier.com|a:zapier,g:zapier|Automation
Zepto|zepto.com|l:zepto,a:zepto|Groceries
Zscaler|zscaler.com|g:zscaler|Security
ZoomInfo|zoominfo.com|g:zoominfo|Sales software
Ather Energy|atherenergy.com|l:atherenergy,g:atherenergy|Electric vehicles
BharatPe|bharatpe.com|l:bharatpe|Payments
BrowserStack|browserstack.com|g:browserstack|Developer tools
Chargebee|chargebee.com|g:chargebee,l:chargebee|Finance software
CleverTap|clevertap.com|g:clevertap,l:clevertap|Marketing software
Cars24|cars24.com|g:cars24,l:cars24|Cars
Dream11|dream11.com|l:dreamsports,l:dream11|Games
Druva|druva.com|g:druva|Security
Eightfold AI|eightfold.ai|l:eightfold,g:eightfoldai|HR software
Fam|famapp.in|l:fampay,a:fampay|Payments
Gupshup|gupshup.io|l:gupshup,g:gupshup|Communication
Hasura|hasura.io|a:hasura,l:hasura|Developer tools
HackerRank|hackerrank.com|g:hackerrank,l:hackerrank|Hiring software
HighLevel|gohighlevel.com|l:gohighlevel|Marketing software
Jupiter|jupiter.money|l:jupiter-money,l:jupiter|Banking
Khatabook|khatabook.com|l:khatabook|Finance software
LeadSquared|leadsquared.com|l:leadsquared,g:leadsquared|Sales software
Licious|licious.in|l:licious|Groceries
MoEngage|moengage.com|g:moengage,l:moengage|Marketing software
Nykaa|nykaa.com|l:nykaa|Online shops
Observe.AI|observe.ai|g:observeai,l:observeai|AI
Ola|olacabs.com|l:olacabs|Transport
Pine Labs|pinelabs.com|l:pinelabs,l:pine-labs|Payments
Rapido|rapido.bike|l:rapido|Transport
Sarvam AI|sarvam.ai|a:sarvam,a:sarvamai|AI
Scaler|scaler.com|l:scaler|Education
ShareChat|sharechat.com|l:sharechat,g:sharechat|Social
Simpl|getsimpl.com|l:simpl|Payments
Slice|sliceit.com|l:slice,l:sliceit|Banking
smallcase|smallcase.com|l:smallcase|Investing
Spinny|spinny.com|l:spinny|Cars
Sprinklr|sprinklr.com|g:sprinklr|Customer support software
Sprinto|sprinto.com|l:sprinto,a:sprinto|Security
Tata 1mg|1mg.com|l:1mg|Health
ThoughtSpot|thoughtspot.com|g:thoughtspot|Analytics
Turtlemint|turtlemint.com|l:turtlemint|Insurance
Uniphore|uniphore.com|g:uniphore|AI
Urban Company|urbancompany.com|l:urbancompany,g:urbancompany|Home services
Vedantu|vedantu.com|l:vedantu|Education
Whatfix|whatfix.com|l:whatfix,g:whatfix|Business software
Yellow.ai|yellow.ai|l:yellowai,g:yellowai|AI
Zeta|zeta.tech|l:zeta|Banking
Zenoti|zenoti.com|g:zenoti,l:zenoti|Business software
Ajio|ajio.com|l:ajio|Online shops
Mindtickle|mindtickle.com|l:mindtickle|Sales software
Innovaccer|innovaccer.com|l:innovaccer,g:innovaccer|Health
Icertis|icertis.com|l:icertis,g:icertis|Business software
Nium|nium.com|l:nium,g:nium|Payments
Airwallex|airwallex.com|a:airwallex,l:airwallex|Payments
Grab|grab.com|s:Grab|Transport
Ninja Van|ninjavan.co|l:ninjavan|Logistics
Carousell|carousell.com|g:carousell,l:carousell|Online shops
Xendit|xendit.co|l:xendit,g:xendit|Payments
Agoda|agoda.com|g:agoda|Travel
Thoughtworks|thoughtworks.com|g:thoughtworks|Consulting
Endava|endava.com|s:Endava|Consulting
Bosch|bosch.com|s:BoschGroup|Engineering
Visa|visa.com|s:Visa|Payments
Experian|experian.com|s:Experian|Data
Ubisoft|ubisoft.com|s:Ubisoft2|Games
LinkedIn|linkedin.com|s:LinkedIn3|Social
ServiceNow|servicenow.com|s:ServiceNow|Business software
Western Digital|westerndigital.com|s:WesternDigital|Hardware
Devoteam|devoteam.com|s:Devoteam|Consulting
NielsenIQ|nielseniq.com|s:NielsenIQ|Data
Publicis Groupe|publicisgroupe.com|s:PublicisGroupe|Advertising
AbbVie|abbvie.com|s:AbbVie|Health
Eurofins|eurofins.com|s:Eurofins|Health
Nagarro|nagarro.com|s:Nagarro1|Consulting
Turing|turing.com|g:turing,a:turing|AI
Toptal|toptal.com|g:toptal|Freelance work
Automattic|automattic.com|g:automatticcareers,g:automattic|Websites
Buffer|buffer.com|a:buffer|Social
Wikimedia Foundation|wikimediafoundation.org|g:wikimedia|Education
Khan Academy|khanacademy.org|g:khanacademy|Education
Mozilla|mozilla.org|g:mozilla|Internet
Sentry|sentry.io|a:sentry,g:sentry|Monitoring
Sourcegraph|sourcegraph.com|g:sourcegraph91,a:sourcegraph|Developer tools
Temporal|temporal.io|g:temporaltechnologies,a:temporal|Developer tools
Render|render.com|a:render,g:render|Developer tools
Railway|railway.com|a:railway|Developer tools
Cohere|cohere.com|a:cohere,g:cohere|AI
Runway|runwayml.com|g:runwayml|AI
Synthesia|synthesia.io|a:synthesia,g:synthesia|AI
DeepL|deepl.com|a:deepl,g:deepl|AI
Personio|personio.com|g:personio,a:personio|HR software
Celonis|celonis.com|g:celonis|Data
GetYourGuide|getyourguide.com|g:getyourguide|Travel
Blinkist|blinkist.com|g:blinkist|Education
Typeform|typeform.com|a:typeform,g:typeform|Business software
Back Market|backmarket.com|l:backmarket,g:backmarket|Online shops
BlaBlaCar|blablacar.com|l:blablacar,g:blablacar|Transport
Doctolib|doctolib.com|g:doctolib|Health
Alan|alan.com|a:alan,l:alan|Insurance
Contentsquare|contentsquare.com|l:contentsquare,g:contentsquare|Analytics
Ledger|ledger.com|l:ledger,g:ledger|Crypto
Veriff|veriff.com|g:veriff,a:veriff|Security
Pipedrive|pipedrive.com|l:pipedrive,g:pipedrive|Sales software
Revolut|revolut.com|a:revolut,l:revolut|Banking
Checkout.com|checkout.com|g:checkoutcom|Payments
Cleo|meetcleo.com|a:cleo,g:cleoai|Banking
Zopa|zopa.com|l:zopa,g:zopa|Banking
Starling Bank|starlingbank.com|w:starling-bank|Banking
Octopus Energy|octopus.energy|l:octoenergy|Energy
Ocado Technology|ocadogroup.com|g:ocadotechnology|Groceries
Skyscanner|skyscanner.net|g:skyscanner|Travel
Depop|depop.com|g:depop|Online shops
Gymshark|gymshark.com|w:gymshark,g:gymshark|Clothes
Peloton|onepeloton.com|g:peloton|Fitness
Headspace|headspace.com|g:headspace|Health
Calm|calm.com|g:calm|Health
Strava|strava.com|a:strava,g:strava|Fitness
Oura|ouraring.com|g:oura|Health
Whoop|whoop.com|l:whoop|Fitness
Oscar Health|hioscar.com|g:oscar|Insurance
Zocdoc|zocdoc.com|g:zocdoc|Health
Hims & Hers|hims.com|a:hims-and-hers,g:himshers|Health
SpaceX|spacex.com|g:spacex|Space
Rocket Lab|rocketlabusa.com|g:rocketlab|Space
Planet Labs|planet.com|g:planetlabs|Space
Anduril|anduril.com|g:andurilindustries|Defence
Nuro|nuro.ai|g:nuro|Self-driving cars
Lucid Motors|lucidmotors.com|g:lucidmotors|Cars
Warby Parker|warbyparker.com|g:warbyparker|Clothes
Glossier|glossier.com|g:glossier|Beauty
Allbirds|allbirds.com|g:allbirds|Clothes
Etsy|etsy.com|g:etsy|Online shops
StockX|stockx.com|g:stockx|Online shops
The New York Times|nytimes.com|g:thenewyorktimes|News
Vox Media|voxmedia.com|g:voxmedia|News
BuzzFeed|buzzfeed.com|g:buzzfeed|News
Substack|substack.com|a:substack|Creators
Medium|medium.com|l:medium,g:medium|Creators
Charity: water|charitywater.org|g:charitywater|Charity
GiveDirectly|givedirectly.org|g:givedirectly|Charity
`.trim().split("\n").map((l) => { const [name, site, at, about] = l.split("|"); return { name, site, about, at: at.split(",").map((x) => x.split(":")) }; });

const AGENT = "FlexmyworkBot/1.0 (+https://flexmywork.com; checks once that a public list of openings answers)";
const get = async (url) => { try { const r = await fetch(url, { headers: { "user-agent": AGENT, accept: "application/json" }, signal: AbortSignal.timeout(12000) }); return r.ok ? await r.text() : ""; } catch { return ""; } };
const bare = (s) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
/** Is this list really that company's? Greenhouse and SmartRecruiters say whose it is; for the others the jobs themselves must name it. */
async function theirs(c, system, slug, text, board) {
  const wants = bare(c.name.replace(/\b(ai|labs|technology|group|games|health)\b/gi, "")) || bare(c.name), holds = (s) => bare(String(s || "")).includes(wants);
  if (system === "g") { const say = JSON.parse((await get(`https://boards-api.greenhouse.io/v1/boards/${slug}`)) || "{}").name; return holds(say) || (text.toLowerCase().includes(c.site) && `greenhouse says "${say}"`); }
  if (system === "s") return JSON.parse(text).content?.some((j) => holds(j.company?.name));
  const found = boardOpenings(board, text, LINK[system](slug)).slice(0, 20);
  return found.some((o) => holds(o.text)) || text.toLowerCase().includes(c.site) || (system === "w" && holds(JSON.parse(text).name));
}
async function look(c) {
  let why = "no list answered";
  for (const [system, slug] of c.at) {
    const link = LINK[system](slug), board = boardOf(link);
    if (!board) { why = `not an address we read: ${link}`; continue; }
    const text = await get(board.list), found = text ? boardOpenings(board, text, link) : [];
    if (!found.length) continue;
    const whose = await theirs(c, system, slug, text, board).catch(() => false);
    if (!whose) { why = `${link} seems to be somebody else's`; continue; }
    return { row: [c.name, c.site, link, c.about], n: found.length, note: typeof whose === "string" ? whose : "" };
  }
  return { why };
}
const out = [], left = [];
let next = 0;
await Promise.all(Array.from({ length: 16 }, async () => { while (next < LIST.length) { const c = LIST[next++], got = await look(c); if (got.row) { out.push(got.row); if (got.note) console.log(`look at ${c.name}: ${got.note}`); } else left.push(`${c.name}: ${got.why}`); } }));
out.sort((a, b) => a[0].localeCompare(b[0], "en"));
console.log(`${out.length} of ${LIST.length} answered.\nLeft out:\n  ${left.sort().join("\n  ")}`);
if (!process.argv.includes("--try")) writeFileSync(OUT, `[\n${out.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`);
