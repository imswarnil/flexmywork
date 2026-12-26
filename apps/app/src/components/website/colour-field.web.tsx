// One colour on the web: the browser's own colour box and the same colour as text, side by side.
import { useId } from 'react';

import './website.css';
import { useTheme } from '@/hooks/use-theme';

import type { ColourFieldProps } from './colour-field';
import { useHex } from './use-hex';

export function ColourField(props: ColourFieldProps) {
  const theme = useTheme(), id = useId();
  const { typed, bad, type, done } = useHex(props), { label, value, base, onChange } = props;
  return (
    <div className="site-colour" style={{ '--line': theme.edge, '--ink': theme.text, '--soft': theme.textSecondary, '--card': theme.raised } as React.CSSProperties}>
      <label htmlFor={id}>{label}</label>
      <input type="color" value={value || base} aria-label={`${label}: choose a colour`} onChange={(e) => onChange(e.target.value)} />
      <input id={id} type="text" value={typed} placeholder="As the theme" maxLength={7} spellCheck={false} autoComplete="off" aria-invalid={bad} onChange={(e) => type(e.target.value)} onBlur={done} />
      <button type="button" onClick={() => onChange('')} disabled={!value} aria-label={`${label}: back to the theme’s`}>Reset</button>
      {bad && <p role="status">Six letters or numbers after a #, like #1a2b3c.</p>}
    </div>
  );
}
