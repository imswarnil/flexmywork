// The entry a chat pointed to, at the top of the log (/log?entry=<id>), with everything that can be done with one.
// The log comes a page at a time, so an old entry may need a few more pages first.
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';

import { EntryRow } from '@/components/log';
import { Button, Card, Notice, Panel, T } from '@/components/ui';
import { useStore } from '@/data/store';
import { whenOf } from '@/data/span';

export function OneEntry() {
  const { entry: id } = useLocalSearchParams<{ entry?: string }>(), router = useRouter();
  const { entries, loading, more, loadMore, failed } = useStore();
  const entry = typeof id === 'string' ? entries.find((e) => e.id === id) : undefined, looking = !!id && !entry && !failed && (loading || more);
  useEffect(() => { if (looking && !loading) loadMore(); }, [looking, loading, loadMore]);
  if (!id) return null;
  if (looking) return <Notice loading shape="lines">Finding that entry.</Notice>;
  const close = <Button quiet icon="x" onPress={() => router.setParams({ entry: undefined })}>Close</Button>;
  if (!entry) return <Card><T size="sm" tone="soft">That entry is no longer in your log.</T>{close}</Card>;
  return <Panel icon="message-circle" title="The entry you opened" note={whenOf(entry)} action={close}><EntryRow entry={entry} last /></Panel>;
}
