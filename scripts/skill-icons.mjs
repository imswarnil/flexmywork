// Builds the app's list of known skills and their pictures from two open icon sets:
//   Devicon (MIT) for developer tools, in colour, and Simple Icons (CC0) for other products, in the brand's colour.
//   npm pack devicon simple-icons, unpack each, then: node scripts/skill-icons.mjs <devicon folder> <simple-icons folder>
// Writes apps/app/public/skills/<slug>.svg and apps/app/src/data/skill-list.json. Nothing here runs when the app is built.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const [dev, simple] = process.argv.slice(2), ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
if (!dev || !simple) { console.error("usage: node scripts/skill-icons.mjs <devicon folder> <simple-icons folder>"); process.exit(2); }
const OUT = join(ROOT, "apps/app/public/skills"), LIST = join(ROOT, "apps/app/src/data/skill-list.json"), MOST = 24_000;

// Not skills, or drawn too heavily to be worth it.
const SKIP = new Set(["ie10", "devicon", "windows8", "clarity", "thealgorithms", "detaspace", "aiassistant", "google", "facebook", "twitter", "linkedin", "behance", "gitter", "msdos", "line", "norg", "npss", "angular", "nuxt", "vitejs", "dot-net"]);
// The name people write, where it is not the one the icon set gives, then other ways to write it.
const NAME = {
  amazonwebservices: ["AWS", "Amazon Web Services", "Amazon AWS"], angularjs: ["Angular", "AngularJS", "Angular.js"], apachekafka: ["Apache Kafka", "Kafka"], apachespark: ["Apache Spark", "Spark", "PySpark"], apacheairflow: ["Apache Airflow", "Airflow"],
  aftereffects: ["After Effects", "Adobe After Effects"], premierepro: ["Premiere Pro", "Adobe Premiere Pro", "Premiere"], photoshop: ["Photoshop", "Adobe Photoshop"], illustrator: ["Illustrator", "Adobe Illustrator"], xd: ["Adobe XD", "XD"],
  c: ["C", "C language", "C programming"], cplusplus: ["C++", "Cpp"], csharp: ["C#", "C Sharp"], fsharp: ["F#"], dotnetcore: [".NET", "dotnet", ".NET Core", "ASP.NET", "ASP.NET Core"], css3: ["CSS", "CSS3"], html5: ["HTML", "HTML5"],
  cypressio: ["Cypress"], denojs: ["Deno"], discordjs: ["discord.js"], djangorest: ["Django REST Framework", "DRF"], go: ["Go", "Golang"], googlecloud: ["Google Cloud", "GCP", "Google Cloud Platform"], googleappscript: ["Google Apps Script", "Apps Script"],
  javascript: ["JavaScript", "JS", "ES6"], typescript: ["TypeScript", "TS"], python: ["Python", "Python 3"], java: ["Java", "Core Java", "Java 8"], nextjs: ["Next.js", "NextJS", "Next"], nodejs: ["Node.js", "NodeJS", "Node"], nuxtjs: ["Nuxt", "Nuxt.js", "NuxtJS"],
  nestjs: ["NestJS", "Nest.js"], vuejs: ["Vue.js", "Vue", "VueJS"], react: ["React", "React.js", "ReactJS"], reactnative: ["React Native"], express: ["Express", "Express.js", "ExpressJS"], postgresql: ["PostgreSQL", "Postgres"], mysql: ["MySQL"], mongodb: ["MongoDB", "Mongo"],
  microsoftsqlserver: ["SQL Server", "Microsoft SQL Server", "MSSQL", "T-SQL"], sqlite: ["SQLite"], mariadb: ["MariaDB"], dynamodb: ["DynamoDB", "Amazon DynamoDB"], kubernetes: ["Kubernetes", "K8s"], githubactions: ["GitHub Actions"], github: ["GitHub"], gitlab: ["GitLab", "GitLab CI"],
  azuredevops: ["Azure DevOps"], azure: ["Azure", "Microsoft Azure"], azuresqldatabase: ["Azure SQL"], azuredatafactory: ["Azure Data Factory", "ADF"], bash: ["Bash", "Shell", "Shell scripting", "Bash scripting"], tailwindcss: ["Tailwind CSS", "Tailwind"], sass: ["Sass", "SCSS"],
  scikitlearn: ["scikit-learn", "sklearn", "scikit learn"], pytorch: ["PyTorch"], tensorflow: ["TensorFlow"], opencv: ["OpenCV"], spring: ["Spring", "Spring Boot", "SpringBoot", "Spring Framework"], hibernate: ["Hibernate"], rails: ["Ruby on Rails", "Rails"], graphql: ["GraphQL"], grpc: ["gRPC"],
  openapi: ["OpenAPI"], salesforce: ["Salesforce", "Salesforce CRM", "SFDC"], apex: ["Apex", "Salesforce Apex"], unifiedmodelinglanguage: ["UML"], unrealengine: ["Unreal Engine"], threejs: ["Three.js"], d3js: ["D3.js", "D3"], socketio: ["Socket.IO"], jquery: ["jQuery"], latex: ["LaTeX"],
  visualstudio: ["Visual Studio"], vscode: ["VS Code", "Visual Studio Code"], objectivec: ["Objective-C"], tomcat: ["Apache Tomcat", "Tomcat"], apache: ["Apache HTTP Server", "Apache"], claude: ["Claude"], claudecode: ["Claude Code"], hadoop: ["Hadoop", "Apache Hadoop"], embeddedc: ["Embedded C"],
  linux: ["Linux", "Unix"], ssh: ["SSH"], json: ["JSON"], xml: ["XML"], yaml: ["YAML"], markdown: ["Markdown"], npm: ["npm"], jwt: ["JWT"], oauth: ["OAuth", "OAuth 2.0"], playwright: ["Playwright"], matlab: ["MATLAB"], numpy: ["NumPy"], pandas: ["pandas"], fastapi: ["FastAPI"], rabbitmq: ["RabbitMQ"],
  elasticsearch: ["Elasticsearch", "Elastic Search"], cloudflareworkers: ["Cloudflare Workers"], supabase: ["Supabase"], websockets: ["WebSocket"], phoenix: ["Phoenix"], materialui: ["Material UI", "MUI"], antdesign: ["Ant Design"], redux: ["Redux", "Redux Toolkit"], spss: ["SPSS", "IBM SPSS"],
  r: ["R", "R programming"], jira: ["Jira"], confluence: ["Confluence"], n8n: ["n8n"], threedsmax: ["3ds Max"], jetpackcompose: ["Jetpack Compose"], swift: ["Swift"], woocommerce: ["WooCommerce"], wordpress: ["WordPress"], php: ["PHP"], ansible: ["Ansible"], terraform: ["Terraform", "Infrastructure as Code"],
  prometheus: ["Prometheus"], opentelemetry: ["OpenTelemetry"], webgl: ["WebGL"], webgpu: ["WebGPU"], cmake: ["CMake"], wasm: ["WebAssembly", "Wasm"], huggingface: ["Hugging Face"], streamlit: ["Streamlit"], jupyter: ["Jupyter", "Jupyter Notebook"], ros: ["ROS", "Robot Operating System"],
  handlebars: ["Handlebars"], ghost: ["Ghost"], canva: ["Canva"], figma: ["Figma"], notion: ["Notion"], slack: ["Slack"], trello: ["Trello"], webflow: ["Webflow"], shotgrid: ["ShotGrid"], cpanel: ["cPanel"], magento: ["Magento", "Adobe Commerce"],
};
// From Simple Icons: slug there, then as above. What Devicon does not have, across all kinds of work.
const MORE = {
  nuxt: null, langchain: ["LangChain"], langgraph: ["LangGraph"], openaigym: null, googlegemini: ["Google Gemini", "Gemini"], perplexity: ["Perplexity"], ollama: null, mistralai: ["Mistral AI"], crewai: ["CrewAI"], llamaindex: ["LlamaIndex"], weightsandbiases: ["Weights & Biases"], mlflow: ["MLflow"], pytorchlightning: null,
  snowflake: ["Snowflake"], databricks: ["Databricks"], dbt: ["dbt"], googlebigquery: ["BigQuery", "Google BigQuery"], looker: ["Looker", "Looker Studio"], apachesuperset: ["Apache Superset", "Superset"], metabase: null, airbyte: ["Airbyte"], fivetran: ["Fivetran"], apacheflink: ["Apache Flink", "Flink"], apachehive: ["Apache Hive", "Hive"], apachehbase: ["HBase"], alteryx: ["Alteryx"], qlik: ["Qlik", "Qlik Sense", "QlikView"], knime: ["KNIME"], talend: ["Talend"], informatica: ["Informatica"], scipy: ["SciPy"], anaconda: null,
  stripe: ["Stripe"], razorpay: ["Razorpay"], paypal: ["PayPal"], shopify: ["Shopify"], wix: ["Wix"], squarespace: ["Squarespace"], bigcommerce: ["BigCommerce"], hubspot: ["HubSpot"], zoho: ["Zoho", "Zoho CRM"], zendesk: ["Zendesk"], intercom: ["Intercom"], freshworks: ["Freshworks", "Freshdesk"], mailchimp: ["Mailchimp"], brevo: ["Brevo"], sap: ["SAP", "SAP ERP"], odoo: ["Odoo"], quickbooks: ["QuickBooks"], xero: ["Xero"], sage: ["Sage"], netsuite: ["NetSuite"], tally: ["Tally", "Tally ERP", "TallyPrime"], servicenow: ["ServiceNow"], pega: ["Pega"], uipath: ["UiPath"], automationanywhere: ["Automation Anywhere"], mulesoft: ["MuleSoft"], zapier: ["Zapier"], make: ["Make"], airtable: ["Airtable"], retool: ["Retool"], bubble: ["Bubble"],
  googleanalytics: ["Google Analytics", "GA4"], googleads: ["Google Ads", "AdWords"], googletagmanager: ["Google Tag Manager", "GTM"], googlesearchconsole: ["Google Search Console"], meta: ["Meta Ads", "Facebook Ads"], semrush: ["Semrush"], ahrefs: ["Ahrefs"], hootsuite: ["Hootsuite"], buffer: ["Buffer"], mixpanel: ["Mixpanel"], amplitude: ["Amplitude"], posthog: ["PostHog"], hotjar: ["Hotjar"], segment: ["Segment"], youtube: ["YouTube"], instagram: ["Instagram marketing"], tiktok: ["TikTok"], pinterest: ["Pinterest"], linkedin: null,
  asana: ["Asana"], clickup: ["ClickUp"], mondaydotcom: ["monday.com"], basecamp: ["Basecamp"], miro: ["Miro"], obsidian: ["Obsidian"], evernote: ["Evernote"], todoist: ["Todoist"], googledrive: ["Google Drive"], googlesheets: ["Google Sheets"], googledocs: ["Google Docs"], googleslides: ["Google Slides"], googleforms: ["Google Forms"], gmail: ["Gmail"], zoom: ["Zoom"], googlemeet: ["Google Meet"], loom: ["Loom"], calendly: ["Calendly"], dropbox: ["Dropbox"], libreoffice: ["LibreOffice"],
  sketch: null, framer: ["Framer"], invision: ["InVision"], zeplin: ["Zeplin"], coreldraw: ["CorelDRAW"], autodesk: ["Autodesk"], autocad: ["AutoCAD"], autodeskrevit: ["Revit", "Autodesk Revit"], autodeskmaya: null, sketchup: ["SketchUp"], cinema4d: ["Cinema 4D"], houdini: ["Houdini"], zbrush: ["ZBrush"], davinciresolve: ["DaVinci Resolve"], obsstudio: ["OBS Studio"], audacity: ["Audacity"], abletonlive: ["Ableton Live"], lottiefiles: ["Lottie", "LottieFiles"], krita: ["Krita"], affinitydesigner: ["Affinity Designer"], unsplash: null, storybook: null, rive: ["Rive"], spline: ["Spline"], kicad: ["KiCad"], dassaultsystemes: ["SolidWorks", "CATIA", "Dassault Systèmes"], ansys: null, siemens: ["Siemens NX", "Siemens PLC"], octave: ["GNU Octave", "Octave"], qgis: ["QGIS"], arcgis: ["ArcGIS"], openstreetmap: ["OpenStreetMap"], espressif: ["ESP32", "Espressif"], stmicroelectronics: ["STM32"], arm: ["ARM"], nvidia: ["CUDA", "NVIDIA"], homeassistant: ["Home Assistant"],
  sanity: null, contentful: ["Contentful"], strapi: ["Strapi"], hashnode: null, medium: ["Medium"], substack: ["Substack"], pagerduty: ["PagerDuty"], opsgenie: ["Opsgenie"], newrelic: null, fluentd: ["Fluentd"], fluentbit: ["Fluent Bit"], jaeger: null, cilium: ["Cilium"], crossplane: ["Crossplane"], opentofu: ["OpenTofu"], argo: null, spinnaker: ["Spinnaker"], octopusdeploy: ["Octopus Deploy"], chef: ["Chef"], puppet: ["Puppet"], saltproject: ["Salt", "SaltStack"], hetzner: ["Hetzner"], render: ["Render"], flydotio: ["Fly.io"], akamai: ["Akamai"], fastly: ["Fastly"], vmware: ["VMware"], virtualbox: ["VirtualBox"], cisco: ["Cisco", "Cisco Networking"], fortinet: ["Fortinet"], paloaltonetworks: ["Palo Alto Networks"], wireshark: ["Wireshark"], metasploit: ["Metasploit"], burpsuite: null, owasp: ["OWASP"], snyk: ["Snyk"], trivy: ["Trivy"], hackthebox: ["Hack The Box"], keycloak: ["Keycloak"], auth0: ["Auth0"], onepassword: null, letsencrypt: ["Let's Encrypt"], mqtt: ["MQTT"], modbus: null, zigbee: ["Zigbee"], bluetooth: ["Bluetooth"], webrtc: ["WebRTC"], ffmpeg: ["FFmpeg"], twitch: null, mui: null, radixui: ["Radix UI"], reactquery: ["React Query", "TanStack Query"], reacthookform: ["React Hook Form"], zod: ["Zod"], drizzle: ["Drizzle ORM", "Drizzle"], turborepo: ["Turborepo"], nx: ["Nx"], lit: ["Lit"], preact: ["Preact"], alpinelinux: ["Alpine Linux"], greensock: ["GSAP"], testinglibrary: ["Testing Library"], appium: ["Appium"], cucumber: null, soapui: null, sonarqubeserver: null, dgraph: ["Dgraph"], cockroachlabs: ["CockroachDB"], planetscale: ["PlanetScale"], timescale: ["TimescaleDB"], pinecone: ["Pinecone"], qdrant: ["Qdrant"], milvus: ["Milvus"], weaviate: ["Weaviate"], opensearch: ["OpenSearch"], apachesolr: ["Apache Solr", "Solr"], apachecassandra: null, apachemaven: null, bitcoin: ["Bitcoin"], ethereum: ["Ethereum"], chainlink: ["Chainlink"], solana: ["Solana"], web3dotjs: null, dodopayments: null, epicgames: null, roblox: ["Roblox Studio"], coursera: null, duolingo: null, scrumalliance: ["Scrum", "Scrum Master", "CSM"], modelcontextprotocol: ["Model Context Protocol", "MCP"], cursor: null,
};

