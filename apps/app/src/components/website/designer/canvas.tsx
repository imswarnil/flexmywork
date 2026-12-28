// The canvas on iOS and Android, where the page itself is not drawn: what is on it, in order, to press. The web shows the
// real page (`canvas.web.tsx`).
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Pill, Row } from '@/components/ui';

import { SitePreview } from '../index';
import { HOST, PART_NAME, type ChatSettings, type PublicPage, type SitePart } from '../site';
import type { Place } from './moves';
import type { Field, Writing } from './words';

export type CanvasProps = {
  page: PublicPage; chat: ChatSettings | null; device: 'desktop' | 'phone'; side: 'light' | 'dark'; /** The strip is under it, not beside it. */ phone: boolean; order: SitePart[];
  selected: Place | null; onSelect: (place: Place | null) => void; tools: ReactNode;
  /** A "+" is shown between the sections. */ canAdd: boolean; /** Where the list of what can be brought back stands. */ adding: { before: SitePart | null } | null; onAdding: (at: { before: SitePart | null } | null) => void; adder: ReactNode;
  onMove: (part: SitePart, before: SitePart | null) => void; onStep: (part: SitePart, by: -1 | 1) => void;
  writing: Writing | null; onBegin: (field: Field) => void; onWrite: (text: string) => void; onKeep: () => void; onStop: () => void; wordsBar: ReactNode;
  /** Every key pressed inside the page. */ onKey: (e: KeyboardEvent) => void;
  /** The section to bring into view once the page is drawn again. `n` tells two of the same apart. */ follow: { part: Place; n: number } | null;
};
export function Canvas({ page, chat, order, selected, onSelect, canAdd, onAdding }: CanvasProps) {
  return (
    <ScrollView style={styles.all} contentContainerStyle={styles.in}>
      <Row>
        <Pill selected={selected === 'top'} onPress={() => onSelect('top')}>The top</Pill>
        {order.map((p) => <Pill key={p} selected={selected === p} onPress={() => onSelect(p)}>{PART_NAME[p]}</Pill>)}
        {canAdd && <Pill icon="plus" onPress={() => onAdding({ before: null })}>Bring a section back</Pill>}
      </Row>
      <SitePreview page={page} device="phone" address={`${HOST}${page.handle}`} chat={chat} />
    </ScrollView>
  );
}
const styles = StyleSheet.create({ all: { flex: 1 }, in: { padding: 16, gap: 16, paddingBottom: 40 } });
