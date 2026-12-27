// Names nobody can have as a handle. A person's page is flexmywork.com/<handle>, so a handle must never be the
// name of a page of our own, nor a word a stranger could pass off as us. This is the one list:
//   - the app API refuses these when a handle is chosen (check.mjs), and never reads a page for one (site.mjs)
//   - the app says so while the person types (apps/app/src/components/website/site.ts)
//   - CloudFront always gives these to the site, never to a person's page (infra/build-rewrite.mjs puts them
//     into infra/cf-rewrite.js)
// Adding a page to the site? Add its name to SITE first. The tests and scripts/check-site.mjs stop the build when
// one is missing, and infra/publish-rewrite.sh stops when a person already holds a name that is listed here.
const words = (text) => text.trim().split(/\s+/);

/** The top level of flexmywork.com: its pages, its folders, and the ones likely to come. */
export const SITE = words(`
  404 api blog brand changelog contact email fonts leaderboard logo media pricing privacy roadmap terms unsubscribe
  about account accounts affiliate affiliates announcements app apps archive assets author authors beta billing board bounty business
  careers cases checkout christmas community companies compare connect connector cookies customers dashboard demo developer developers directory
  docs documentation download downloads enterprise events examples explore extension faq features feed feedback film founder founders game games
  gallery go guestbook guide guides handbook help home imprint index info install integrations invite jobs join launch learn legal library
  llms log login logout manifesto marketplace mission mobile new news newsletter offline open-source opensource partners play plan plans podcast press
  preferences preview product products profile profiles pro project projects public recruiters refer referral referrals register releases resources resume resumes robots rss
  sales score scores search security self-host selfhost services settings shop signin sign-in signout sign-out signup sign-up site sitemap sponsor sponsors
  start static status store stories story students subscribe support talks team teams templates thanks themes tools topics tour trust tutorials
  update updates upgrade vendor verify videos volunteer vote votes waitlist wall website websites welcome well-known wiki`);

/** Words that sound like us, like someone with rights, or like a company that did not make the page. */
const OTHERS = words(`
  abuse admin administrator alerts anthropic amazon apple auth aws bot ceo chatgpt claude cloudflare cloudfront compliance customer-service dodo ec2
  engineering everyone facebook flexa flexmywork flex-my-work flexmyjob gemini github gitlab google gmail helpdesk hostinger hostmaster hr human-resources
  instagram linkedin mail marketing meta microsoft moderator moderators noreply no-reply notifications null oauth official openai ops owner password passwords payment
  payments paypal phishing postmaster privacy-policy recovery refund refunds report root s3 safety secure security-team smtp ssl staff staging stripe
  superuser support-team sysadmin system terms-of-service test testing twitter undefined user users username webmaster whatsapp www you your-handle your-name youtube`);

export const RESERVED = new Set([...SITE, ...OTHERS]);
