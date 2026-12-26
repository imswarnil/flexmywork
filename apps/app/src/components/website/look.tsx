// Step two of the Website page: how it looks. Four small rooms: a theme, its colours and letters, how the page is laid
// out, and all of that as one file. Each changes the same `design` (design.ts), and the preview shows it at once.
import { useState } from 'react';

import { Segmented } from '@/components/ui';

import type { PublicPage } from './site';
import { LayoutRoom } from './look-layout';
import { FileRoom } from './look-file';
import { StyleRoom } from './look-style';
import { ThemeRoom } from './look-theme';
import type { SiteDesk } from './use-site';

const ROOMS = ['Theme', 'Style', 'Layout', 'File'] as const;
export function LookStep({ desk, page }: { desk: SiteDesk; page: PublicPage | null }) {
  const [room, setRoom] = useState<(typeof ROOMS)[number]>('Theme');
  return (
    <>
      <Segmented options={ROOMS} value={room} onChange={setRoom} />
      {room === 'Theme' && <ThemeRoom desk={desk} page={page} />}
      {room === 'Style' && <StyleRoom desk={desk} />}
      {room === 'Layout' && <LayoutRoom desk={desk} />}
      {room === 'File' && <FileRoom desk={desk} />}
    </>
  );
}
