import { defineConfig } from 'astro/config';

// The admin panel: a static site, for the team only. Never indexed.
export default defineConfig({ output: 'static', devToolbar: { enabled: false } });
