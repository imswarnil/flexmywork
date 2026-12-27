// The menu of everything that can be put on a resume, from the plus between two sections. The gallery with
// pictures is add-panel.tsx.
import type { IconName } from '@/components/icon';
import { MenuItem, MenuLabel } from '@/components/popover';
import { WIDGETS, WIDGET_GROUPS, type Widget } from '@/data/resume-widgets';

export function WidgetMenu({ pick }: { pick: (w: Widget) => void }) {
  return <>{WIDGET_GROUPS.map((g) => <div key={g}><MenuLabel>{g}</MenuLabel>{WIDGETS.filter((w) => w.group === g).map((w) => <MenuItem key={w.id} icon={w.icon as IconName} note={w.says} onPress={() => pick(w)}>{w.name}</MenuItem>)}</div>)}</>;
}
