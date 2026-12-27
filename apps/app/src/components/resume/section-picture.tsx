// One section drawn on its own, by the same hand that draws the page, in the look the resume has now.
import { memo, type CSSProperties } from 'react';

import { PAPERS, type Doc, type Sec } from '@/data/resume-doc';
import { columnWidth } from '@/data/resume-layout';

import { useWidth } from './parts';
import { Sheet } from './sheet';

const MM = 96 / 25.4;
/** `wide` is how wide the paper under it is, in millimetres. Left out, it is the width of the column it goes to. */
export const SectionPicture = memo(function SectionPicture({ doc, sec, wide }: { doc: Doc; sec: Sec; wide?: number }) {
  const [ref, width] = useWidth<HTMLSpanElement>(), w = wide ?? columnWidth(doc.design, sec.column, PAPERS[doc.design.paper].w);
  return (
    <span className="sp" ref={ref} aria-hidden inert style={{ '--sp-zoom': Math.min(1.15, width / (w * MM)), '--ed-w': `${w}mm` } as CSSProperties}>
      {width > 0 && <span className="sp-in"><Sheet doc={{ ...doc, sections: [sec] }} thumb only={{ column: sec.column, wide: w }} /></span>}
    </span>
  );
});
