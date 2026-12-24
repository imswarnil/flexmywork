#!/usr/bin/env python3
"""Writes the After Effects project for the Flexmywork film as JSON (film.json).

The film is one 60 second comp cut to "Unity" (105 BPM). The quiet intro carries the
problem; the drop lands on the answer. Everything is shape and text layers, so it stays
editable in After Effects after import.
"""
import json, os, copy, math
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
MUSIC = '/Users/swarnil/Music/Music/Media.localized/Music/TheFatRat/Unity/Unity 1.mp3'
MUSIC_AT = 27.558          # track time that plays at film 0 (a bar line; the drop is 8 bars later)
BEAT = 60 / 105.0
BAR = BEAT * 4
W, H, FPS, DUR = 1920, 1080, 30, 60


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

def layer(kind, name, t0, t1, z, pos=(960, 540), scale=100, rot=0, op=100, parent=None, anchor=(0, 0), **extra):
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

def line(s, font, size, color, t, out, z, pos, just='c', dy=46, **kw):
    """A whole line that rises in and fades out."""
    return text(s, font, size, color, t, out, z, pos=rise(pos, t, dy), just=just, op=fade(t, out), **kw)

def words(s, font, size, color, t, out, z, pos, just='c', step=BEAT / 2, tracking=None, gap=0.27):
    """Kinetic line: each word lands on its own half beat."""
    if tracking is None: tracking = -28 if font == DISPLAY else 0
    ws = s.split(' ')
    widths = [text_width(w, font, size, tracking) for w in ws]
    sp = size * gap
    total = sum(widths) + sp * (len(ws) - 1)
    x = pos[0] - (total / 2 if just == 'c' else total if just == 'r' else 0)
    for i, w in enumerate(ws):
        ti = t + i * step
        text(w, font, size, color, ti, out, z, pos=rise((x, pos[1]), ti, 60, 0.3), just='l', tracking=tracking,
             scale=[(ti, 82), (ti + 0.17, 106, 'out'), (ti + 0.3, 100, 'io')], op=fade(ti, out, 0.1))
        x += widths[i] + sp

def wipe(color, t, t1, z, at=(960, 540), d=0.5):
    """A circle of the next colour opens from a point and becomes the background."""
    shape('wipe', [G('c', [ell([(t, 0), (t + d, 2700, 'io')]), fill(color)])], t, t1, z, pos=at)

def panel(color, t, t1, z, to, frm, size=2300, d=0.6):
    """Half the screen, with a curved edge: a very large circle parked partly off frame."""
    return shape('panel', [G('c', [ell(size), fill(color)])], t, t1, z, pos=[(t, frm), (t + d, to, 'out')])


