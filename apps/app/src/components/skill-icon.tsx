// A small picture for a skill, found by its name in this order: the product's own logo (`data/skill-list`, files in
// `public/skills`, web only), a drawing for that product, a drawing for the kind of skill it is ("Public
// speaking", "Payroll"), and a plain star for anything else. The logo stands on white, so a black one is seen in the dark too.
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { ComponentProps } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { kindOf, logoOf } from '@/data/skill-list';
import { useTheme } from '@/hooks/use-theme';
import { iconFor } from '@/lib/skill-names';

type Glyph = ComponentProps<typeof MaterialCommunityIcons>['name'];

// Slug to drawing. Several slugs share one drawing (every database is a database) when there is no
// drawing of their own in the set.
const DB: Glyph = 'database', CLOUD: Glyph = 'cloud-outline', CHART: Glyph = 'chart-bar', TEST: Glyph = 'test-tube', BRAIN: Glyph = 'brain', PIPE: Glyph = 'pipe', DRAW: Glyph = 'palette-outline', SERVER: Glyph = 'server';
const GLYPH: Record<string, Glyph> = {
  javascript: 'language-javascript', typescript: 'language-typescript', python: 'language-python', java: 'language-java', kotlin: 'language-kotlin',
  swift: 'language-swift', go: 'language-go', rust: 'language-rust', c: 'language-c', cpp: 'language-cpp', csharp: 'language-csharp', dotnet: 'dot-net',
  php: 'language-php', ruby: 'language-ruby', r: 'language-r', bash: 'bash', sql: 'database-search', html: 'language-html5', css: 'language-css3',
  sass: 'sass', tailwind: 'tailwind', bootstrap: 'bootstrap', react: 'react', nextjs: 'react', vue: 'vuejs', nuxt: 'nuxt', angular: 'angular',
  svelte: 'code-tags', redux: 'atom', jquery: 'jquery', nodejs: 'nodejs', express: 'nodejs', nestjs: 'nodejs', rails: 'language-ruby-on-rails',
  laravel: 'laravel', flutter: 'cellphone', android: 'android', apple: 'apple', expo: 'cellphone', graphql: 'graphql', api: 'api', grpc: 'api',
  django: 'language-python', flask: 'language-python', fastapi: 'language-python', spring: 'leaf', scala: 'code-braces', dart: 'code-braces', elixir: 'water', astro: 'rocket-launch-outline', deno: 'code-braces', bun: 'code-braces',
  postgres: DB, mysql: DB, sqlite: DB, mariadb: DB, mongodb: DB, redis: DB, dynamodb: DB, elasticsearch: 'database-search', cassandra: DB, oracle: DB, sqlserver: DB, snowflake: 'snowflake', bigquery: DB, redshift: DB,
  kafka: PIPE, rabbitmq: PIPE, airflow: PIPE, dbt: PIPE, spark: 'flash-outline', hadoop: DB,
  aws: 'aws', lambda: 'lambda', s3: 'bucket-outline', ec2: SERVER, cloudfront: CLOUD, azure: 'microsoft-azure', gcp: 'google-cloud', firebase: 'firebase', supabase: CLOUD, cloudflare: CLOUD, vercel: 'triangle', netlify: CLOUD, heroku: CLOUD,
  docker: 'docker', kubernetes: 'kubernetes', terraform: 'terraform', ansible: 'ansible', jenkins: PIPE, githubactions: 'github', gitlab: 'gitlab', git: 'git', github: 'github', bitbucket: 'bitbucket',
  linux: 'linux', nginx: SERVER, prometheus: 'fire', grafana: CHART, datadog: CHART, sentry: 'bug-outline',
  pytorch: BRAIN, tensorflow: BRAIN, scikitlearn: BRAIN, pandas: 'table', numpy: 'matrix', jupyter: 'notebook-outline', openai: BRAIN, claude: BRAIN, langchain: 'link-variant',
  tableau: CHART, powerbi: CHART, excel: 'microsoft-excel', looker: CHART, figma: DRAW, sketch: DRAW, photoshop: DRAW, illustrator: DRAW, aftereffects: 'movie-open-outline', blender: 'blender-software',
  jira: 'jira', confluence: 'file-document-outline', notion: 'notebook-outline', slack: 'slack', salesforce: 'salesforce', hubspot: 'hubspot', sap: 'domain', servicenow: 'domain', shopify: 'shopping-outline', wordpress: 'wordpress', stripe: 'credit-card-outline',
  selenium: TEST, cypress: TEST, playwright: TEST, jest: TEST, postman: 'send-outline', webpack: 'webpack', vite: 'flash-outline', unity: 'unity',
};

const web = Platform.OS === 'web';

/** `icon` is the slug from the API or the person's own choice; with none, the name is looked up. */
export function SkillIcon({ name, icon, size = 14, color }: { name: string; icon?: string; size?: number; color?: string }) {
  const theme = useTheme();
  const logo = web ? logoOf(name, icon) : undefined;
  if (logo) {
    const inside = Math.round(size * (size > 20 ? 0.7 : 0.88));
    return <View aria-hidden style={[styles.tile, { width: size, height: size, borderRadius: Math.max(3, size * 0.22) }, size > 20 && { boxShadow: theme.lift }]}><Image source={{ uri: `/skills/${logo}.svg` }} style={{ width: inside, height: inside }} resizeMode="contain" alt="" /></View>;
  }
  const glyph = GLYPH[icon || iconFor(name) || ''] ?? kindOf(name);
  if (size <= 20) return <MaterialCommunityIcons name={glyph} size={size} color={color ?? theme.textSecondary} aria-hidden />;
  return <View aria-hidden style={[styles.tile, { width: size, height: size, borderRadius: size * 0.22, backgroundColor: theme.backgroundSelected }]}><MaterialCommunityIcons name={glyph} size={Math.round(size * 0.58)} color={color ?? theme.textSecondary} /></View>;
}

const styles = StyleSheet.create({ tile: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', overflow: 'hidden' } });
