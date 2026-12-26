// The widgets: everything that can be put on a resume. As a panel beside the page, each one is dragged to
// where it should stand, or pressed (with a mouse, a finger or the keyboard) to land after the section the
// person is in. As a menu it opens from the plus between two sections.
import { Icon, type IconName } from '@/components/icon';
import { MenuItem, MenuLabel } from '@/components/popover';
import { WIDGETS, WIDGET_GROUPS, type Widget } from '@/data/resume-widgets';

import { dragNew } from './sortable';

export function WidgetMenu({ pick }: { pick: (w: Widget) => void }) {
  return <>{WIDGET_GROUPS.map((g) => <div key={g}><MenuLabel>{g}</MenuLabel>{WIDGETS.filter((w) => w.group === g).map((w) => <MenuItem key={w.id} icon={w.icon as IconName} note={w.says} onPress={() => pick(w)}>{w.name}</MenuItem>)}</div>)}</>;
}

export function WidgetPanel({ add }: { add: (w: Widget, at?: { list: string; beforeId: string | null }) => void }) {
  return (
    <div className="ed-widgets">
      <p className="ed-note">Drag one onto the page, or press it to put it after the section you are in. It starts empty, or with what you saved about yourself. Prompts in grey never print.</p>
      {WIDGET_GROUPS.map((g) => (
        <section key={g} aria-label={g}>
          <h3>{g}</h3>
          <div>
            {WIDGETS.filter((w) => w.group === g).map((w) => (
              <button type="button" key={w.id} title={w.says} onClick={() => add(w)} onPointerDown={(e) => dragNew(e, { accepts: 'section', label: w.name, onDrop: (at) => { if (at) add(w, at); } })}>
                <i><Icon name={w.icon as IconName} size={16} /></i><b>{w.name}</b><small>{w.says}</small>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
