// What is typed into a colour's text box: kept as it is while it is written, and used once it is a whole colour.
import { useState } from 'react';

import type { ColourFieldProps } from './colour-field';
import { isHex } from './design';

export function useHex({ value, onChange }: ColourFieldProps) {
  const [typed, setTyped] = useState<string | null>(null);
  const bad = typed !== null && typed.trim() !== '' && !isHex(typed.trim());
  return {
    typed: typed ?? value, bad,
    type: (text: string) => { const one = text.trim(), full = one && !one.startsWith('#') ? `#${one}` : one; setTyped(text); if (isHex(full)) { onChange(full.toLowerCase()); setTyped(null); } else if (!one) onChange(''); },
    done: () => setTyped(null),
  };
}
