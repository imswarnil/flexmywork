// The wide picture at the top of the public page: sent to the person's private folder like any other, and copied to the
// public place, cleaned, when the page is published (services/app/src/sitemedia.mjs). With it, what it shows in words.
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet } from 'react-native';

import { FileButton, canPickFiles } from '@/components/file-button';
import { Button, Field, Row, T, Toggle } from '@/components/ui';
import { UploadRows, useUploads } from '@/components/upload';
import { FILE_RULES, useNext } from '@/data/next';
import { useTheme } from '@/hooks/use-theme';

import type { Sections } from './site';

export const ALT_MAX = 200;
export function CoverChoice({ cover, onChange }: { cover: Sections['cover']; onChange: (cover: Sections['cover']) => void }) {
  const next = useNext(), theme = useTheme();
  const [found, setFound] = useState<{ id: string; url: string } | null>(null);
  const { fileId } = cover;
  const drop = (id: string) => { if (id) next.removeFile(id).catch(() => {}); };   // a file left behind only takes room, and shows nowhere
  const { items, send, retry, dismiss, busy } = useUploads('page-cover', (row, sent) => { setFound({ id: row.id, url: URL.createObjectURL(sent) }); onChange({ show: true, fileId: row.id }); drop(fileId); });
  useEffect(() => {
    if (!fileId || found?.id === fileId) return;
    let gone = false;
    next.fileUrl(fileId).then(({ url }) => { if (!gone) setFound({ id: fileId, url }); }, () => {});
    return () => { gone = true; };
  }, [fileId, found, next]);
  return (
    <>
      <Toggle on={cover.show} onChange={(show) => onChange({ ...cover, show })}>A wide picture at the top</Toggle>
      {cover.show && (
        <>
          {!!fileId && found?.id === fileId && <Image source={{ uri: found.url }} style={[styles.wide, { borderColor: theme.line }]} contentFit="cover" accessibilityLabel={cover.alt || 'The picture at the top of your page'} />}
          <UploadRows items={items} onRetry={retry} onDismiss={dismiss} />
          {canPickFiles ? (
            <Row>
              <FileButton quiet icon="image" accept={FILE_RULES['page-cover'].types} disabled={busy} name="page-cover" onFiles={(files) => { void send(files.slice(0, 1)); }}>{fileId ? 'Choose another' : 'Choose a picture'}</FileButton>
              {!!fileId && <Button quiet icon="trash-2" onPress={() => { onChange({ show: false, fileId: '' }); drop(fileId); }}>Remove</Button>}
            </Row>
          ) : <T size="xs" tone="soft">Choose this picture in a browser on a computer.</T>}
          <T size="xs" tone="soft">Wide pictures work best. {FILE_RULES['page-cover'].says}. A copy without its hidden details is made public with your page.</T>
          {!!fileId && <AltField what="the picture at the top" value={cover.alt} onChange={(alt) => onChange({ ...cover, alt })} />}
        </>
      )}
    </>
  );
}
/** What a picture shows, for people who cannot see it. */
export function AltField({ what, value, onChange }: { what: string; value?: string; onChange: (alt: string) => void }) {
  return <Field label={`What ${what} shows`} value={value ?? ''} maxLength={ALT_MAX} placeholder="A few words, for people who cannot see it" onChangeText={onChange} />;
}
const styles = StyleSheet.create({ wide: { width: '100%', aspectRatio: 3, borderRadius: 12, borderWidth: 1 } });
