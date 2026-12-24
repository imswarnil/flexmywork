#!/usr/bin/env python3
"""Builds the logo files from one drawing. Run from apps/web:  python3 scripts/make-logo-assets.py
Needs rsvg-convert (brew install librsvg).
It writes the small set described in docs/brand.md: the mark in public/logo/, and the browser and app
icons in public/. The two wordmark PNGs (lockup*.png) and og.png are drawn by scripts/og-image.mjs."""
import struct, subprocess, pathlib

INK, CREAM, ORANGE = '#14161a', '#f6f4ee', '#ff5a1f'
PUB = pathlib.Path(__file__).resolve().parent.parent / 'public'
OUT = PUB / 'logo'
OUT.mkdir(exist_ok=True)

# Three log entries, the newest one orange: a long bar, a shorter bar and a dot. Together they read as F.
def mark(fg, cls=''):
    c = f'class="{cls}"' if cls else f'fill="{fg}"'
    return (f'<rect x="7" y="5.6" width="18" height="5.6" rx="2.8" {c}/><rect x="7" y="13.2" width="12.2" height="5.6" rx="2.8" {c}/>'
            f'<rect x="7" y="20.8" width="5.6" height="5.6" rx="2.8" fill="{ORANGE}"/>')

def svg(inner):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">{inner}</svg>\n'

def tile(bg, fg, scale, radius):
    # the mark's own centre is (16, 16); keep it centred in the tile at any scale
    tx, ty = 16 - 16 * scale, 16 - 16 * scale
    return svg(f'<rect width="32" height="32" rx="{radius}" fill="{bg}"/><g transform="translate({tx:.2f} {ty:.2f}) scale({scale})">{mark(fg)}</g>')

files = {
    # the mark alone
    'logo/mark.svg': svg(mark(INK)),
    'logo/mark-on-dark.svg': svg(mark(CREAM)),
    # the mark in a rounded tile: only used to make favicon.ico
    'logo/_tile.svg': tile(INK, CREAM, 0.72, 7.5),
    # full-bleed squares for app icons (the system rounds or masks them)
    'logo/_app.svg': tile(INK, CREAM, 0.68, 0),
    'logo/_maskable.svg': tile(INK, CREAM, 0.54, 0),
    # browser tab: follows the browser's light or dark theme
    'favicon.svg': ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none"><style>.e{fill:#14161a}@media (prefers-color-scheme:dark){.e{fill:#f6f4ee}}</style>'
                    f'{mark(INK, "e")}</svg>\n'),
}
for name, text in files.items():
    (PUB / name).write_text(text)

def png(src, dest, size):
    subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size), str(PUB / src), '-o', str(PUB / dest)], check=True)

for s in (128, 512):   # 128 for emails, 512 for everything else
    png('logo/mark.svg', f'logo/mark-{s}.png', s)
png('logo/_app.svg', 'apple-touch-icon.png', 180)
png('logo/_app.svg', 'icon-192.png', 192)
png('logo/_app.svg', 'icon-512.png', 512)
png('logo/_maskable.svg', 'icon-maskable-512.png', 512)

# favicon.ico for old browsers: 16, 32 and 48 px PNGs packed into one file
sizes, blobs = (16, 32, 48), []
for s in sizes:
    tmp = OUT / f'_ico{s}.png'
    png('logo/_tile.svg', f'logo/_ico{s}.png', s)
    blobs.append(tmp.read_bytes()); tmp.unlink()
head = struct.pack('<HHH', 0, 1, len(sizes))
offset, entries = 6 + 16 * len(sizes), b''
for s, b in zip(sizes, blobs):
    entries += struct.pack('<BBBBHHII', s, s, 0, 0, 1, 32, len(b), offset); offset += len(b)
(PUB / 'favicon.ico').write_bytes(head + entries + b''.join(blobs))
for f in OUT.glob('_*.svg'): f.unlink()

(PUB / 'site.webmanifest').write_text('''{
  "name": "Flexmywork",
  "short_name": "Flexmywork",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#f6f4ee",
  "theme_color": "#14161a",
  "icons": [
    { "src": "/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
''')
print('wrote', len(list(OUT.iterdir())), 'files in public/logo plus favicons, app icons and the manifest')
