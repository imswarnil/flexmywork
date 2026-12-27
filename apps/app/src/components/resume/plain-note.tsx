// Shown where logos or icons are asked for on a page that is kept plain: why there are none, and two ways to have them.
import { KINDS, themeOf, type Doc } from '@/data/resume-doc';
import { takeColumns } from '@/data/resume-layout';

import { Btn } from './parts';

export function PlainNote({ doc, change, what }: { doc: Doc; change: (fn: (doc: Doc) => void, key?: string) => void; what: string }) {
  return (
    <div className="ed-offer">
      <p><b>{themeOf(doc.design.theme).name}</b> in one column is kept free of {what}, so applicant systems read it well. With a side column it can show them.</p>
      <Btn small icon="columns" onPress={() => change((d) => takeColumns(d, 'right', (s) => !!KINDS[s.kind].side))}>Add a side column</Btn>
    </div>
  );
}
