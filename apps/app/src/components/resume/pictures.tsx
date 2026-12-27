// Small drawings of a page, for the choices that are easier to see than to read: the columns, the head of
// the page and the headings. Drawn in the colour of the words around them, so they work in light and dark.
import type { ColumnPlan, HeaderStyle, HeadingStyle, Pages } from '@/data/resume-layout';

const Frame = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => <svg className={`ed-pic ${className}`} viewBox="0 0 60 78" preserveAspectRatio="xMidYMin slice" aria-hidden="true"><rect className="is-paper" x="0.5" y="0.5" width="59" height="77" rx="3" />{children}</svg>;
const bars = (x: number, w: number, from: number, to: number, soft = true) => Array.from({ length: Math.floor((to - from) / 5) }, (_, i) => <rect key={`${x}-${i}`} className={i % 5 === 0 ? 'is-head' : soft ? 'is-soft' : undefined} x={x} y={from + i * 5} width={i % 5 === 0 ? w * 0.5 : i % 5 === 4 ? w * 0.7 : w} height="2" rx="1" />);
const Name = () => <><rect className="is-name" x="7" y="7" width="26" height="4" rx="1.5" /><rect className="is-soft" x="7" y="13.5" width="34" height="2" rx="1" /></>;

export function ColumnsPicture({ plan }: { plan: ColumnPlan }) {
  return <Frame><Name />{plan === 'one' ? bars(7, 46, 22, 74) : plan === 'equal' ? <>{bars(7, 21, 22, 74)}{bars(32, 21, 22, 74)}</> : plan === 'right' ? <>{bars(7, 28, 22, 74)}<rect className="is-tint" x="39" y="19" width="20.5" height="58" />{bars(42, 12, 22, 60)}</> : <>{bars(25, 28, 22, 74)}<rect className="is-tint" x="0.5" y="19" width="20.5" height="58" />{bars(6, 12, 22, 60)}</>}</Frame>;
}
export function LengthPicture({ pages }: { pages: Pages }) {
  const sheet = (x: number, y: number, key: string) => <g key={key} transform={`translate(${x} ${y})`}><rect className="is-paper" x="0.5" y="0.5" width="41" height="53" rx="2.5" /><rect className="is-name" x="5" y="5" width="18" height="3" rx="1" />{bars(5, 31, 13, 50)}</g>;
  return <svg className="ed-pic is-pages" viewBox="0 0 92 62" aria-hidden="true">{pages === 1 ? sheet(25, 4, 'a') : pages === 2 ? [sheet(4, 4, 'a'), sheet(47, 4, 'b')] : [sheet(44, 0, 'a'), sheet(27, 4, 'b'), sheet(8, 8, 'c')]}</svg>;
}
export function HeaderPicture({ kind }: { kind: HeaderStyle }) {
  const body = <><rect className="is-soft" x="5" y="28" width="62" height="2" rx="1" /><rect className="is-soft" x="5" y="33" width="50" height="2" rx="1" /></>;
  return (
    <svg className="ed-pic is-wide" viewBox="0 0 72 40" aria-hidden="true"><rect className="is-paper" x="0.5" y="0.5" width="71" height="39" rx="3" />
      {kind === 'band' && <path className="is-name" d="M3.5 1h65a2.5 2.5 0 0 1 2.5 2.5V22H1V3.5A2.5 2.5 0 0 1 3.5 1Z" />}
      {kind === 'centre' ? <><rect className="is-name" x="21" y="7" width="30" height="5" rx="1.5" /><rect className="is-soft" x="16" y="16" width="40" height="2" rx="1" /></>
        : kind === 'split' ? <><rect className="is-name" x="5" y="7" width="28" height="5" rx="1.5" /><rect className="is-soft" x="5" y="15" width="20" height="2" rx="1" />{[7, 11.5, 16].map((y) => <rect key={y} className="is-soft" x="49" y={y} width="18" height="2" rx="1" />)}</>
          : kind === 'band' ? <><rect className="is-on" x="5" y="6" width="28" height="5" rx="1.5" /><rect className="is-on" x="5" y="15" width="38" height="2" rx="1" /></>
            : <><rect className="is-name" x="5" y="7" width="28" height="5" rx="1.5" /><rect className="is-soft" x="5" y="16" width="42" height="2" rx="1" />{kind === 'theme' && <path className="is-star" d="m60 5 1.5 3.5L65 10l-3.5 1.5L60 15l-1.5-3.5L55 10l3.5-1.5Z" />}</>}
      {body}
    </svg>
  );
}
export const HeadingPicture = ({ kind }: { kind: HeadingStyle }) => <span className={`ed-heading is-${kind}`} aria-hidden="true">Skills</span>;
