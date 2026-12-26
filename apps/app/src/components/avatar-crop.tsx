// Cutting a picked picture down to a square for the profile: drag it to place it, zoom in or out,
// then keep it. The square is made here, in the browser; only the square is sent.
import { useEffect, useRef, useState } from 'react';
import { Image, Platform, StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

import { IconButton, Sheet } from './popover';
import { Button, Row, T, Warn } from './ui';

const FRAME = 260, OUT = 512;
type Loaded = { url: string; w: number; h: number; el: HTMLImageElement };

export function AvatarCrop({ file, onCancel, onDone }: { file: Blob | null; onCancel: () => void; onDone: (square: Blob) => void }) {
  const theme = useTheme();
  const [img, setImg] = useState<Loaded | null>(null);
  const [zoom, setZoom] = useState(1);
  const [at, setAt] = useState({ x: 0, y: 0 });
  const [problem, setProblem] = useState<string | null>(null);
  const from = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- a new picture starts again
    setImg(null); setZoom(1); setProblem(null);
    if (!file || Platform.OS !== 'web') return;
    const url = URL.createObjectURL(file);
    const el = new window.Image();
    el.onload = () => { const base = FRAME / Math.min(el.naturalWidth, el.naturalHeight); setImg({ url, w: el.naturalWidth, h: el.naturalHeight, el }); setAt({ x: (FRAME - el.naturalWidth * base) / 2, y: (FRAME - el.naturalHeight * base) / 2 }); };
    el.onerror = () => setProblem('We could not open that picture. Try another one.');
    el.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const scale = img ? (FRAME / Math.min(img.w, img.h)) * zoom : 1;
  const w = img ? img.w * scale : FRAME, h = img ? img.h * scale : FRAME;
  const clamp = (x: number, y: number, ww = w, hh = h) => ({ x: Math.min(0, Math.max(FRAME - ww, x)), y: Math.min(0, Math.max(FRAME - hh, y)) });
  const zoomTo = (z: number) => {
    if (!img) return;
    const next = Math.min(3, Math.max(1, z)), s = (FRAME / Math.min(img.w, img.h)) * next;
    // Keep the middle of the frame where it is.
    const cx = (FRAME / 2 - at.x) / scale, cy = (FRAME / 2 - at.y) / scale;
    setZoom(next); setAt(clamp(FRAME / 2 - cx * s, FRAME / 2 - cy * s, img.w * s, img.h * s));
  };
  const hold = (el: unknown) => {
    if (Platform.OS !== 'web' || !el) return;
    const node = el as HTMLElement;
    node.onpointerdown = (e) => { from.current = { px: e.clientX, py: e.clientY, x: at.x, y: at.y }; node.setPointerCapture?.(e.pointerId); };
    node.onpointermove = (e) => { const f = from.current; if (f) setAt(clamp(f.x + e.clientX - f.px, f.y + e.clientY - f.py)); };
    node.onpointerup = node.onpointercancel = () => { from.current = null; };
    node.onkeydown = (e) => { const d: Record<string, [number, number]> = { ArrowLeft: [12, 0], ArrowRight: [-12, 0], ArrowUp: [0, 12], ArrowDown: [0, -12] }; if (d[e.key]) { e.preventDefault(); setAt(clamp(at.x + d[e.key][0], at.y + d[e.key][1])); } };
  };
  const keep = () => {
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = OUT; canvas.height = OUT;
    const ctx = canvas.getContext('2d');
    if (!ctx) { setProblem('This browser could not cut the picture.'); return; }
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, OUT, OUT);
    ctx.drawImage(img.el, -at.x / scale, -at.y / scale, FRAME / scale, FRAME / scale, 0, 0, OUT, OUT);
    canvas.toBlob((blob) => (blob ? onDone(blob) : setProblem('This browser could not cut the picture.')), 'image/jpeg', 0.9);
  };
  return (
    <Sheet open={!!file} onClose={onCancel} title="Your picture" icon="user" width={380}
      foot={<Row><Button icon="check" onPress={keep} disabled={!img}>Use this picture</Button><Button quiet onPress={onCancel}>Cancel</Button></Row>}>
      <View style={styles.body}>
        <T size="sm" tone="soft">Drag the picture to place it in the square. Only the square is kept.</T>
        {problem && <Warn>{problem}</Warn>}
        <View ref={hold} {...({ tabIndex: 0, dataSet: { crop: 'frame' } } as object)} accessibilityLabel="The square that is kept. Drag, or use the arrow keys, to move the picture." style={[styles.frame, { borderColor: theme.text, backgroundColor: theme.backgroundSelected }]}>
          {img && <Image source={{ uri: img.url }} style={{ position: 'absolute', left: at.x, top: at.y, width: w, height: h }} {...({ draggable: false } as object)} />}
        </View>
        <Row style={styles.zoom}>
          <IconButton icon="zoom-out" label="Zoom out" onPress={() => zoomTo(zoom - 0.25)} tone={zoom <= 1 ? 'soft' : undefined} />
          <T size="sm" tone="soft">{Math.round(zoom * 100)}%</T>
          <IconButton icon="zoom-in" label="Zoom in" onPress={() => zoomTo(zoom + 0.25)} tone={zoom >= 3 ? 'soft' : undefined} />
        </Row>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { padding: Spacing.three, gap: Spacing.three, alignItems: 'center' },
  frame: { width: FRAME, height: FRAME, borderRadius: 18, borderWidth: 2, overflow: 'hidden', ...({ cursor: 'move', touchAction: 'none', outlineStyle: 'none' } as object) },
  zoom: { gap: Spacing.two },
});