const key = (s) => s.trim().toLowerCase();
const icons = JSON.parse(readFileSync(join(simple, "data/simple-icons.json"), "utf8")), bySlug = new Map((Array.isArray(icons) ? icons : icons.icons).map((i) => [i.slug, i]));
const small = (f) => existsSync(f) && statSync(f).size <= MOST;
const flat = (s) => s.replace(/[^a-z0-9]/gi, "").toLowerCase();
const titles = new Map([...bySlug.values()].map((i) => [flat(i.title), i.title]));
/** Only a drawing: nothing that runs, loads or links. */
const safe = (svg) => !/<script|<foreignObject|<image|<a[\s>]|\son\w+=|javascript:|<!ENTITY|@import/i.test(svg) && ![...svg.matchAll(/(?:href|src)\s*=\s*["']([^"']*)/gi)].some((m) => !m[1].startsWith("#")) && !/url\(\s*["']?(?!#|["']?#)/i.test(svg);
const tidy = (svg) => svg.replace(/<\?xml[^>]*>|<!DOCTYPE[^>]*>|<!--[\s\S]*?-->|<title>[\s\S]*?<\/title>|<desc>[\s\S]*?<\/desc>|<metadata[\s\S]*?<\/metadata>/g, "").replace(/\s*\n\s*/g, " ").trim();

const list = [], taken = new Map(), left = [];
function add(slug, svg, names) {
  if (!svg || !safe(svg)) { left.push(slug); return; }
  const fresh = names.filter((n, i) => n.length <= 40 && !taken.has(key(n)) && names.findIndex((x) => key(x) === key(n)) === i);
  if (!fresh.length) return;
  for (const n of fresh) taken.set(key(n), slug);
  list.push([slug, svg, fresh]);
}
const simpleSvg = (slug) => { const i = bySlug.get(slug), f = join(simple, `icons/${slug}.svg`); return i && small(f) ? tidy(readFileSync(f, "utf8")).replace("<svg ", `<svg fill="#${i.hex}" `) : null; };

for (const { name, altnames } of JSON.parse(readFileSync(join(dev, "devicon.json"), "utf8"))) {
  if (SKIP.has(name)) continue;
  const files = readdirSync(join(dev, "icons", name)).filter((f) => f.endsWith(".svg") && !f.includes("wordmark"));
  const file = ["original", "plain", "line"].map((v) => `${name}-${v}.svg`).filter((f) => files.includes(f)).map((f) => join(dev, "icons", name, f)).find(small);
  const names = NAME[name] || [titles.get(flat(name)) || name[0].toUpperCase() + name.slice(1), ...(altnames || []).filter((a) => a.length > 2)];
  add(name, (file && tidy(readFileSync(file, "utf8"))) || simpleSvg(name), names);
}
for (const [slug, names] of Object.entries(MORE)) if (names) add(taken.has(slug) ? `${slug}-brand` : slug, simpleSvg(slug), names);

rmSync(OUT, { recursive: true, force: true }); mkdirSync(OUT, { recursive: true });
for (const [slug, svg] of list) writeFileSync(join(OUT, `${slug}.svg`), svg);
writeFileSync(join(OUT, "LICENCES.txt"), `The pictures in this folder come from two open icon sets and are made by scripts/skill-icons.mjs.
Devicon, MIT licence, Copyright (c) 2015 konpa: https://github.com/devicons/devicon
Simple Icons, CC0 1.0: https://github.com/simple-icons/simple-icons
The names and logos belong to their owners. They are shown only to say which product a skill is about.

${readFileSync(join(dev, "LICENSE"), "utf8")}`);
list.sort((a, b) => a[2][0].localeCompare(b[2][0]));
writeFileSync(LIST, "[\n" + list.map(([slug, , names]) => JSON.stringify([slug, ...names])).join(",\n") + "\n]\n");
console.log(`${list.length} skills with a picture, ${taken.size} names. Without one: ${left.join(" ") || "none"}`);
