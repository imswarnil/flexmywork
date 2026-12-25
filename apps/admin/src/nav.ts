// The admin menu. Each item is a page in src/pages/.
export const NAV: { group: string; items: [label: string, href: string, icon: string, badge?: string][] }[] = [
  { group: 'Run', items: [['Dashboard', '/', '◧']] },
  { group: 'People', items: [['Users', '/users', '◉'], ['Newsletter', '/newsletter', '✉'], ['Email journeys', '/journeys', '⇢'], ['Cases', '/cases', '☰', '3']] },
  { group: 'Product', items: [['Roadmap and votes', '/roadmap', '▲'], ['Wall', '/wall', '▢']] },
  { group: 'Money and code', items: [['Money', '/money', '$'], ['Releases', '/releases', '⬆'], ['Team and settings', '/settings', '⚙']] },
];
