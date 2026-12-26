// A button that asks for a file, in the browser: the app's own button, and the browser's file box
// kept out of sight behind it. The same file can be picked twice in a row.
import { useRef } from 'react';

import type { FileButtonProps } from './file-button';
import { Button } from './ui';

export function FileButton({ accept, multiple, onFiles, children, icon = 'upload', quiet, disabled, label, name }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={input} type="file" hidden accept={accept.join(',')} multiple={multiple} data-upload={name} tabIndex={-1} aria-hidden
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) onFiles(files); }} />
      <Button icon={icon} quiet={quiet} disabled={disabled} label={label} onPress={() => input.current?.click()}>{children}</Button>
    </>
  );
}
export const canPickFiles = true;
