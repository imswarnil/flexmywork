// The web's half of qr-code.tsx.
import './website.css';
import { qrOf, qrPath } from './qr';

export function QrCode({ text, size = 200 }: { text: string; size?: number }) {
  const rows = qrOf(text);
  if (!rows) return null;
  const { path, side } = qrPath(rows);
  return <svg className="site-qr" role="img" aria-label={`A QR code that leads to ${text}`} viewBox={`0 0 ${side} ${side}`} width={size} height={size} shapeRendering="crispEdges"><path d={path} /></svg>;
}
