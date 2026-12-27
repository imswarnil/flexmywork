// Search and sharing, on the Website page: the link, the QR code, and whether search engines may list the page.
import { Button, Card, Label, Row, T, Toggle } from '@/components/ui';

import { QrPart, addressOf, useCopy } from './share';
import { HOST } from './site';
import type { SiteDesk } from './use-site';

export function SharingStep({ desk, onAddress }: { desk: SiteDesk; onAddress: () => void }) {
  const { site, live } = desk;
  const { copied, copy } = useCopy(addressOf(desk));
  return (
    <>
      <Card>
        <Label>Your link</Label>
        {site.handle ? <T selectable>{HOST}{site.handle}</T> : <T size="sm" tone="soft">You have no address yet.</T>}
        <Row>
          {live && !!site.handle && <Button quiet icon={copied ? 'check' : 'copy'} onPress={copy}>{copied ? 'Copied' : 'Copy link'}</Button>}
          <Button quiet icon="link" onPress={onAddress}>{site.handle ? 'Change the address' : 'Choose an address'}</Button>
        </Row>
        <T size="sm" tone="soft">{live ? 'One project can be shared too: open it on your page and copy the address you see then.' : 'This is the made-up person, so there is no link to copy.'}</T>
      </Card>
      {!!site.handle && <Card><Label>QR code</Label><QrPart desk={desk} /></Card>}
      <Card>
        <Label>Search engines</Label>
        <Toggle on={site.find} onChange={(find) => desk.change((now) => ({ ...now, find }))}>Let search engines find my page</Toggle>
        <T size="sm" tone="soft">Off, we ask search engines to leave your page out. On, they may list it, which can take weeks. Anyone with the link can read it either way.</T>
      </Card>
    </>
  );
}
