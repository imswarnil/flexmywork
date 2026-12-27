// What a person hands out: the link of their page, and its QR code. A guest's page is made up and has no address of its own,
// so its code leads to our home page and there is no link to copy.
import { useState } from 'react';
import { Platform, Share } from 'react-native';

import { Button, Row, T } from '@/components/ui';

import { qrOf, qrSvg } from './qr';
import { QrCode } from './qr-code';
import { HOST } from './site';
import { canSave, copyText, savePicture, saveText } from './text-file';
import type { SiteDesk } from './use-site';

export const addressOf = (desk: SiteDesk) => `https://${HOST}${desk.live ? desk.site.handle : ''}`;
/** The address on the clipboard in a browser, and in the share sheet on a phone. */
export function useCopy(url: string): { copied: boolean; copy: () => void } {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const ok = Platform.OS === 'web' ? await copyText(url) : await Share.share({ message: url }).then(() => true, () => false);
    if (ok) { setCopied(true); setTimeout(() => setCopied(false), 2000); }
  };
  return { copied, copy: () => { void copy(); } };
}
export function QrPart({ desk }: { desk: SiteDesk }) {
  const url = addressOf(desk), name = `flexmywork-${desk.live ? desk.site.handle : 'home'}`;
  const svg = () => { const rows = qrOf(url); return rows && qrSvg(rows); };
  return (
    <>
      <QrCode text={url} />
      <T size="sm" tone="soft">{desk.live ? (desk.site.published ? 'For a printed resume, a badge or the last slide of a talk.' : 'It works once your page is published.') : 'This is the made-up person, so this code leads to our home page.'}</T>
      {canSave && (
        <Row>
          <Button quiet icon="download" onPress={() => { const s = svg(); if (s) savePicture(`${name}.png`, s, 1200); }}>PNG</Button>
          <Button quiet icon="download" onPress={() => { const s = svg(); if (s) saveText(`${name}.svg`, s, 'image/svg+xml'); }}>SVG, for print</Button>
        </Row>
      )}
    </>
  );
}
