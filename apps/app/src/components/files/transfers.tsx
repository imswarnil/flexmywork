// The small panel in the corner while files go up: how far each one is, stop, try again, and, once it
// is in, its name and kind to correct.
import { useState } from 'react';
import { Pressable, StyleSheet, ScrollView, View } from 'react-native';

import { SeePro } from '@/components/billing/see-pro';
import { Icon } from '@/components/icon';
import { Chevron, Drop, IconButton, MenuItem } from '@/components/popover';
import { Button, Progress, Row, T } from '@/components/ui';
import { Brand, Spacing } from '@/constants/theme';
import { DOC_KINDS, DOC_KIND_NAME } from '@/data/more';
import { sizeText } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';

import { KindBadge, LOOK } from './art';
import { RenameBox } from './menu';
import { guessKind, pathOf, starterIn } from './rules';
import type { FilesDesk } from './use-files';
import type { Transfer, Transfers } from './use-transfers';

export function TransferPanel({ up, desk, narrow }: { up: Transfers; desk: FilesDesk; narrow: boolean }) {
  const theme = useTheme();
  const [small, setSmall] = useState(false);
  const { items } = up;
  if (!items.length) return null;
  const going = items.filter((t) => t.state === 'waiting' || t.state === 'sending'), done = items.filter((t) => t.state === 'done').length, asks = items.filter((t) => t.state === 'twin').length, bad = items.filter((t) => t.state === 'failed').length;
  const title = going.length ? `Adding ${going.length} ${going.length === 1 ? 'file' : 'files'}` : asks ? `${asks} to check` : bad ? `${bad} not added` : `${done} added`;
  return (
    <View role="region" aria-label="Files being added" {...({ dataSet: { rise: '' } } as object)} style={[styles.panel, narrow && styles.panelNarrow, { backgroundColor: theme.backgroundElement, borderColor: theme.line, shadowColor: '#000' }]}>
      <Row style={[styles.head, { borderColor: theme.line }]}>
        <View accessibilityLiveRegion="polite" style={styles.flex}><T size="sm" bold>{title}</T></View>
        <Pressable onPress={() => setSmall(!small)} accessibilityRole="button" accessibilityLabel={small ? 'Show the list' : 'Hide the list'} aria-expanded={!small} hitSlop={8}><Chevron open={small} size={18} /></Pressable>
        <IconButton icon="x" size={30} label={going.length ? 'Stop all and close' : 'Close'} onPress={up.clear} />
      </Row>
      {!small && <ScrollView style={styles.list}>{items.map((t) => <Line key={t.key} t={t} up={up} desk={desk} />)}</ScrollView>}
    </View>
  );
}

function Line({ t, up, desk }: { t: Transfer; up: Transfers; desk: FilesDesk }) {
  const theme = useTheme();
  const [naming, setNaming] = useState(false);
  const folders = desk.data?.folders ?? [], doc = desk.data?.docs.find((d) => d.id === t.docId), twin = desk.data?.docs.find((d) => d.id === t.twin);
  const at = doc?.folderId ?? (t.place.startsWith('*') ? '' : t.place);
  const where = (!doc && starterIn(t.place)?.name) || pathOf(folders, at).at(-1)?.name || 'Documents';
  if (t.state === 'done' && !doc) return null;   // removed again since
  return (
    <View style={[styles.line, { borderColor: theme.line }]}>
      {t.state === 'failed' ? <View style={[styles.sign, { backgroundColor: theme.accentBg }]}><Icon name="alert-triangle" size={15} color={theme.accentText} /></View> : <KindBadge kind={doc?.kind ?? guessKind(t.name, where)} size={32} />}
      <View style={styles.flex}>
        {doc && naming
          ? <RenameBox name={doc.name} onDone={(v) => { setNaming(false); if (v) desk.rename(`d:${doc.id}`, v); }} />
          : <T size="sm" bold numberOfLines={1}>{doc?.name ?? t.name}</T>}
        {t.state === 'waiting' && <T size="xs" tone="soft">Waiting</T>}
        {t.state === 'sending' && <><Progress value={t.part} /><T size="xs" tone="soft">{t.part >= 1 ? 'Checking' : `${Math.round(t.part * 100)}% of ${sizeText(t.size)}`}</T></>}
        {t.state === 'failed' && <><T size="xs" accessibilityRole="alert" style={{ color: theme.danger }}>{t.error}</T><SeePro when={t.error} /></>}
        {t.state === 'twin' && <>
          <T size="xs" tone="soft">{twin ? `You already have this file: ${twin.name}, in ${pathOf(folders, twin.folderId ?? '').at(-1)?.name ?? 'Documents'}.` : 'This file is in the list twice.'}</T>
          <Row gap={6}><Button quiet label={`Add ${t.name} anyway`} onPress={() => up.send(t.key)}>Add anyway</Button><Button quiet label={`Skip ${t.name}`} onPress={() => up.stop(t.key)}>Skip</Button></Row>
        </>}
        {doc && <Row gap={6}>
          <Icon name="check" size={13} color={Brand.teal} /><T size="xs" tone="soft" numberOfLines={1} style={styles.where}>In {where}</T>
          <Drop bare width={200} hint={`Kind of ${doc.name}: ${DOC_KIND_NAME[doc.kind]}`} label={(open) => <Row gap={2}><T size="xs" bold>{DOC_KIND_NAME[doc.kind]}</T><Chevron open={open} size={12} /></Row>}
            menu={(close) => DOC_KINDS.map((k) => <MenuItem key={k} icon={LOOK[k].icon} selected={doc.kind === k} onPress={() => { close(); if (k !== doc.kind) desk.saveDoc(doc.id, { kind: k }).then((line) => line && desk.setSaid({ text: line, bad: true })); }}>{DOC_KIND_NAME[k]}</MenuItem>)} />
        </Row>}
      </View>
      {t.state === 'failed' && !t.never && <IconButton icon="refresh-cw" size={30} label={`Try ${t.name} again`} onPress={() => up.send(t.key)} />}
      {doc ? !naming && <IconButton icon="edit-2" size={30} label={`Rename ${doc.name}`} onPress={() => setNaming(true)} /> : t.state !== 'twin' && <IconButton icon="x" size={30} label={t.state === 'failed' ? `Take ${t.name} off the list` : `Stop ${t.name}`} onPress={() => up.stop(t.key)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0, gap: 4 },
  panel: { position: 'absolute', right: Spacing.three, bottom: Spacing.three, width: 348, borderWidth: 1, borderRadius: 16, overflow: 'hidden', zIndex: 30, shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } },
  panelNarrow: { left: Spacing.two, right: Spacing.two, bottom: Spacing.two, width: 'auto' },
  head: { flexWrap: 'nowrap', borderBottomWidth: 1, paddingLeft: Spacing.three, paddingRight: Spacing.two, paddingVertical: 6 },
  list: { maxHeight: 280 },
  line: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two + 2, borderBottomWidth: 1, paddingVertical: Spacing.two + 2, paddingLeft: Spacing.three - 2, paddingRight: Spacing.two },
  sign: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  where: { flexShrink: 1, maxWidth: 170 },
});