def face(c, r, t0, t1, z, moods=(('smile', 0),), looks=(), pos=None, scale=None):
    """The round orange face from the site. moods: (name, time). looks: (time, dx, dy) in units of r/100."""
    k = r / 100.0
    head = shape('face', [
        G('cheeks', [ell(17 * k, (-58 * k, 28 * k)), ell(17 * k, (58 * k, 28 * k)), fill(BLUSH)]),
        G('head', [ell(2 * r), fill(OR)])],
        t0, t1, z, pos=pos or c, scale=scale or pop(t0 + 0.02))
    shape('eyes', [G('w', [ell((18 * 2 * k * 0.95, 22 * 2 * k * 0.95), (-36 * k, -16 * k)), ell((18 * 2 * k * 0.95, 22 * 2 * k * 0.95), (36 * k, -16 * k)), fill(WHITE)])],
          t0, t1, z + 1, pos=(0, 0), parent=head)
    lk = [(t0, (0, 0))] + [(t, (dx * k, dy * k), 'io') for t, dx, dy in looks]
    shape('pupils', [G('p', [ell(19 * k, (-36 * k, -14 * k)), ell(19 * k, (36 * k, -14 * k)), fill(INK)])],
          t0, t1, z + 2, pos=lk if len(lk) > 1 else (0, 0), parent=head)
    M = {'flat': shp([(-28 * k, 44 * k), (0, 44 * k), (28 * k, 44 * k)], [(0, 0), (-14 * k, 0), (0, 0)], [(0, 0), (14 * k, 0), (0, 0)]),
         'smile': shp([(-36 * k, 36 * k), (0, 56 * k), (36 * k, 36 * k)], [(0, 0), (-20 * k, 0), (0, 0)], [(0, 0), (20 * k, 0), (0, 0)]),
         'grin': shp([(-44 * k, 30 * k), (0, 66 * k), (44 * k, 30 * k)], [(0, 0), (-26 * k, 0), (0, 0)], [(0, 0), (26 * k, 0), (0, 0)]),
         'sad': shp([(-30 * k, 54 * k), (0, 38 * k), (30 * k, 54 * k)], [(0, 0), (-16 * k, 0), (0, 0)], [(0, 0), (16 * k, 0), (0, 0)])}
    mk = []
    for name, t in moods:
        if mk: mk.append((max(t - 0.28, mk[-1][0] + 0.01), mk[-1][1], 'hold'))
        mk.append((max(t, t0), M[name], 'io') if mk else (t0, M[name]))
    shape('mouth', [G('m', [path(mk if len(mk) > 1 else mk[0][1]), stroke(INK, 9 * k)])], t0, t1, z + 3, pos=(0, 0), parent=head)
    return head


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
S = [0, bar(2), bar(4), bar(6), bar(8), bar(10), bar(12), bar(14), bar(16), bar(18), bar(20), bar(22), bar(25), DUR]
OVER = 0.55  # a scene's layers live this long into the next one, until its wipe has covered them

# ---- 1. The AI era. People are losing jobs.
t, e = S[0], S[1] + OVER
shape('bg', [G('r', [rect((W, H)), fill(INK)])], 0, e, 100)
words('The AI era.', DISPLAY, 190, CREAM, 0.3, e, 110, (960, 420), step=BEAT)
words('People are losing jobs.', DISPLAY, 112, OR, bar(1), e, 110, (960, 590))
for i in range(7):
    x = 960 + (i - 3) * 150
    ti = 0.9 + i * 0.09
    order = {1: 0, 4: 1, 2: 2, 6: 3, 0: 4}
    if i in order:
        td = bar(1) + beat(order[i]) + 0.25
        pos = [(ti, (x, 880)), (td, (x, 880), 'hold'), (td + 0.5, (x + 30, 1260), 'in')]
        rot = [(td, 0), (td + 0.5, 38, 'in')]
        col = MUTED
    else:
        pos, rot, col = (x, 880), 0, CREAM
    shape('person', [G('head', [ell(46, (0, -52)), fill(col)]), G('body', [rect((84, 74), (0, 22), 34), fill(col)])],
          ti, e, 120, pos=pos, rot=rot, scale=pop(ti))

# ---- 2. One day you will have to prove what you did. You open your résumé.
t, e = S[1], S[3] + OVER
wipe(CREAM, t, e, 200)
swap = bar(3) + beat(1)
Q = BEAT / 4
F = face((520, 540), 190, t + 0.18, e, 290,
         moods=(('flat', 0), ('sad', bar(4) + beat(4))),
         looks=((t + 0.6, 12, 0), (swap + 0.4, 14, 4), (S[2] + 0.2, 13, -3), (bar(5), 8, 10)),
         pos=[(t + 0.18, (520, 540)), (S[2], (520, 540), 'hold'), (S[2] + 0.55, (300, 470), 'io')],
         scale=pop(t + 0.2) + [(S[2], 100, 'hold'), (S[2] + 0.55, 76, 'io')])
words('One day,', DISPLAY, 112, INK, t + 0.35, swap, 210, (850, 420), just='l', step=Q)
words('you will have to', DISPLAY, 112, INK, t + 0.35 + beat(0.75), swap, 210, (850, 550), just='l', step=Q)
words('prove what you did.', DISPLAY, 112, OR, t + 0.35 + beat(1.75), swap, 210, (850, 680), just='l', step=Q)
words('So you open', DISPLAY, 100, INK, swap + 0.1, S[2] + 0.2, 210, (850, 480), just='l', step=Q)
words('your résumé.', DISPLAY, 100, INK, swap + 0.1 + beat(0.75), S[2] + 0.2, 210, (850, 600), just='l', step=Q)
pg = shape('page', [G('p', [rect((330, 440), (0, 0), 18), fill(WHITE)]), G('sh', [rect((330, 440), (14, 16), 18), fill(INK, 12)])],
           swap + 0.3, S[2] + 0.3, 220, pos=[(swap + 0.3, (1640, 1400)), (swap + 0.75, (1640, 560), 'out')], rot=5)
