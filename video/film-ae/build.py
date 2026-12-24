#!/usr/bin/env python3
"""Writes the After Effects project for the Flexmywork film as JSON (film.json).

The film is one 60 second comp cut to "Unity" (105 BPM). The quiet intro carries the
problem; the drop lands on the answer. Everything is shape and text layers, so it stays
editable in After Effects after import.
"""
import json, os, copy, math, sys, wave
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
MUSIC = '/Users/swarnil/Music/Music/Media.localized/Music/TheFatRat/Unity/Unity 1.mp3'
MUSIC_AT = 27.558          # track time that plays at film 0 (a bar line; the drop is 8 bars later)
BEAT = 60 / 105.0
BAR = BEAT * 4
MODE = sys.argv[1] if len(sys.argv) > 1 else 'h'      # h = 16:9 film, v = 9:16 reel
VERT = MODE == 'v'
W, H, FPS, DUR = (1080, 1920, 30, 60) if VERT else (1920, 1080, 30, 60)
CX, CY = W / 2, H / 2
def hv(h, v): return v if VERT else h


def bar(n): return n * BAR
def beat(n): return n * BEAT


def rgb(h): return [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]


CREAM, INK, OR, TEAL, SUN, WHITE, MUTED, DIM = (rgb(c) for c in
    ('#f6f4ee', '#14161a', '#ff5a1f', '#1fa59c', '#f2b705', '#fffdf8', '#9a9da5', '#2a2e36'))
BLUSH = rgb('#ffb199')
DISPLAY, BODY, BOLD = 'BricolageGrotesque-ExtraBold', 'HankenGrotesk-Medium', 'HankenGrotesk-Bold'

_fonts = {}
def text_width(s, font, size, tracking=0):
    if font not in _fonts:
        f = TTFont(os.path.join(HERE, 'fonts', font + '.ttf'))
        _fonts[font] = (f.getBestCmap(), f['hmtx'], f['head'].unitsPerEm)
    cmap, hmtx, upm = _fonts[font]
    w = sum(hmtx[cmap.get(ord(ch), '.notdef')][0] for ch in s)
    return w * size / upm + tracking * size / 1000 * len(s)


# ---------------------------------------------------------------- keyframes
BEZ, LIN, HOLD = 6613, 6612, 6614

def is_keys(v):
    return isinstance(v, list) and v and isinstance(v[0], tuple)

def keyframes(keys, dims):
    """keys: [(time, value[, ease])]. ease describes the move INTO that key:
    out = fast then settle, in = slow then fast, io = both, lin, hold."""
    out = []
    for t, v, *e in keys:
        out.append({'time': round(t, 4), 'value': v, 'inInterp': LIN, 'outInterp': LIN,
                    'inEase': [{'speed': 0, 'influence': 33} for _ in range(dims)],
                    'outEase': [{'speed': 0, 'influence': 33} for _ in range(dims)], '_e': e[0] if e else 'out'})
    for i in range(1, len(out)):
        a, b, e = out[i - 1], out[i], out[i]['_e']
        if e == 'hold': a['outInterp'] = HOLD
        elif e == 'out':
            b['inInterp'] = BEZ; b['inEase'] = [{'speed': 0, 'influence': 82} for _ in range(dims)]
        elif e == 'in':
            a['outInterp'] = BEZ; a['outEase'] = [{'speed': 0, 'influence': 75} for _ in range(dims)]
        elif e == 'io':
            a['outInterp'] = BEZ; a['outEase'] = [{'speed': 0, 'influence': 60} for _ in range(dims)]
            b['inInterp'] = BEZ; b['inEase'] = [{'speed': 0, 'influence': 60} for _ in range(dims)]
    names = {BEZ: 'bezier', LIN: 'linear', HOLD: 'hold'}
    for k in out:
        del k['_e']
        k['inInterpName'], k['outInterpName'] = names[k['inInterp']], names[k['outInterp']]
    return out

def prop(name, match, vtype, value, dims=1, conv=lambda v: v):
    if is_keys(value):
        ks = [(k[0], conv(k[1])) + tuple(k[2:]) for k in value]
        return {'name': name, 'matchName': match, 'propertyValueType': vtype, 'value': ks[0][1], 'keyframes': keyframes(ks, dims)}
    return {'name': name, 'matchName': match, 'propertyValueType': vtype, 'value': conv(value)}

_gid = [0]
def group(name, match, props=(), groups=()):
    if match.startswith('ADBE Vector ') and match not in ('ADBE Vectors Group', 'ADBE Vector Transform Group'):
        _gid[0] += 1
        name = '%s %d' % (name, _gid[0])
    return {'name': name, 'matchName': match, 'properties': list(props), 'groups': list(groups)}


# ---------------------------------------------------------------- shape contents
def ell(size, pos=(0, 0)):
    return group('Ellipse', 'ADBE Vector Shape - Ellipse', [
        prop('Size', 'ADBE Vector Ellipse Size', 'TwoD', size, 2, lambda v: [v, v] if not isinstance(v, (list, tuple)) else list(v)),
        prop('Position', 'ADBE Vector Ellipse Position', 'TwoD_SPATIAL', pos, 1, list)])

def rect(size, pos=(0, 0), r=0):
    return group('Rect', 'ADBE Vector Shape - Rect', [
        prop('Size', 'ADBE Vector Rect Size', 'TwoD', size, 2, list),
        prop('Position', 'ADBE Vector Rect Position', 'TwoD_SPATIAL', pos, 1, list),
        prop('Roundness', 'ADBE Vector Rect Roundness', 'OneD', r)])

def shp(verts, ins=None, outs=None, closed=False):
    z = [[0, 0] for _ in verts]
    return {'__kind': 'Shape', 'closed': closed, 'vertices': [list(v) for v in verts],
            'inTangents': [list(v) for v in ins] if ins else z, 'outTangents': [list(v) for v in outs] if outs else z}

