// Common technology names and the slug of the icon the app draws for each. A skill with no icon chosen
// by the person gets one from here when its name is known. The same data is SKILL_ICONS in
// packages/shared/src/model.ts, which the app imports; a test keeps the two equal. Names are lower-case.
// The names are also the built-in list of skills the plan and the interview preparation look for in text.
export const SKILL_ICONS = {
  "javascript": "javascript", "js": "javascript", "typescript": "typescript", "ts": "typescript", "python": "python", "java": "java",
  "kotlin": "kotlin", "swift": "swift", "go": "go", "golang": "go", "rust": "rust", "c": "c", "c++": "cpp", "c#": "csharp", ".net": "dotnet",
  "dotnet": "dotnet", "php": "php", "ruby": "ruby", "scala": "scala", "dart": "dart", "elixir": "elixir", "r": "r", "bash": "bash", "shell": "bash",
  "sql": "sql", "html": "html", "css": "css", "sass": "sass", "tailwind": "tailwind", "tailwind css": "tailwind", "bootstrap": "bootstrap",
  "react": "react", "react.js": "react", "reactjs": "react", "react native": "reactnative", "expo": "expo", "next.js": "nextjs", "nextjs": "nextjs",
  "vue": "vue", "vue.js": "vue", "nuxt": "nuxt", "angular": "angular", "svelte": "svelte", "astro": "astro", "redux": "redux", "jquery": "jquery",
  "node": "nodejs", "node.js": "nodejs", "nodejs": "nodejs", "express": "express", "nestjs": "nestjs", "deno": "deno", "bun": "bun",
  "django": "django", "flask": "flask", "fastapi": "fastapi", "rails": "rails", "ruby on rails": "rails", "laravel": "laravel",
  "spring": "spring", "spring boot": "spring", "flutter": "flutter", "android": "android", "ios": "apple", "graphql": "graphql", "rest": "api",
  "rest api": "api", "grpc": "grpc", "postgres": "postgres", "postgresql": "postgres", "mysql": "mysql", "sqlite": "sqlite", "mariadb": "mariadb",
  "mongodb": "mongodb", "redis": "redis", "dynamodb": "dynamodb", "elasticsearch": "elasticsearch", "cassandra": "cassandra", "oracle": "oracle",
  "sql server": "sqlserver", "snowflake": "snowflake", "bigquery": "bigquery", "redshift": "redshift", "kafka": "kafka", "rabbitmq": "rabbitmq",
  "aws": "aws", "amazon web services": "aws", "lambda": "lambda", "s3": "s3", "ec2": "ec2", "cloudfront": "cloudfront", "azure": "azure",
  "gcp": "gcp", "google cloud": "gcp", "firebase": "firebase", "supabase": "supabase", "cloudflare": "cloudflare", "vercel": "vercel",
  "netlify": "netlify", "heroku": "heroku", "docker": "docker", "kubernetes": "kubernetes", "k8s": "kubernetes", "terraform": "terraform",
  "ansible": "ansible", "jenkins": "jenkins", "github actions": "githubactions", "gitlab": "gitlab", "git": "git", "github": "github",
  "bitbucket": "bitbucket", "linux": "linux", "nginx": "nginx", "prometheus": "prometheus", "grafana": "grafana", "datadog": "datadog",
  "sentry": "sentry", "pytorch": "pytorch", "tensorflow": "tensorflow", "scikit-learn": "scikitlearn", "pandas": "pandas", "numpy": "numpy",
  "spark": "spark", "airflow": "airflow", "dbt": "dbt", "hadoop": "hadoop", "jupyter": "jupyter", "tableau": "tableau", "power bi": "powerbi",
  "excel": "excel", "looker": "looker", "figma": "figma", "sketch": "sketch", "photoshop": "photoshop", "illustrator": "illustrator",
  "after effects": "aftereffects", "blender": "blender", "jira": "jira", "confluence": "confluence", "notion": "notion", "slack": "slack",
  "salesforce": "salesforce", "apex": "apex", "hubspot": "hubspot", "sap": "sap", "servicenow": "servicenow", "shopify": "shopify",
  "wordpress": "wordpress", "stripe": "stripe", "selenium": "selenium", "cypress": "cypress", "playwright": "playwright", "jest": "jest",
  "postman": "postman", "webpack": "webpack", "vite": "vite", "openai": "openai", "claude": "claude", "langchain": "langchain", "unity": "unity",
};

/** The icon slug for a skill's name, or undefined when the name is not one we know. */
export const iconFor = (name) => (typeof name === "string" && Object.hasOwn(SKILL_ICONS, name.trim().toLowerCase()) ? SKILL_ICONS[name.trim().toLowerCase()] : undefined);

/** How a built-in name is written, where that is not simply the name. */
export const PROPER = { "go": "Go", "c": "C", "r": "R", "rest": "REST", "express": "Express", "spring": "Spring", "unity": "Unity", "sketch": "Sketch", "notion": "Notion",
  "slack": "Slack", "excel": "Excel", "oracle": "Oracle", "lambda": "Lambda", "stripe": "Stripe", "bun": "Bun", "shell": "Shell", "spark": "Spark", "node": "Node",
  "swift": "Swift", "dart": "Dart", "rust": "Rust", "apex": "Apex", "sap": "SAP", "rails": "Rails", "flask": "Flask", "sass": "Sass", "looker": "Looker", "ts": "TS", "js": "JS",
  "deno": "Deno", "vite": "Vite", "astro": "Astro", "expo": "Expo", "vue": "Vue", "react": "React", "angular": "Angular", "svelte": "Svelte", "sentry": "Sentry",
  "blender": "Blender", "postman": "Postman", "cypress": "Cypress", "playwright": "Playwright", "snowflake": "Snowflake", "airflow": "Airflow", "illustrator": "Illustrator",
  "bootstrap": "Bootstrap", "flutter": "Flutter", "tableau": "Tableau", "confluence": "Confluence", "bash": "Bash", "jest": "Jest" };
/**
 * Built-in names that are also plain words ("go", "rest", "excel", "react"). In running text each is
 * counted as a skill only when written the way the technology is written, capitals and all (PROPER), so
 * "the rest of the team" is never read as REST.
 */
export const PLAIN = new Set(Object.keys(PROPER));