shape('cursor', [G('c', [rect((6, 46)), fill(INK)])], swap + 0.9, S[2] + 0.3, 221, pos=(-110, -150), parent=pg,
      op=[(swap + 0.9, 100), (swap + 1.2, 0, 'hold'), (swap + 1.5, 100, 'hold'), (swap + 1.8, 0, 'hold'), (swap + 2.1, 100, 'hold')])

# ---- 3. Years of work, and you cannot remember it.
t = S[2]
panel(INK, t, S[3] + OVER, 250, to=(1750, 540), frm=(3400, 540))
did = ['Cut release time from 4 hours to 20 min', 'Fixed the outage at 2am, alone', 'Trained three new joiners', 'Built the dashboard everyone uses']
for i, s in enumerate(did):
    y = 330 + i * 130
    ti = t + 0.45 + i * beat(0.5)
    tf = bar(5) + beat(i)
    op = [(ti, 0), (ti + 0.2, 100, 'lin'), (tf, 100, 'hold'), (tf + 0.45, 9, 'io')]
    shape('dot', [G('d', [ell(24), fill(OR)])], ti, S[3] + OVER, 260, pos=(790, y - 16), scale=pop(ti), op=op)
    text(s, BOLD, 46, CREAM, ti, S[3] + OVER, 260, pos=[(ti, (900, y)), (ti + 0.35, (830, y), 'out')], just='l', op=op)
line('and you cannot', DISPLAY, 60, INK, bar(5), S[3] + 0.2, 262, (300, 760))
line('remember it.', DISPLAY, 60, INK, bar(5) + beat(1), S[3] + 0.2, 262, (300, 836))

# ---- 4. I forgot most of my own career. So I am building this. For myself.
t, e = S[3], S[4] + OVER
wipe(INK, t, e, 300, at=(1750, 540), d=0.55)
mid = bar(7) + beat(1)
words('I forgot most of', DISPLAY, 150, CREAM, t + 0.2, mid, 310, (960, 470), step=BEAT / 2)
words('my own career.', DISPLAY, 150, CREAM, t + 0.2 + beat(1.5), mid, 310, (960, 640), step=BEAT / 2)
words('So I am building this.', DISPLAY, 124, CREAM, mid + 0.08, e, 310, (960, 500), step=BEAT / 4)
text('For myself.', DISPLAY, 170, OR, mid + beat(1.75), e, 310, pos=(960, 730),
     scale=[(mid + beat(1.75), 60), (mid + beat(1.75) + 0.2, 108, 'out'), (mid + beat(1.75) + 0.36, 100, 'io'), (S[4] - 0.3, 100, 'hold'), (S[4], 112, 'in')], op=fade(mid + beat(1.75), e, 0.1))

# ---- 5. The drop: the logo
t, e = S[4], S[5] + OVER
wipe(OR, t, e, 400, d=0.32)
shape('disc', [G('d', [ell(440), fill(WHITE)])], t + 0.05, e, 410, pos=(960, 410), scale=pop(t + 0.05, d=0.4))
logo((960, 410), 10.5, INK, t + 0.12, e, 411, scale=pop(t + 0.12, d=0.4), rot=[(t + 0.12, -25), (t + 0.5, 0, 'out')])
for i in range(8):
    import math
    a = i * math.pi / 4 + 0.39
    p0, p1 = (960 + math.cos(a) * 250, 410 + math.sin(a) * 250), (960 + math.cos(a) * 400, 410 + math.sin(a) * 400)
    shape('spark', [G('s', [ell(26), fill(WHITE if i % 2 else INK)])], t + 0.1, t + 0.9, 409,
          pos=[(t + 0.1, p0), (t + 0.7, p1, 'out')], scale=[(t + 0.1, 0), (t + 0.3, 100, 'out'), (t + 0.85, 0, 'in')])
