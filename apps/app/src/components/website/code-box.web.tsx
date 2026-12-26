// A small editor: line numbers beside a plain text box, with the lines that need a look marked. The box is as tall as
// its text, and both move together in one scrolling frame.
import { useEffect, useRef } from 'react';

import './website.css';
import { useTheme } from '@/hooks/use-theme';

import type { CodeBoxProps } from './code-box';

const HIGH = 21;   // the height of a line, as in website.css
export function CodeBox({ label, value, bad, worth, go, onChange }: CodeBoxProps) {
  const theme = useTheme();
  const box = useRef<HTMLDivElement>(null), area = useRef<HTMLTextAreaElement>(null);
  const lines = value.split('\n');
  useEffect(() => {
    if (!go || !area.current || !box.current) return;
    const all = area.current.value.split('\n'), from = all.slice(0, go.line - 1).reduce((n, l) => n + l.length + 1, 0);
    area.current.focus({ preventScroll: true });
    area.current.setSelectionRange(from, from + (all[go.line - 1]?.length ?? 0));
    box.current.scrollTo({ top: Math.max(0, (go.line - 4) * HIGH) });
  }, [go]);
  return (
    <div ref={box} className="site-code" style={{ '--line': theme.edge, '--ink': theme.text, '--soft': theme.textSecondary, '--card': theme.raised, '--danger': theme.danger } as React.CSSProperties}>
      <ol aria-hidden="true">{lines.map((_, i) => <li key={i} data-mark={bad.includes(i + 1) ? 'bad' : worth.includes(i + 1) ? 'worth' : undefined}>{i + 1}</li>)}</ol>
      <textarea ref={area} aria-label={label} aria-invalid={bad.length > 0} value={value} rows={lines.length + 1} cols={Math.max(30, ...lines.map((l) => l.length + 2))} wrap="off" spellCheck={false} autoCapitalize="off" autoCorrect="off"
        onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
