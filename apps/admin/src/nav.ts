// The admin menu. Each item is a page in src/pages/; `icon` is a name in components/Icon.astro.
export const NAV: { group: string; items: [label: string, href: string, icon: string, badge?: string][] }[] = [
  { group: 'Run', items: [['Dashboard', '/', 'dashboard'], ['Analytics', '/analytics', 'chart'], ['Signals', '/signals', 'zap', '14']] },
  { group: 'People', items: [['Users', '/users', 'users'], ['Cases', '/cases', 'inbox', '3']] },
  { group: 'Content', items: [['Blog', '/blog', 'pen'], ['Write a post', '/blog-editor', 'edit'], ['Comments', '/comments', 'comment', '2'], ['Search and AI', '/search', 'search'], ['Wall', '/wall', 'board']] },
  { group: 'Email', items: [['Newsletter', '/newsletter', 'mail'], ['Journeys', '/journeys', 'flow'], ['Templates', '/templates', 'template']] },
  { group: 'Product', items: [['Board', '/roadmap', 'vote'], ['Changelog', '/releases', 'release']] },
  { group: 'Business', items: [['Money', '/money', 'money'], ['Health and limits', '/health', 'shield', '2'], ['Team and settings', '/settings', 'settings']] },
];