words('flexmywork', DISPLAY, 170, WHITE, t + beat(1), e, 410, (960, 800))
line('A work log that becomes your proof.', BOLD, 56, INK, bar(9), e, 410, (960, 910))

# ---- 6. Log your work. One minute a day. The eyes become the bullets.
t, e = S[5], S[6] + OVER
wipe(CREAM, t, e, 500)
panel(WHITE, t + 0.1, e, 505, to=(1840, 540), frm=(3400, 540))
face((430, 560), 190, t + 0.2, e, 520, moods=(('smile', 0), ('grin', t + beat(5))), looks=((t + 0.7, 14, 0), (t + beat(2), 14, -6), (t + beat(3), 14, 0), (t + beat(4), 14, 6), (t + beat(6), 0, 0)))
words('Log your work.', DISPLAY, 104, INK, t + 0.3, e, 510, (430, 250))
line('One minute a day.', DISPLAY, 66, OR, bar(11), e, 510, (430, 920))
logs = [('Shipped the billing fix', OR), ('Learned request signing', TEAL), ('Helped a teammate unblock', SUN)]
for i, (s, col) in enumerate(logs):
    y = 390 + i * 150
    ti = t + beat(1.5) + beat(i)
    src = (430 + (-68 if i % 2 == 0 else 68), 530)
    shape('bullet', [G('d', [ell(38), fill(col)])], ti, e, 530,
          pos=[(ti, src), (ti + 0.4, (900, y - 20), 'io')],
          scale=[(ti, 95), (ti + 0.2, 150, 'out'), (ti + 0.4, 100, 'io'), (ti + 0.5, 135, 'out'), (ti + 0.62, 100, 'io')])
    text(s, BOLD, 58, INK, ti + 0.36, e, 530, pos=[(ti + 0.36, (1010, y)), (ti + 0.7, (950, y), 'out')], just='l', op=fade(ti + 0.36, e, 0.2))
    shape('rule', [G('l', [rect((760, 3)), fill(INK, 10)])], ti + 0.4, e, 529, pos=(1310, y + 46), op=fade(ti + 0.4, e, 0.3))

# ---- 7. Every day adds up.
t, e = S[6], S[7] + OVER
wipe(INK, t, e, 600, at=(900, 670))
words('Every day adds up.', DISPLAY, 120, CREAM, t + 0.22, e, 610, (960, 290))
cols, rows, cell, gapc = 13, 5, 70, 18
pal = [OR, TEAL, SUN, DIM, OR, DIM, TEAL, OR, DIM, SUN, OR, TEAL, DIM]
gs = []
for cx in range(cols):
    for ry in range(rows):
        x = (cx - (cols - 1) / 2) * (cell + gapc)
        y = (ry - (rows - 1) / 2) * (cell + gapc)
        ti = t + 0.55 + (cx * 0.13) + ry * 0.045
        col = pal[(cx * 7 + ry * 5 + (cx * ry) % 3) % len(pal)]
        gs.append(G('d', [rect((cell, cell), (0, 0), 16), fill(col)], pos=(x, y), scale=pop(ti, d=0.3)))
shape('grid', gs, t + 0.5, e, 620, pos=(960, 640))
line('Shipped.  Learned.  Fixed.  Helped.', BOLD, 46, MUTED, bar(13), e, 610, (960, 985))

