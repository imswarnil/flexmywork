#!/usr/bin/env python3
"""Builds every logo file from one drawing. Run from apps/web:  python3 scripts/make-logo-assets.py
Needs rsvg-convert (brew install librsvg). Wordmark PNGs are exported separately from /brand/lockup/."""
import struct, subprocess, pathlib

INK, CREAM, ORANGE = '#14161a', '#f6f4ee', '#ff5a1f'
PUB = pathlib.Path(__file__).resolve().parent.parent / 'public'
OUT = PUB / 'logo'
OUT.mkdir(exist_ok=True)

def mark(fg):
    return (f'<path d="M6.8 5.2a2.2 2.2 0 0 1 4.4 0V21.5q0 3.8-2.2 7.5-2.2-3.7-2.2-7.5z" fill="{ORANGE}"/>'
            f'<rect x="14.6" y="4" width="13" height="5" rx="2.5" fill="{fg}"/>'
            f'<rect x="14.6" y="12.6" width="8.6" height="5" rx="2.5" fill="{fg}"/>')

def svg(inner):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">{inner}</svg>\n'

def tile(bg, fg, scale, radius):
    # the mark's own centre is (17.2, 16); keep it centred in the tile at any scale
    tx, ty = 16 - 17.2 * scale, 16 - 16 * scale
    return svg(f'<rect width="32" height="32" rx="{radius}" fill="{bg}"/><g transform="translate({tx:.2f} {ty:.2f}) scale({scale})">{mark(fg)}</g>')

files = {
    # the mark alone
    'logo/mark.svg': svg(mark(INK)),
    'logo/mark-dark.svg': svg(mark(CREAM)),
    # the mark in a rounded tile
    'logo/tile.svg': tile(INK, CREAM, 0.72, 7.5),
    'logo/tile-light.svg': tile(CREAM, INK, 0.72, 7.5),
    # full-bleed squares for app icons (the system rounds or masks them)
    'logo/_app.svg': tile(INK, CREAM, 0.68, 0),
    'logo/_app-light.svg': tile(CREAM, INK, 0.68, 0),
    'logo/_maskable.svg': tile(INK, CREAM, 0.54, 0),
    'logo.svg': svg(mark(INK)),
    # browser tab: follows the browser's light or dark theme
    'favicon.svg': ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none"><style>.e{fill:#14161a}@media (prefers-color-scheme:dark){.e{fill:#f6f4ee}}</style>'
                    f'<path d="M6.8 5.2a2.2 2.2 0 0 1 4.4 0V21.5q0 3.8-2.2 7.5-2.2-3.7-2.2-7.5z" fill="{ORANGE}"/>'
                    '<rect class="e" x="14.6" y="4" width="13" height="5" rx="2.5"/><rect class="e" x="14.6" y="12.6" width="8.6" height="5" rx="2.5"/></svg>\n'),
}
for name, text in files.items():
    (PUB / name).write_text(text)

def png(src, dest, size):
    subprocess.run(['rsvg-convert', '-w', str(size), '-h', str(size), str(PUB / src), '-o', str(PUB / dest)], check=True)

for s in (64, 128, 256, 512, 1024):
    png('logo/mark.svg', f'logo/mark-{s}.png', s)
    png('logo/mark-dark.svg', f'logo/mark-dark-{s}.png', s)
    png('logo/tile.svg', f'logo/tile-{s}.png', s)
    png('logo/tile-light.svg', f'logo/tile-light-{s}.png', s)
png('logo/_app.svg', 'apple-touch-icon.png', 180)
png('logo/_app.svg', 'icon-192.png', 192)
png('logo/_app.svg', 'icon-512.png', 512)
png('logo/_app-light.svg', 'icon-light-512.png', 512)
png('logo/_maskable.svg', 'icon-maskable-512.png', 512)

# favicon.ico for old browsers: 16, 32 and 48 px PNGs packed into one file
sizes, blobs = (16, 32, 48), []
for s in sizes:
    tmp = OUT / f'_ico{s}.png'
    png('logo/tile.svg', f'logo/_ico{s}.png', s)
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