def path(shape):
    """shape: a shp() value, or keys of them."""
    return group('Path', 'ADBE Vector Shape - Group', [prop('Path', 'ADBE Vector Shape', 'SHAPE', shape)])

def fill(c, op=100):
    return group('Fill', 'ADBE Vector Graphic - Fill', [
        prop('Color', 'ADBE Vector Fill Color', 'COLOR', c, 4, lambda v: list(v) + [1]),
        prop('Opacity', 'ADBE Vector Fill Opacity', 'OneD', op)])

def stroke(c, w, cap=2, join=2):
    return group('Stroke', 'ADBE Vector Graphic - Stroke', [
        prop('Color', 'ADBE Vector Stroke Color', 'COLOR', c, 4, lambda v: list(v) + [1]),
        prop('Opacity', 'ADBE Vector Stroke Opacity', 'OneD', 100),
        prop('Stroke Width', 'ADBE Vector Stroke Width', 'OneD', w),
        prop('Line Cap', 'ADBE Vector Stroke Line Cap', 'OneD', cap),
        prop('Line Join', 'ADBE Vector Stroke Line Join', 'OneD', join)])

def trim(end, start=0):
    return group('Trim', 'ADBE Vector Filter - Trim', [
        prop('Start', 'ADBE Vector Trim Start', 'OneD', start),
        prop('End', 'ADBE Vector Trim End', 'OneD', end)])

def G(name, items, pos=(0, 0), scale=100, rot=0, op=100):
    sc = lambda v: [v, v] if not isinstance(v, (list, tuple)) else list(v)
    return group(name, 'ADBE Vector Group', [], [
        group('Contents', 'ADBE Vectors Group', [], items),
        group('Transform', 'ADBE Vector Transform Group', [
            prop('Anchor Point', 'ADBE Vector Anchor', 'TwoD_SPATIAL', (0, 0), 1, list),
            prop('Position', 'ADBE Vector Position', 'TwoD_SPATIAL', pos, 1, list),
            prop('Scale', 'ADBE Vector Scale', 'TwoD', scale, 2, sc),
            prop('Rotation', 'ADBE Vector Rotation', 'OneD', rot),
            prop('Opacity', 'ADBE Vector Group Opacity', 'OneD', op)])])


# ---------------------------------------------------------------- layers
LAYERS = []

def transform(pos, scale, rot, op, anchor=(0, 0)):
    sc = lambda v: [v, v, 100] if not isinstance(v, (list, tuple)) else list(v) + [100]
    p3 = lambda v: list(v) + [0]
    return group('Transform', 'ADBE Transform Group', [
        prop('Anchor Point', 'ADBE Anchor Point', 'ThreeD_SPATIAL', anchor, 1, p3),
        prop('Position', 'ADBE Position', 'ThreeD_SPATIAL', pos, 1, p3),
        prop('Scale', 'ADBE Scale', 'ThreeD', scale, 3, sc),
        prop('Rotation', 'ADBE Rotate Z', 'OneD', rot),
        prop('Opacity', 'ADBE Opacity', 'OneD', op)])