# ---- 8. Then a job shows up. AI reads your log.
t, e = S[7], S[8] + OVER
wipe(CREAM, t, e, 700)
mid = bar(15)
words('Then a job', DISPLAY, 116, INK, t + 0.25, mid, 710, (140, 480), just='l')
words('shows up.', DISPLAY, 116, INK, t + 0.25 + beat(1.5), mid, 710, (140, 615), just='l')
words('AI reads', DISPLAY, 132, OR, mid + 0.08, e, 710, (140, 480), just='l')
words('your log.', DISPLAY, 132, OR, mid + 0.08 + beat(1), e, 710, (140, 630), just='l')
card = shape('jd', [G('c', [rect((560, 660), (0, 0), 28), fill(WHITE)]), G('sh', [rect((560, 660), (16, 20), 28), fill(INK, 13)])],
             t + 0.3, e, 720, pos=[(t + 0.3, (1400, -500)), (t + 0.72, (1400, 575), 'out'), (t + 0.9, (1400, 540), 'io')],
             rot=[(t + 0.3, -9), (t + 0.72, 3, 'out'), (t + 0.95, -2, 'io')])
text('JOB DESCRIPTION', BOLD, 26, MUTED, t + 0.3, e, 721, pos=(-230, -262), just='l', tracking=120, parent=card)
text('Senior Engineer', DISPLAY, 58, INK, t + 0.3, e, 721, pos=(-230, -190), just='l', parent=card)
for i, wd in enumerate((470, 410, 300)):
    shape('bar', [G('b', [rect((wd, 18), (wd / 2, 0), 9), fill(INK, 12)])], t + 0.3, e, 721, pos=(-230, -130 + i * 38), parent=card)
for i, (s, col) in enumerate((('Billing systems', OR), ('API security', TEAL), ('Mentoring', SUN))):
    ti = t + beat(2) + beat(i * 0.5)
    pill(s, None, 380, 78, None, INK, ti, e, 722, size=36, outline=col, parent=card, pos=(-40, 30 + i * 100), scale=pop(ti))
scan = [(mid, (0, -330)), (mid + beat(2), (0, 330), 'io'), (mid + beat(4), (0, -330), 'io'), (mid + beat(6), (0, 330), 'io')]
shape('scan', [G('s', [rect((560, 70)), fill(OR, 16)]), G('l', [rect((560, 8)), fill(OR)])], mid, e, 725, pos=scan, parent=card, op=fade(mid, S[8], 0.2))
face((330, 850), 95, mid + beat(1), e, 730, moods=(('smile', 0),), looks=((mid + beat(1.5), 15, -8),))

# ---- 9. AI does not invent. It matches what you really did.
t, e = S[8], S[9] + OVER
wipe(INK, t, e, 800)
words('AI does not invent.', DISPLAY, 112, CREAM, t + 0.22, e, 810, (960, 210))
line('It matches what you really did.', DISPLAY, 70, OR, bar(17), e, 810, (960, 990))
for i, (need, did_, col) in enumerate((('Billing systems', 'Shipped the billing fix', OR), ('API security', 'Learned request signing', TEAL), ('Mentoring', 'Helped a teammate unblock', SUN))):
    y = 400 + i * 160
    ti = t + beat(1.5) + beat(i)
    pill(need, (450, y), 400, 92, None, CREAM, t + 0.4 + i * 0.1, e, 820, size=40, outline=col)
    pill(did_, (1440, y), 600, 92, CREAM, INK, t + 0.5 + i * 0.1, e, 820, size=40)
    shape('link', [G('l', [path(shp([(670, y), (895, y), (1120, y)], [(0, 0), (-90, -46), (0, 0)], [(0, 0), (90, 46), (0, 0)])), stroke(col, 7),
                           trim([(ti, 0), (ti + 0.4, 100, 'io')])])], ti, e, 819, pos=(0, 0))
    tk = shape('tick', [G('k', [path(shp([(-13, 1), (-3, 11), (14, -10)])), stroke(INK, 7)]), G('c', [ell(58), fill(col)])], ti + 0.3, e, 825, pos=(895, y), scale=pop(ti + 0.3))

# ---- 10. A résumé built from proof. Not from memory.
t, e = S[9], S[10] + OVER
wipe(CREAM, t, e, 900)
panel(OR, t + 0.08, e, 905, to=(-140, 540), frm=(-1700, 540))
cv = shape('cv', [G('p', [rect((460, 620), (0, 0), 20), fill(WHITE)]), G('sh', [rect((460, 620), (16, 20), 20), fill(INK, 16)])],
           t + 0.3, e, 920, pos=[(t + 0.3, (500, 1500)), (t + 0.78, (500, 540), 'out')], rot=[(t + 0.3, -16), (t + 0.8, -4, 'out')])
