// A window over the resume pages: in the middle, with the page behind it. Escape and a press beside it close it.
import { useEffect, useRef, type ReactNode } from 'react';

import { useVars } from './parts';

export function Window({ label, onClose, children, className = '' }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null), vars = useVars();
  useEffect(() => { const el = ref.current; if (el && !el.open) el.showModal(); return () => el?.close(); }, []);
  return <dialog ref={ref} className={`ed-window ${className}`} style={vars} aria-label={label} onCancel={(e) => { e.preventDefault(); e.stopPropagation(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="ed-window-in">{children}</div></dialog>;
}
