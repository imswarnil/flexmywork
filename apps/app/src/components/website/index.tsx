// On iOS and Android the page itself is not drawn yet: this lists what is on it, in order. The web shows
// the real page (`index.web.tsx`).
import { View } from 'react-native';

import { Card, Label, T } from '@/components/ui';

import type { ChatSettings, PublicPage } from './site';

export type PreviewProps = { page: PublicPage; device: 'desktop' | 'phone'; address: string; /** Null when the page has no chat. */ chat: ChatSettings | null };
export function SitePreview({ page, address }: PreviewProps) {
  return (
    <Card>
      <Label>{address}</Label>
      <T size="xl" bold>{page.name}</T>
      {!!page.headline && <T tone="soft">{page.headline}</T>}
      {!!page.about && <T size="sm">{page.about}</T>}
      {page.experience.map((j, i) => <View key={i}><T bold>{[j.role, j.company].filter(Boolean).join(', ')}</T>{j.projects.map((p, n) => <T key={n} size="sm" tone="soft">{p.name}</T>)}</View>)}
      {page.projects.map((p, i) => <T key={i} size="sm">{p.name}</T>)}
      {page.skills.length > 0 && <T size="sm" tone="soft">{page.skills.map((k) => k.name).join(', ')}</T>}
      {page.entries.map((e, i) => <T key={i} size="sm">{e.text}</T>)}
    </Card>
  );
}