shape('avatar', [G('a', [ell(78), fill(SUN)])], t + 0.6, e, 921, pos=(-160, -232), scale=pop(t + 0.6), parent=cv)
shape('name', [G('n', [rect((200, 26), (100, 0), 13), fill(INK)])], t + 0.7, e, 921, pos=(-100, -246), parent=cv, scale=[(t + 0.7, (0, 100)), (t + 0.95, (100, 100), 'out')])
shape('role', [G('n', [rect((140, 16), (70, 0), 8), fill(MUTED)])], t + 0.8, e, 921, pos=(-100, -212), parent=cv, scale=[(t + 0.8, (0, 100)), (t + 1.05, (100, 100), 'out')])
rowy = -130
for i, (col, ws_) in enumerate(((OR, (330, 270)), (TEAL, (300, 340)), (SUN, (320, 220)))):
    ti = t + beat(2) + beat(i)
    shape('b', [G('d', [ell(20), fill(col)])], ti, e, 921, pos=(-185, rowy + i * 118), scale=pop(ti), parent=cv)
    for j, wd in enumerate(ws_):
        shape('l', [G('n', [rect((wd, 18), (wd / 2, 0), 9), fill(INK, 78 if j == 0 else 26)])], ti + 0.08 * j, e, 921,
              pos=(-158, rowy + i * 118 + j * 36), parent=cv, scale=[(ti + 0.08 * j, (0, 100)), (ti + 0.08 * j + 0.3, (100, 100), 'out')])
words('A résumé', DISPLAY, 122, INK, t + 0.3, e, 910, (1090, 400), just='l')
words('built from', DISPLAY, 122, INK, t + 0.3 + beat(1.5), e, 910, (1090, 540), just='l')
words('proof.', DISPLAY, 150, OR, t + 0.3 + beat(3), e, 910, (1090, 700), just='l')
line('Not from memory.', BOLD, 58, INK, bar(19), e, 910, (1094, 820), just='l')

# ---- 11. And AI shows what to learn next.
t, e = S[10], S[11] + OVER
wipe(TEAL, t, e, 1000)
words('And AI shows', DISPLAY, 104, WHITE, t + 0.22, e, 1010, (960, 230))
words('what to learn next.', DISPLAY, 104, INK, t + 0.22 + beat(1.5), e, 1010, (960, 360))
nodes = [(330, 760), (750, 640), (1170, 760), (1590, 620)]
shape('road', [G('r', [path(shp(nodes, [(0, 0), (-150, 0), (-150, 0), (-150, 0)], [(150, 0), (150, 0), (150, 0), (0, 0)])), stroke(WHITE, 10),
                        trim([(t + beat(1), 0), (t + beat(5), 100, 'io')])])], t + beat(1), e, 1015, pos=(0, 0))
for i, (lab, col) in enumerate((('What you know', WHITE), ('The gap', WHITE), ('Next skill', SUN), ('Next role', OR))):
    ti = t + beat(1.2) + beat(i * 1.25)
    shape('node', [G('i', [ell(34), fill(TEAL if i < 2 else INK)]), G('o', [ell(92), fill(col)])], ti, e, 1020, pos=nodes[i], scale=pop(ti))
    line(lab, BOLD, 40, WHITE if i != 1 else INK, ti + 0.15, e, 1020, (nodes[i][0], nodes[i][1] + 108), dy=20)

# ---- 12. In the AI era, proof is your edge. I think I need it. Maybe you do too.
t, e = S[11], S[12] + OVER
wipe(INK, t, e, 1100)
mid = bar(23) + beat(2)
words('In the AI era,', DISPLAY, 124, CREAM, t + 0.2, mid, 1110, (960, 440))
words('proof is your edge.', DISPLAY, 150, OR, t + 0.2 + beat(2), mid, 1110, (960, 640))
face((500, 540), 180, mid + 0.05, e, 1130, moods=(('smile', 0), ('grin', mid + beat(3))), looks=((mid + 0.5, 13, 0), (mid + beat(3), 0, 0)))
words('I think', DISPLAY, 136, CREAM, mid + 0.25, e, 1110, (820, 460), just='l')
words('I need it.', DISPLAY, 136, CREAM, mid + 0.25 + beat(1), e, 1110, (820, 610), just='l')
line('Maybe you do too.', DISPLAY, 72, OR, mid + beat(3), e, 1110, (824, 740), just='l')

