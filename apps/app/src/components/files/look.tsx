// Quick look: a picture or a PDF, opened over the page. Left and right go to the next one, Escape
// closes. Anything else says what it is and offers the download. The address of a file is asked for
// when it is shown and forgotten when it is closed.
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Platform, StyleSheet, View } from 'react-native';

import type { IconName } from '@/components/icon';
import { IconButton } from '@/components/popover';
import { Button, Outside, Row, T } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Doc } from '@/data/documents';
import { DOC_KIND_NAME } from '@/data/more';
import { sizeText, type FileRow } from '@/data/next';
import { lineOf } from '@/data/use-load';
import { useTheme } from '@/hooks/use-theme';
import { track } from '@/lib/analytics';

import { KindBadge } from './art';
import { PdfPages, canShowPdf } from './pdf-pages';
import { typeName } from './rules';

type Props = { docs: Doc[]; id: string; files: Map<string, FileRow>; fileUrl: (id: string) => Promise<string>; onGo: (id: string) => void; onClose: () => void; onDownload: (d: Doc) => void; onDetails: (d: Doc) => void; narrow: boolean };

export function QuickLook({ docs, id, files, fileUrl, onGo, onClose, onDownload, onDetails, narrow }: Props) {
  const theme = useTheme();
  const i = docs.findIndex((d) => d.id === id), doc = docs[i];
  const step = (by: number) => { const to = docs[i + by]; if (to) onGo(to.id); };
  const now = useRef(step);
  useEffect(() => { now.current = step; });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const key = (e: KeyboardEvent) => { const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (by) { e.preventDefault(); now.current(by); } };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, []);
  if (!doc) return null;
  const file = doc.fileId ? files.get(doc.fileId) : undefined;
  const go = (icon: IconName, label: string, by: number) => <View style={[styles.side, by < 0 ? styles.left : styles.right, narrow && styles.sideNarrow, !docs[i + by] && styles.none]}><View style={[styles.sideRound, { backgroundColor: theme.backgroundElement, borderColor: theme.line }]}><IconButton icon={icon} size={42} label={label} onPress={() => step(by)} /></View></View>;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <View style={[styles.full, { backgroundColor: theme.background }]} aria-label={`${doc.name}, quick look`}>
        <Row style={[styles.head, { borderColor: theme.line, backgroundColor: theme.backgroundElement }]}>
          {!narrow && <KindBadge kind={doc.kind} />}
          <View style={styles.flex} accessibilityLiveRegion="polite" {...({ tabIndex: -1 } as object)}>
            <T bold numberOfLines={1}>{doc.name}</T>
            <T size="xs" tone="soft" numberOfLines={1}>{[DOC_KIND_NAME[doc.kind], file && `${typeName(file.type)}, ${sizeText(file.size)}`, docs.length > 1 && `${i + 1} of ${docs.length}`].filter(Boolean).join(' · ')}</T>
          </View>
          {doc.fileId && <IconButton icon="download" label={`Download ${doc.name}`} onPress={() => onDownload(doc)} />}
          <IconButton icon="info" label="Details" onPress={() => onDetails(doc)} />
          <IconButton icon="x" label="Close" onPress={onClose} />
        </Row>
        <View style={styles.stage}>
          <Body key={doc.id} doc={doc} file={file} fileUrl={fileUrl} onDownload={() => onDownload(doc)} narrow={narrow} />
          {docs.length > 1 && <>{go('chevron-left', 'The one before', -1)}{go('chevron-right', 'The next one', 1)}</>}
        </View>
      </View>
    </Modal>
  );
}

function Body({ doc, file, fileUrl, onDownload, narrow }: { doc: Doc; file?: FileRow; fileUrl: Props['fileUrl']; onDownload: () => void; narrow: boolean }) {
  const type = file?.type ?? '', picture = type.startsWith('image/'), shows = !!doc.fileId && (picture || (type === 'application/pdf' && canShowPdf));
  const [url, setUrl] = useState('');
  const [ready, setReady] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const get = useRef(fileUrl);
  useEffect(() => {
    if (!shows) return;
    let gone = false;
    get.current(doc.fileId!).then((u) => { if (!gone) { setUrl(u); track('file_opened'); } }, (e) => { if (!gone) setBad(lineOf(e)); });
    return () => { gone = true; };
  }, [shows, doc.fileId]);
  if (!shows || bad) return (
    <View style={styles.middle} accessibilityRole={bad ? 'alert' : undefined}>
      <KindBadge kind={doc.kind} size={72} />
      <T bold size="lg" style={styles.center}>{bad ? 'It did not open.' : doc.fileId ? `${typeName(type) || 'This'} files open on your computer.` : doc.link ? 'This one is a link.' : 'There is no file with this one.'}</T>
      <T size="sm" tone="soft" style={styles.center}>{bad ?? (doc.fileId ? 'We can show pictures and PDFs here. Download this one to read it.' : doc.link ? 'You keep it somewhere else. We only have the address.' : 'Add a file or a link in its details.')}</T>
      {doc.fileId ? <Button icon="download" onPress={onDownload}>Download</Button> : doc.link !== '' && <Outside href={doc.link}>Open the link</Outside>}
    </View>
  );
  return (
    <>
      {url !== '' && (picture
        ? <Image source={{ uri: url }} cachePolicy="none" contentFit="contain" style={[styles.picture, narrow && styles.pictureNarrow]} accessibilityLabel={doc.name} onLoad={() => setReady(true)} onError={() => setBad('That picture could not be shown. Download it to open it.')} />
        : <PdfPages url={url} name={doc.name} onReady={() => setReady(true)} onFail={setBad} />)}
      {!ready && <View style={[StyleSheet.absoluteFill, styles.middle]} pointerEvents="none"><ActivityIndicator accessibilityLabel="Opening" /></View>}
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  full: { flex: 1 },
  head: { flexWrap: 'nowrap', borderBottomWidth: 1, paddingVertical: Spacing.two, paddingHorizontal: Spacing.three },
  stage: { flex: 1, minHeight: 0 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.two + 4, padding: Spacing.four },
  center: { textAlign: 'center', maxWidth: 380 },
  picture: { flex: 1, margin: Spacing.four, marginHorizontal: 72 },
  pictureNarrow: { marginHorizontal: Spacing.two },
  side: { position: 'absolute', top: '50%', marginTop: -22 },
  left: { left: Spacing.three },
  right: { right: Spacing.three },
  sideNarrow: { top: 'auto', bottom: Spacing.three },
  sideRound: { borderWidth: 1, borderRadius: 24 },
  none: { display: 'none' },
});
