// Settings, on the Website page: the address, taking the page down, the look as one file, and the guided start once more.
import { useState } from 'react';

import { Button, Card, Label, Row, T } from '@/components/ui';

import { HandleField } from './handle-field';
import { FileRoom } from './look-file';
import type { SiteDesk } from './use-site';

export function SettingsStep({ desk, sure, setSure, onGuide }: { desk: SiteDesk; /** Asking whether to take it down. */ sure: boolean; setSure: (on: boolean) => void; onGuide: () => void }) {
  const { site, busy } = desk;
  const [saved, setSaved] = useState(false);
  return (
    <>
      <Card>
        <Label>Your address</Label>
        <HandleField desk={desk} act="Save" onSaved={() => setSaved(true)} />
        {saved && <T size="sm" tone="soft">{site.published ? 'Saved. Your page has moved there.' : 'Saved.'}</T>}
      </Card>
      <Card>
        <Label>{site.published ? 'Take it down' : 'Your page is not public'}</Label>
        <T size="sm" tone="soft">{site.published ? 'The page and its pictures are removed from the public place at once. Your choices, your messages and your counts stay here, and you can publish again.' : 'Only you can see it. Publish it with the button at the top.'}</T>
        {site.published && (sure
          ? <Row><Button danger disabled={busy} onPress={() => { void desk.publish(false).then(() => setSure(false)); }}>{busy ? 'One moment' : 'Yes, take it down'}</Button><Button quiet onPress={() => setSure(false)}>Keep it</Button></Row>
          : <Row><Button quiet icon="eye-off" onPress={() => setSure(true)}>Unpublish</Button></Row>)}
      </Card>
      <FileRoom desk={desk} />
      <Card>
        <Label>The guided start</Label>
        <T size="sm" tone="soft">Address, look, what to show, publish: the four short steps again, with what you have chosen kept.</T>
        <Row><Button quiet icon="compass" onPress={onGuide}>Go through it again</Button></Row>
      </Card>
    </>
  );
}
