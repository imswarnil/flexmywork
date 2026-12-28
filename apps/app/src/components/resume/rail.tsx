// The slim rail at the left of the editor: one picture and one word for each panel. Pressing the one that is
// open puts the panel away.
import { Icon, type IconName } from '@/components/icon';

export const PANELS = [
  { id: 'sections', label: 'Sections', icon: 'list' },
  { id: 'log', label: 'Your log', icon: 'book-open' },
  { id: 'layout', label: 'Layout', icon: 'layout' },
  { id: 'design', label: 'Design', icon: 'droplet' },
  { id: 'details', label: 'Details', icon: 'user' },
  { id: 'tailor', label: 'Tailor', icon: 'crosshair' },
  { id: 'check', label: 'Check', icon: 'check-circle' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
export type PanelId = (typeof PANELS)[number]['id'];

/** `todo` is how many things are left to put right. */
export function Rail({ now, pick, todo }: { now: PanelId | null; pick: (id: PanelId) => void; todo: number }) {
  return (
    <nav className="ed-rail" aria-label="Panels">
      {PANELS.map((p) => (
        <button type="button" key={p.id} aria-pressed={now === p.id} aria-label={p.id === 'check' && todo ? `${p.label}, ${todo} to put right` : p.label} onClick={() => pick(p.id)}>
          <i><Icon name={p.icon} size={18} color="currentColor" />{p.id === 'check' && todo > 0 && <b>{todo}</b>}</i><span>{p.label}</span>
        </button>
      ))}
    </nav>
  );
}