# ---- 13. End card
t, e = S[12], DUR
wipe(CREAM, t, e, 1200)
logo((960, 360), 11, INK, t + 0.2, e, 1210, scale=pop(t + 0.2, d=0.42), rot=[(t + 0.2, -20), (t + 0.6, 0, 'out')])
words('flexmywork', DISPLAY, 150, INK, t + beat(1), e, 1210, (960, 690))
line('You did the work. Keep the proof.', BOLD, 54, rgb('#4a4e57'), t + beat(2), e, 1210, (960, 800))
line('flexmywork.com', BOLD, 40, OR, t + beat(3), e, 1210, (960, 900))


# ================================================================ write the project
order = sorted(LAYERS, key=lambda L: -L['_z'])      # top of the stack first
audio = {'name': 'Unity (TheFatRat)', 'type': 'AVLayer', 'enabled': True, 'solo': False, 'shy': False, 'locked': False,
         'inPoint': 0, 'outPoint': DUR, 'startTime': -MUSIC_AT, 'stretch': 100, 'parentIndex': None, 'parent': None, 'label': 7,
         'width': 0, 'height': 0, 'hasVideo': False, 'hasAudio': True, 'threeDLayer': False, 'sourceId': 2, 'sourceName': 'Unity 1.mp3',
         'transformGroup': transform((0, 0), 100, 0, 100), 'effectsGroup': None, 'masksGroup': None, 'timeRemapEnabled': False,
         'audioGroup': group('Audio', 'ADBE Audio Group', [prop('Audio Levels', 'ADBE Audio Levels', 'TwoD',
                             [(0, [-24, -24]), (0.35, [0, 0], 'lin'), (DUR - 1.5, [0, 0], 'hold'), (DUR - 0.05, [-48, -48], 'lin')], 2)])}
order.append(audio)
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
        k0 = keyframes([(0, [0, 0, 100]), (1, [0, 0, 100], 'hold')], 3)[0]
        sc['keyframes'].insert(0, k0)
    sc['value'] = sc['keyframes'][0]['value']
index = {L['name']: i + 1 for i, L in enumerate(order)}
for i, L in enumerate(order):
    L['index'], L['id'] = i + 1, 1000 + i
    p = L.pop('_parent', None)
    L.pop('_z', None)
    if p:
        L['parentIndex'] = index[p]
        L['parent'] = p

doc = {'schemaVersion': 2, 'aeVersion': '27.0.1x10', 'project': {'file': None, 'bitsPerChannel': 8, 'timeDisplayType': '2012'},
       'items': [
           {'id': 1, 'name': 'Flexmywork film', 'type': 'CompItem', 'parentFolderId': 0, 'parentFolderName': 'Root', 'label': 15, 'comment': '',
            'width': W, 'height': H, 'frameRate': FPS, 'duration': DUR, 'layerCount': len(order), 'bgColor': INK, 'workAreaStart': 0,
            'workAreaDuration': DUR, 'pixelAspect': 1, 'shutterAngle': 180, 'shutterPhase': 0, 'motionBlur': False, 'displayStartTime': 0,
            'layers': order, 'markers': None},
           {'id': 2, 'name': 'Unity 1.mp3', 'type': 'FootageItem', 'parentFolderId': 0, 'parentFolderName': 'Root', 'label': 7, 'comment': '',
            'width': 0, 'height': 0, 'duration': 249.285714285714, 'sourceKind': 'file', 'file': MUSIC, 'missingFootagePath': None}]}
out = os.path.join(HERE, 'film.json')
json.dump(doc, open(out, 'w'))
print('wrote', out, len(order), 'layers,', os.path.getsize(out) // 1024, 'KB')
