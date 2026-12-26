// A button that asks for a file. Phones: picking files comes with the phone apps, so for now the
// button is there, switched off, and says so. The browser's own version is `file-button.web.tsx`.
import type { ReactNode } from 'react';

import type { IconName } from './icon';
import { Button } from './ui';

export type FileButtonProps = { accept: string[]; multiple?: boolean; onFiles: (files: File[]) => void; children?: ReactNode; icon?: IconName; quiet?: boolean; disabled?: boolean; label?: string; /** Names the hidden input, so a test can find it. */ name?: string };

export function FileButton({ children, icon = 'upload', quiet, label }: FileButtonProps) {
  return <Button icon={icon} quiet={quiet} disabled label={label ?? 'Choosing a file works in the browser for now'}>{children}</Button>;
}
export const canPickFiles = false;