def layer(kind, name, t0, t1, z, pos=(CX, CY), scale=100, rot=0, op=100, parent=None, anchor=(0, 0), **extra):
    L = {'name': name, 'type': kind, 'enabled': True, 'solo': False, 'shy': False, 'locked': False,
         'inPoint': round(max(0, t0), 4), 'outPoint': round(min(DUR, t1), 4), 'startTime': 0, 'stretch': 100,
         'parentIndex': None, 'parent': None, 'label': 1 + (int(z) // 100) % 15,
         'transformGroup': transform(pos, scale, rot, op, anchor), 'effectsGroup': None, 'masksGroup': None,
         '_z': z + len(LAYERS) * 1e-4, '_parent': parent}
    L.update(extra)
    LAYERS.append(L)
    return name

_n = [0]
def uid(s):
    _n[0] += 1
    return '%s %d' % (s, _n[0])

def shape(name, groups, t0, t1, z, **kw):
    """One drawn shape per layer: the importer merges sibling shapes of the same kind, so a
    drawing with several parts becomes an empty carrier layer with one child layer per part."""
    root = lambda gs: group('Contents', 'ADBE Root Vectors Group', [], gs)
    pieces = []
    for g in groups:
        items = g['groups'][0]['groups']
        shapes = [i for i in items if i['matchName'].startswith('ADBE Vector Shape')]
        paint = [i for i in items if not i['matchName'].startswith('ADBE Vector Shape')]
        for sh in shapes:
            p = copy.deepcopy(g)
            p['groups'][0]['groups'] = [copy.deepcopy(sh)] + copy.deepcopy(paint)
            pieces.append(p)
    if len(pieces) == 1:
        return layer('ShapeLayer', uid(name), t0, t1, z, contentsGroup=root(pieces), **kw)
    carrier = layer('ShapeLayer', uid(name), t0, t1, z, contentsGroup=root([]), **kw)
    for p in reversed(pieces):   # the first part drawn sits on top
        layer('ShapeLayer', uid(name + ' part'), t0, t1, z, pos=(0, 0), parent=carrier, op=kw.get('op', 100), contentsGroup=root([p]))
    return carrier

JUST = {'l': '7413', 'r': '7414', 'c': '7415'}
def text(s, font, size, color, t0, t1, z, pos, just='c', tracking=None, **kw):
    if tracking is None: tracking = -28 if font == DISPLAY else 0
    doc = {'__kind': 'TextDocument', 'text': s, 'font': font, 'fontSize': size, 'fillColor': list(color),
           'strokeColor': None, 'strokeWidth': 0, 'justification': JUST[just], 'tracking': tracking, 'leading': size * 1.1,
           'baselineShift': 0, 'applyFill': True, 'applyStroke': False, 'boxText': False, 'boxTextSize': None, 'boxTextPos': None}
    doc['justification'] = JUST['l']
    w = text_width(s, font, size, tracking)
    ax, ay = w / 2, -size * 0.35
    dx = {'l': w / 2, 'c': 0, 'r': -w / 2}[just]
    mv = lambda p: (p[0] + dx, p[1] + ay)
    pos = [(k[0], mv(k[1])) + tuple(k[2:]) for k in pos] if is_keys(pos) else mv(pos)
    kw['anchor'] = (ax, ay)
    tg = group('Text', 'ADBE Text Properties', [prop('Source Text', 'ADBE Text Document', 'TEXT_DOCUMENT', doc)])
    return layer('TextLayer', uid(s[:18]), t0, t1, z, pos=pos, text=s, fontSize=size, font=font, fillColor=list(color), textGroup=tg, **kw)


# ---------------------------------------------------------------- motion helpers
def pop(t, to=100, d=0.34):
    return [(t, 0), (t + d * 0.55, to * 1.13, 'out'), (t + d, to, 'io')]

def fade(t0, t1, d_in=0.16, d_out=0.18, top=100):
    return [(t0, 0), (t0 + d_in, top, 'lin'), (t1 - d_out, top, 'hold'), (t1, 0, 'lin')]

def rise(pos, t, dy=46, d=0.36):
    return [(t, (pos[0], pos[1] + dy)), (t + d, pos, 'out')]

def line(s, font, size, color, t, out, z, pos, just='c', dy=46, maxw=None, **kw):
    """A whole line that rises in and fades out."""
    w = text_width(s, font, size, -28 if font == DISPLAY else 0)
    if maxw and w > maxw: size = size * maxw / w
    kw.setdefault('op', fade(t, out))
    return text(s, font, size, color, t, out, z, pos=rise(pos, t, dy), just=just, **kw)

GAP = 0.27
def line_w(s, font, size, tracking):
    ws = s.split(' ')
    return sum(text_width(w, font, size, tracking) for w in ws) + size * GAP * (len(ws) - 1)

def words(s, font, size, color, t, out, z, pos, just='c', step=BEAT / 2, tracking=None, maxw=None, **kw):
    """Kinetic line: each word lands on its own step."""
    if tracking is None: tracking = -28 if font == DISPLAY else 0
    if maxw:
        w = line_w(s, font, size, tracking)
        if w > maxw: size = size * maxw / w
    ws = s.split(' ')
    widths = [text_width(w, font, size, tracking) for w in ws]
    sp = size * GAP
    total = sum(widths) + sp * (len(ws) - 1)
    x = pos[0] - (total / 2 if just == 'c' else total if just == 'r' else 0)
    for i, w in enumerate(ws):
        ti = t + i * step
        text(w, font, size, color, ti, out, z, pos=rise((x, pos[1]), ti, 60, 0.3), just='l', tracking=tracking,
             scale=[(ti, 82), (ti + 0.17, 106, 'out'), (ti + 0.3, 100, 'io')], op=fade(ti, out, 0.1), **kw)
        x += widths[i] + sp
    return t + len(ws) * step

def block(lines, font, size, color, t, out, z, pos, just='c', step=BEAT / 4, lead=1.14, maxw=None, **kw):
    """Several kinetic lines, one size for all, each line starting as the one above finishes."""
    lines = [(l, color) if isinstance(l, str) else l for l in lines]
    tr = -28 if font == DISPLAY else 0
    if maxw:
        widest = max(line_w(l, font, size, tr) for l, _ in lines)
        if widest > maxw: size = size * maxw / widest
    ti = t
    for i, (l, c) in enumerate(lines):
        ti = words(l, font, size, c, ti, out, z, (pos[0], pos[1] + i * size * lead), just=just, step=step, **kw)
    return ti

SFX = []
def sfx(name, t, db=-7):
    SFX.append((name, max(0, t), db))

def wipe(color, t, t1, z, at=None, d=0.5):
    """A circle of the next colour opens from a point and becomes the background."""
    sfx('whoosh', t - 0.06)
    shape('wipe', [G('c', [ell([(t, 0), (t + d, 2800, 'io')]), fill(color)])], t, t1, z, pos=at or (CX, CY))

def slide(color, t, t1, z, frm='r', accent=None, d=0.5):
    """The next colour pushes in from one side, led by a stripe of an accent colour."""
    start = {'r': (W * 1.5 + 60, CY), 'l': (-W / 2 - 60, CY), 't': (CX, -H / 2 - 60), 'b': (CX, H * 1.5 + 60)}[frm]
    sfx('whoosh', t - 0.04)
    if accent:
        shape('stripe', [G('r', [rect((W + 80, H + 80)), fill(accent)])], t, t + d + 0.4, z - 0.5, pos=[(t, start), (t + d, (CX, CY), 'io')])
    lag = 0.09 if accent else 0
    shape('slide', [G('r', [rect((W + 80, H + 80)), fill(color)])], t + lag, t1, z, pos=[(t + lag, start), (t + lag + d, (CX, CY), 'io')])

def bars(color, t, t1, z, n=None, d=0.42):
    """The next colour arrives as bars that shut alternately from the top and the bottom."""
    n = n or hv(6, 4)
    sfx('swish', t - 0.02)
    bw = W / n
    for i in range(n):
        x = bw * (i + 0.5)
        ti = t + i * 0.045
        y0 = CY + (H + 40) * (1 if i % 2 == 0 else -1)
        shape('bar', [G('r', [rect((bw + 3, H + 40)), fill(color)])], ti, t1, z, pos=[(ti, (x, y0)), (ti + d, (x, CY), 'out')])

def panel(color, t, t1, z, to, frm, size=2300, d=0.6):
    sfx('swish', t - 0.02, -10)
    """Half the screen, with a curved edge: a very large circle parked partly off frame."""
    return shape('panel', [G('c', [ell(size), fill(color)])], t, t1, z, pos=[(t, frm), (t + d, to, 'out')])


def logo(c, s, fg, t0, t1, z, **kw):
    """The soft F with a pen point, built from the same numbers as the site's SVG."""
    o = lambda x, y: ((x - 16.5) * s, (y - 16.9) * s)
    tip = shp([o(8, 22.6), o(13.6, 22.6), o(10.8, 29.8)],
              [(0.2 * s, 2.533 * s), (0, 0), (1.667 * s, -2.267 * s)],
              [(0, 0), (-0.2 * s, 2.533 * s), (-1.667 * s, -2.267 * s)], True)
    return shape('logo', [
        G('F', [rect((17 * s, 5.6 * s), o(16.5, 6.8), 2.8 * s), rect((5.6 * s, 15.4 * s), o(10.8, 14.5)), rect((14 * s, 5.4 * s), o(15, 16.3), 2.7 * s), fill(fg)]),
        G('tip', [path(tip), fill(OR)])], t0, t1, z, pos=c, **kw)


def pill(s, c, w, h, bg, fg, t0, t1, z, size=40, outline=None, parent=None, pos=None, scale=None):
    items = [rect((w, h), (0, 0), h / 2)] + ([stroke(outline, 4)] if outline else []) + ([fill(bg)] if bg else [])
    p = shape('pill', [G('p', items)], t0, t1, z, pos=pos or c, scale=scale or pop(t0), parent=parent)
    text(s, BOLD, size, fg, t0, t1, z + 1, pos=(0, size * 0.34), parent=p)
    return p


# ================================================================ the film
# An idea film, not a feature tour: the AI era, the forgetting, why I am building this,
# what the idea is, and what AI is for in it.
S = [0, bar(2), bar(4), bar(6), bar(8), bar(10), bar(12), bar(14), bar(16), bar(18), bar(20), bar(22), bar(25), DUR]
OVER = 0.68  # a scene's layers live this long into the next one, until its transition has covered them
Q = BEAT / 4
LM = hv(140, 0)   # left margin of the text column in 16:9

def card(size, r, t0, t1, z, pos, rot=0, scale=None, shadow=14):
    w, h = size
    return shape('card', [G('c', [rect((w, h), (0, 0), r), fill(WHITE)]), G('sh', [rect((w, h), (14, 18), r), fill(INK, shadow)])],
                 t0, t1, z, pos=pos, rot=rot, **({'scale': scale} if scale else {}))

def tick(c, col, t0, t1, z, parent=None, d=58):
    sfx('tick', t0, -9)
    return shape('tick', [G('k', [path(shp([(-13, 1), (-3, 11), (14, -10)])), stroke(INK, 7)]), G('c', [ell(d), fill(col)])], t0, t1, z, pos=c, scale=pop(t0), parent=parent)

# ---- 1. The AI era. People are losing jobs.
t, e = S[0], S[1] + OVER
shape('bg', [G('r', [rect((W, H)), fill(INK)])], 0, e, 100)
block(['The AI era.'], DISPLAY, hv(190, 170), CREAM, 0.3, e, 110, hv((960, 420), (540, 700)), step=BEAT, maxw=W - 140)
block(hv(['People are losing jobs.'], ['People are', 'losing jobs.']), DISPLAY, hv(112, 128), OR, bar(1), e, 110, hv((960, 590), (540, 900)), step=BEAT / 2, maxw=W - 140)
py, pdx = hv(880, 1420), hv(150, 132)
order = {1: 0, 4: 1, 2: 2, 6: 3, 0: 4}
for i in range(7):
    x = CX + (i - 3) * pdx
    ti = 0.9 + i * 0.09
    if i in order:
        td = bar(1) + beat(order[i]) + 0.25
        sfx('swish', td, -14)
        pos = [(ti, (x, py)), (td, (x, py), 'hold'), (td + 0.5, (x + 30, py + 420), 'in')]
        rot, col = [(td, 0), (td + 0.5, 38, 'in')], MUTED
        op = [(ti, 100), (td + 0.25, 100, 'hold'), (td + 0.5, 0, 'lin')]
    else:
        pos, rot, col, op = (x, py), 0, CREAM, 100
    shape('person', [G('head', [ell(46, (0, -52)), fill(col)]), G('body', [rect((84, 74), (0, 22), 34), fill(col)])],
          ti, e, 120, pos=pos, rot=rot, scale=pop(ti), op=op)

# ---- 2. So you update your résumé, and can't remember what you did.
t, e = S[1], S[3] + OVER
slide(CREAM, t, e, 200, frm='r', accent=OR)
swap = bar(3) + beat(1)
tp = hv((LM, 440), (540, 360))
tj, tw = hv('l', 'c'), hv(880, 940)
block([('So you update', INK), ('your résumé.', INK)], DISPLAY, 112, INK, t + 0.45, swap, 210, tp, just=tj, maxw=tw, step=Q * 1.5)
block([("And can't remember", INK), ('what you did.', OR)], DISPLAY, 112, INK, swap + 0.1, S[2] + 0.25, 210, tp, just=tj, maxw=tw, step=Q * 1.5)
pp = hv((1500, 560), (540, 1290))
ps = hv(100, 128)
pg = card((420, 560), 20, t + 0.5, S[2] + 0.35, 220, pos=[(t + 0.5, hv((2400, 600), (540, 2400))), (t + 1.0, pp, 'out')], rot=[(t + 0.5, 10), (t + 1.0, 3, 'out')],
          scale=[(0, 0), (t + 0.5, ps, 'hold'), (swap, ps, 'hold'), (swap + 0.4, ps * 1.08, 'io')])
shape('avatar', [G('a', [ell(70), fill(rgb('#e4e0d4'))])], t + 0.5, S[2] + 0.35, 221, pos=(-140, -205), parent=pg)
shape('name', [G('n', [rect((190, 24), (95, 0), 12), fill(INK)])], t + 0.5, S[2] + 0.35, 221, pos=(-90, -218), parent=pg)
shape('role', [G('n', [rect((130, 14), (65, 0), 7), fill(MUTED)])], t + 0.5, S[2] + 0.35, 221, pos=(-90, -186), parent=pg)
text('EXPERIENCE', BOLD, 22, MUTED, t + 0.5, S[2] + 0.35, 221, pos=(-175, -100), just='l', tracking=140, parent=pg)
shape('rule', [G('l', [rect((350, 3), (175, 0)), fill(INK, 12)])], t + 0.5, S[2] + 0.35, 221, pos=(-175, -78), parent=pg)
blink = [(t + 1.0, 100)]
for k in range(14): blink.append((t + 1.3 + k * 0.3, 0 if k % 2 == 0 else 100, 'hold'))
shape('cursor', [G('c', [rect((5, 40)), fill(OR)])], t + 1.0, S[2] + 0.35, 222, pos=(-172, -38), parent=pg, op=blink)

# ---- 3. Where is that offer letter? What do I study to get that role?
t, mid, e3 = S[2], bar(5), S[3] + 0.3
sfx('swish', t, -9)
block(['Where is that', 'offer letter?'], DISPLAY, 116, INK, t + 0.15, mid, 262, tp, just=tj, maxw=tw, step=Q * 1.5)
dc_ = hv((1440, 540), (540, 1250))
for i, (lab, col, dx, dy, r_) in enumerate((('Payslip', TEAL, -210, 50, -10), ('Offer letter', OR, 30, -70, 5), ('Certificate', SUN, 250, 80, 13))):
    ti = t + 0.3 + i * 0.14
    sfx('pop', ti, -12)
    k_ = hv(1, 1.25)
    d_ = card((250, 320), 18, ti, mid + 0.3, 265 + i, pos=[(ti, (dc_[0] + dx * k_, dc_[1] + dy * k_ + 500)), (ti + 0.45, (dc_[0] + dx * k_, dc_[1] + dy * k_), 'out'), (mid, (dc_[0] + dx * k_, dc_[1] + dy * k_), 'hold'), (mid + 0.3, (dc_[0] + dx * k_ * 2.4, dc_[1] + dy * k_ - 60), 'in')],
              rot=[(ti, r_ * 2.5), (ti + 0.45, r_, 'out'), (ti + 1.2, r_ - 4, 'io'), (mid, r_ + 3, 'io')], scale=[(0, 0), (ti, 100 * k_, 'hold')])
    shape('strip', [G('s', [rect((250, 62), (0, 0), 18), fill(col)])], ti, mid + 0.3, 269, pos=(0, -129), parent=d_)
    text(lab, BOLD, 26, INK, ti, mid + 0.3, 270, pos=(0, -120), parent=d_)
    for j, wd in enumerate((180, 150, 170, 110)):
        shape('l', [G('n', [rect((wd, 12), (wd / 2, 0), 6), fill(INK, 14)])], ti, mid + 0.3, 269, pos=(-95, -50 + j * 34), parent=d_)
sfx('swish', mid, -9)
block(['What do I study', 'to get that role?'], DISPLAY, 116, INK, mid + 0.1, e3, 262, tp, just=tj, maxw=tw, step=Q * 1.5)
qc = hv((1440, 540), (540, 1230))
k_ = hv(1, 1.2)
for i, (lab, w_, bg, fg, ol, dx, dy) in enumerate((('Company X', 300, INK, CREAM, None, -120, -150), ('Role Z', 230, OR, WHITE, None, 150, -40),
                                               ('?', 110, None, INK, MUTED, -190, 40), ('?', 110, None, INK, MUTED, -40, 130), ('?', 110, None, INK, MUTED, 120, 150))):
    ti = mid + 0.25 + i * 0.12
    sfx('tick', ti, -11)
    pill(lab, (qc[0] + dx * k_, qc[1] + dy * k_), w_ * k_, 92 * k_, bg, fg, ti, e3, 268, size=44 * k_, outline=ol)

# ---- 4. You ask AI to tailor your résumé. But AI doesn't know you.
t, e = S[3], S[4] + OVER
wipe(INK, t, e, 300, at=hv((1440, 540), (540, 1230)), d=0.55)
mid = bar(7) + beat(1)
tp4 = hv((LM, 440), (540, 360))
block(['You ask AI to', 'tailor your résumé.'], DISPLAY, 112, CREAM, t + 0.3, mid, 310, tp4, just=tj, maxw=hv(820, 940), step=Q * 1.5)
ck = hv(100, 128)
ch = card((700, 400), 30, t + 0.45, mid + 0.25, 320, pos=[(t + 0.45, hv((1420, 1500), (540, 2500))), (t + 0.95, hv((1420, 540), (540, 1230)), 'out')],
          scale=[(0, 0), (t + 0.45, ck, 'hold')], shadow=40)
text('AI', DISPLAY, 34, OR, t + 0.45, mid + 0.25, 321, pos=(-300, -128), just='l', parent=ch)
pill('résumé.pdf', None, 250, 62, None, INK, t + 1.0, mid + 0.25, 322, size=30, outline=INK, parent=ch, pos=(195, -140), scale=pop(t + 1.0))
sfx('pop', t + 1.0, -10)
bb = t + beat(2)
shape('bubble', [G('b', [rect((600, 110), (0, 0), 34), fill(rgb('#f0ede4'))])], bb, mid + 0.25, 322, pos=(0, 0), parent=ch, scale=[(bb, (0, 100)), (bb + 0.3, (100, 100), 'out')])
text('What did you achieve there?', BOLD, 36, INK, bb + 0.15, mid + 0.25, 323, pos=(0, 12), parent=ch, op=fade(bb + 0.15, mid + 0.25, 0.2, 0.05))
sfx('tick', bb, -9)
blink = [(bb + 0.5, 100)]
for k in range(8): blink.append((bb + 0.8 + k * 0.28, 0 if k % 2 == 0 else 100, 'hold'))
shape('cursor', [G('c', [rect((5, 44)), fill(OR)])], bb + 0.5, mid + 0.25, 323, pos=(-295, 118), parent=ch, op=blink)
sfx('riser', S[4] - 2.25, -5)
sfx('pop', mid + 0.08, -8)
block([("But AI doesn't", CREAM), ('know you.', OR)], DISPLAY, 170, CREAM, mid + 0.08, e, 310, hv((960, 470), (540, 800)), maxw=W - 140, step=Q * 2)

# ---- 5. The drop: imagine having a log.
t, e = S[4], S[5] + OVER
wipe(OR, t, e, 400, d=0.32)
sfx('impact', t - 0.02, -6)
block(['Imagine having', 'a log.'], DISPLAY, 200, WHITE, t + 0.1, e, 410, hv((960, 440), (540, 780)), maxw=W - 150, step=Q * 2)
for i in range(10):
    a = i * math.pi / 5 + 0.3
    p0, p1 = (CX + math.cos(a) * 120, CY + math.sin(a) * 120), (CX + math.cos(a) * hv(760, 560), CY + math.sin(a) * hv(760, 560))
    shape('spark', [G('s', [ell(30), fill(WHITE if i % 2 else INK)])], t + 0.02, t + 0.9, 405,
          pos=[(t + 0.02, p0), (t + 0.7, p1, 'out')], scale=[(t + 0.02, 0), (t + 0.2, 100, 'out'), (t + 0.85, 0, 'in')])
line('Of everything you actually did.', BOLD, hv(60, 56), INK, bar(9), e, 410, hv((960, 800), (540, 1150)), maxw=W - 120)

# ---- 6. The idea is simple. Write down what you did.
t, e = S[5], S[6] + OVER
bars(CREAM, t, e, 500)
mid = bar(11)
tp, tj, tw = hv((LM, 470), (540, 380)), hv('l', 'c'), hv(780, 940)
block(['The idea', 'is simple.'], DISPLAY, 132, INK, t + 0.35, mid, 510, tp, just=tj, maxw=tw, step=Q * 1.5)
block(['Write down', 'what you did.'], DISPLAY, 132, OR, mid + 0.06, e, 510, tp, just=tj, maxw=tw, step=Q * 1.5)
cs_ = hv(100, 126)
c0 = t + 0.5
sfx('pop', c0, -9)
cd = card((760, 400), 34, c0, e, 520, pos=[(c0, hv((1340, 1500), (540, 2500))), (c0 + 0.5, hv((1340, 540), (540, 1180)), 'out')], rot=[(c0, 6), (c0 + 0.5, 0, 'out')],
          scale=[(0, 0), (c0, cs_, 'hold')])
text('TODAY', BOLD, 24, MUTED, c0, e, 521, pos=(-330, -128), just='l', tracking=140, parent=cd)
typed = c0 + 0.7
wend = words('Fixed the checkout bug', BOLD, 50, INK, typed, e, 521, (-330, -44), just='l', step=Q * 1.5, parent=cd)
for k in range(4): sfx('tick', typed + k * Q * 1.5, -12)
for i, (lab, col, on) in enumerate((('Shipped', OR, True), ('Learned', TEAL, False), ('Helped', SUN, False))):
    ti = wend + 0.05 + i * 0.09
    pill(lab, None, 176, 60, col if on else None, WHITE if on else INK, ti, e, 522, size=28, outline=None if on else col, parent=cd, pos=(-242 + i * 192, 44), scale=pop(ti))
tb = mid + beat(1.5)
pill('Log it', None, 190, 70, INK, CREAM, wend + 0.3, e, 522, size=32, parent=cd, pos=(262, 132),
     scale=pop(wend + 0.3) + [(tb, 100, 'hold'), (tb + 0.08, 86, 'out'), (tb + 0.28, 100, 'io')])
sfx('pop', tb, -6)
tick((350, -190), TEAL, tb + 0.14, e, 525, parent=cd, d=78)

# ---- 7. Every day adds up. One minute a day.
t, e = S[6], S[7] + OVER
slide(INK, t, e, 600, frm='b', accent=OR)
block(hv(['Every day adds up.'], ['Every day', 'adds up.']), DISPLAY, hv(120, 136), CREAM, t + 0.3, e, 610, hv((960, 290), (540, 330)), maxw=W - 140, step=Q * 1.5)
cols, rows, cell, gapc = hv((13, 5, 70, 18), (7, 9, 100, 22))
pal = [OR, TEAL, SUN, DIM, OR, DIM, TEAL, OR, DIM, SUN, OR, TEAL, DIM]
gs = []
for cx in range(cols):
    for ry in range(rows):
        x = (cx - (cols - 1) / 2) * (cell + gapc)
        y = (ry - (rows - 1) / 2) * (cell + gapc)
        ti = t + 0.6 + (cx * hv(0.13, 0.2)) + ry * hv(0.045, 0.06)
        col = pal[(cx * 7 + ry * 5 + (cx * ry) % 3) % len(pal)]
        gs.append(G('d', [rect((cell, cell), (0, 0), cell * 0.23), fill(col)], pos=(x, y), scale=pop(ti, d=0.3)))
shape('grid', gs, t + 0.5, e, 620, pos=hv((960, 640), (540, 1130)))
for k in range(8): sfx('tick', t + 0.6 + k * 0.2, -15)
line('Work. Learning. Documents. Projects.', DISPLAY, hv(56, 54), OR, bar(13), e, 610, hv((960, 985), (540, 1810)))

# ---- 8. Now give that log to AI. It becomes AI's memory of you.
t, e = S[7], S[8] + OVER
wipe(CREAM, t, e, 700, at=hv((960, 640), (540, 1130)))
mid = bar(15)
tp, tj, tw = hv((LM, 470), (540, 330)), hv('l', 'c'), hv(840, 940)
block(['Now give', 'that log to AI.'], DISPLAY, 118, INK, t + 0.3, mid, 710, tp, just=tj, maxw=tw, step=Q * 1.5)
block(['It becomes', "AI's memory", 'of you.'], DISPLAY, 118, OR, mid + 0.06, e, 710, tp, just=tj, maxw=tw, step=Q * 1.5)
ent = [('Shipped the billing fix', OR), ('Learned request signing', TEAL), ('Helped a teammate unblock', SUN), ('Fixed the 2am outage', OR), ('Trained three new joiners', TEAL)]
ex, ew, ey, edy = hv(1400, 540), hv(660, 860), hv(260, 860), hv(140, 165)
for i, (s_, col) in enumerate(ent):
    ti = t + 0.5 + i * 0.11
    pill(s_, (ex, ey + i * edy), ew, 100, WHITE, INK, ti, e, 720, size=hv(40, 46), outline=col)
ring = [(mid, (ex, ey - edy)), (mid + 0.35, (ex, ey + edy), 'io'), (mid + beat(2), (ex, ey + edy), 'hold'), (mid + beat(2) + 0.35, (ex, ey + 3 * edy), 'io')]
shape('ring', [G('r', [rect((ew + 30, 130), (0, 0), 65), stroke(INK, 8)])], mid, e, 730, pos=ring, op=fade(mid, e, 0.15))
sfx('swish', mid, -11); sfx('swish', mid + beat(2), -11)
tick((ex + ew / 2 - 6, ey + edy - 44), OR, mid + 0.4, e, 735)
tick((ex + ew / 2 - 6, ey + 3 * edy - 44), OR, mid + beat(2) + 0.4, e, 735)

# ---- 9. AI does not invent. It matches what you really did.
t, e = S[8], S[9] + OVER
slide(INK, t, e, 800, frm='l', accent=TEAL)
block(hv(['AI does not invent.'], ['AI does', 'not invent.']), DISPLAY, hv(112, 132), CREAM, t + 0.3, e, 810, hv((960, 210), (540, 300)), maxw=W - 140, step=Q * 1.5)
line('It matches what you really did.', DISPLAY, 70, OR, bar(17), e, 810, hv((960, 990), (540, 1790)), maxw=W - 120)
for i, (need, did_, col) in enumerate((('Billing systems', 'Shipped the billing fix', OR), ('API security', 'Learned request signing', TEAL), ('Mentoring', 'Helped a teammate unblock', SUN))):
    ti = t + beat(1.5) + beat(i)
    if VERT:
        y = 690 + i * 350
        pill(need, (540, y), 470, 96, None, CREAM, t + 0.45 + i * 0.1, e, 820, size=44, outline=col)
        pill(did_, (540, y + 170), 820, 100, CREAM, INK, ti + 0.1, e, 820, size=46)
        tick((540, y + 84), col, ti + 0.3, e, 825, d=62)
    else:
        y = 400 + i * 160
        pill(need, (450, y), 400, 92, None, CREAM, t + 0.45 + i * 0.1, e, 820, size=40, outline=col)
        pill(did_, (1440, y), 600, 92, CREAM, INK, t + 0.55 + i * 0.1, e, 820, size=40)
        shape('link', [G('l', [path(shp([(670, y), (895, y), (1120, y)], [(0, 0), (-90, -46), (0, 0)], [(0, 0), (90, 46), (0, 0)])), stroke(col, 7),
                               trim([(ti, 0), (ti + 0.4, 100, 'io')])])], ti, e, 819, pos=(0, 0))
        tick((895, y), col, ti + 0.3, e, 825)

# ---- 10. One log. Many answers.
t, e = S[9], S[10] + OVER
wipe(CREAM, t, e, 900)
block([('One log.', INK), ('Many answers.', OR)], DISPLAY, 128, INK, t + 0.35, e, 910, hv((LM, 450), (540, 330)), just=hv('l', 'c'), maxw=hv(780, 940), step=Q * 2)
ax, aw, ay, ady = hv(1390, 540), hv(740, 900), hv(300, 840), hv(150, 175)
for i, (s_, col) in enumerate((('A résumé for this job', OR), ('What to study for that role', TEAL), ('Where that document is', SUN), ('Proof for your appraisal', OR))):
    ti = t + beat(2) + beat(i)
    sfx('pop', ti, -9)
    pill(s_, (ax, ay + i * ady), aw, hv(104, 116), WHITE, INK, ti, e, 920, size=hv(42, 48), outline=col)
line('And whatever I build next.', BOLD, hv(54, 60), INK, bar(19) + beat(2), e, 910, hv((LM + 4, 760), (540, 1700)), just=hv('l', 'c'))

# ---- 11. In the AI era, anyone can sound impressive. Proof is what's left.
t, e = S[10], S[11] + OVER
bars(TEAL, t, e, 1000)
mid = bar(21)
block([('In the AI era,', WHITE), ('anyone can', INK), ('sound impressive.', INK)], DISPLAY, 128, WHITE, t + 0.3, mid, 1010, hv((960, 400), (540, 760)), maxw=W - 140, step=Q)
sfx('pop', mid + 0.06, -8)
block([('Proof is', WHITE), ("what's left.", INK)], DISPLAY, 190, WHITE, mid + 0.06, e, 1010, hv((960, 500), (540, 880)), maxw=W - 140, step=Q * 2)

# ---- 12. That is the idea. I am building it for myself first.
t, e = S[11], S[12] + OVER
slide(INK, t, e, 1100, frm='t', accent=OR)
mid = bar(23) + beat(2)
block(['That is the idea.'], DISPLAY, 150, CREAM, t + 0.3, mid, 1110, hv((960, 500), (540, 800)), maxw=W - 140, step=Q * 1.5)
line('I have many more to build on it.', DISPLAY, 68, OR, t + beat(2), mid, 1110, hv((960, 680), (540, 980)), maxw=W - 140)
sfx('pop', mid + 0.05, -8)
block(['I am building it', 'for myself first.'], DISPLAY, 132, CREAM, mid + 0.1, e, 1110, hv((960, 440), (540, 760)), maxw=W - 140, step=Q * 1.5)
line('I think I need it. Maybe you do too.', DISPLAY, 70, OR, mid + beat(3), e, 1110, hv((960, 740), (540, 1120)), maxw=W - 120)

# ---- 13. End card
t, e = S[12], DUR
wipe(CREAM, t, e, 1200)
sfx('pop', t + 0.2, -8)
logo(hv((960, 360), (540, 720)), hv(11, 13), INK, t + 0.2, e, 1210, scale=pop(t + 0.2, d=0.42), rot=[(t + 0.2, -20), (t + 0.6, 0, 'out')])
block(['flexmywork'], DISPLAY, 150, INK, t + beat(1), e, 1210, hv((960, 690), (540, 1160)), maxw=W - 160)
line('You did the work. Keep the proof.', BOLD, 54, rgb('#4a4e57'), t + beat(2), e, 1210, hv((960, 800), (540, 1270)), maxw=W - 120)
line('flexmywork.com', BOLD, 40, OR, t + beat(3), e, 1210, hv((960, 900), (540, 1370)))


# ================================================================ write the project
order = sorted(LAYERS, key=lambda L: -L['_z'])      # top of the stack first

def audio_layer(name, source_id, source_name, start, dur, levels):
    return {'name': name, 'type': 'AVLayer', 'enabled': True, 'solo': False, 'shy': False, 'locked': False,
            'inPoint': round(max(0, start), 4), 'outPoint': round(min(DUR, start + dur), 4), 'startTime': round(start, 4), 'stretch': 100,
            'parentIndex': None, 'parent': None, 'label': 7, 'width': 0, 'height': 0, 'hasVideo': False, 'hasAudio': True, 'threeDLayer': False,
            'sourceId': source_id, 'sourceName': source_name, 'transformGroup': transform((0, 0), 100, 0, 100), 'effectsGroup': None,
            'masksGroup': None, 'timeRemapEnabled': False,
            'audioGroup': group('Audio', 'ADBE Audio Group', [prop('Audio Levels', 'ADBE Audio Levels', 'TwoD', levels, 2)])}

footage, sfx_ids = [], {}
for i, name in enumerate(sorted({n for n, _, _ in SFX})):
    f = os.path.join(HERE, 'sfx', name + '.wav')
    with wave.open(f) as w_: d = w_.getnframes() / w_.getframerate()
    sfx_ids[name] = (10 + i, d)
    footage.append({'id': 10 + i, 'name': name + '.wav', 'type': 'FootageItem', 'parentFolderId': 0, 'parentFolderName': 'Root', 'label': 7, 'comment': '',
                    'width': 0, 'height': 0, 'duration': d, 'sourceKind': 'file', 'file': f, 'missingFootagePath': None})
for n, (name, t_, db) in enumerate(sorted(SFX, key=lambda x: x[1])):
    sid, d = sfx_ids[name]
    order.append(audio_layer('sfx %s %d' % (name, n), sid, name + '.wav', t_, d, [db, db]))
music = audio_layer('Unity (TheFatRat)', 2, 'Unity 1.mp3', -MUSIC_AT, MUSIC_AT + DUR,
                    [(0, [-24, -24]), (0.35, [-5, -5], 'lin'), (DUR - 1.5, [-5, -5], 'hold'), (DUR - 0.05, [-48, -48], 'lin')])
music['inPoint'], music['outPoint'] = 0, DUR
order.append(music)

# After Effects re-bases a child onto its parent as it is at time 0. A parent that is scaled to
# nothing at time 0 gives it nothing to re-base against, so children keep the local values written
# here. Every parent therefore starts at scale 0 and snaps to its real scale when it comes on.
parents = {L['_parent'] for L in order if L.get('_parent')}
for L in order:
    if L['name'] not in parents: continue
    sc = [p for p in L['transformGroup']['properties'] if p['matchName'] == 'ADBE Scale'][0]
    if 'keyframes' not in sc:
        sc['keyframes'] = keyframes([(0, [0, 0, 100]), (max(L['inPoint'], 0.01), sc['value'], 'hold')], 3)
    elif sc['keyframes'][0]['time'] > 0 and sc['keyframes'][0]['value'][0] != 0:
        sc['keyframes'].insert(0, keyframes([(0, [0, 0, 100]), (1, [0, 0, 100], 'hold')], 3)[0])
    sc['value'] = sc['keyframes'][0]['value']
index = {L['name']: i + 1 for i, L in enumerate(order)}
for i, L in enumerate(order):
    L['index'], L['id'] = i + 1, 1000 + i
    p = L.pop('_parent', None)
    L.pop('_z', None)
    if p:
        L['parentIndex'] = index[p]
        L['parent'] = p

COMP = 'Flexmywork reel' if VERT else 'Flexmywork film'
doc = {'schemaVersion': 2, 'aeVersion': '27.0.1x10', 'project': {'file': None, 'bitsPerChannel': 8, 'timeDisplayType': '2012'},
       'items': [
           {'id': 1, 'name': COMP, 'type': 'CompItem', 'parentFolderId': 0, 'parentFolderName': 'Root', 'label': 15, 'comment': '',
            'width': W, 'height': H, 'frameRate': FPS, 'duration': DUR, 'layerCount': len(order), 'bgColor': INK, 'workAreaStart': 0,
            'workAreaDuration': DUR, 'pixelAspect': 1, 'shutterAngle': 180, 'shutterPhase': 0, 'motionBlur': False, 'displayStartTime': 0,
            'layers': order, 'markers': None},
           {'id': 2, 'name': 'Unity 1.mp3', 'type': 'FootageItem', 'parentFolderId': 0, 'parentFolderName': 'Root', 'label': 7, 'comment': '',
            'width': 0, 'height': 0, 'duration': 249.285714285714, 'sourceKind': 'file', 'file': MUSIC, 'missingFootagePath': None}] + footage}
out = os.path.join(HERE, 'reel.json' if VERT else 'film.json')
json.dump(doc, open(out, 'w'))
print('wrote', out, len(order), 'layers,', len(SFX), 'sound effects,', os.path.getsize(out) // 1024, 'KB')
