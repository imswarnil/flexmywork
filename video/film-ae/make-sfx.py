#!/usr/bin/env python3
"""Synthesises the film's sound effects (no samples, nothing downloaded) into sfx/*.wav."""
import math, random, struct, wave, os
SR = 44100
HERE = os.path.dirname(os.path.abspath(__file__))
random.seed(7)

def write(name, samples):
    peak = max(1e-9, max(abs(v) for v in samples))
    with wave.open(os.path.join(HERE, 'sfx', name + '.wav'), 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
        w.writeframes(b''.join(struct.pack('<h', int(v / peak * 0.89 * 32767)) for v in samples))

def swept_noise(dur, f, env, q=1.4):
    """White noise through a band-pass whose centre follows f(x), shaped by env(x); x runs 0..1."""
    out, lo, band = [], 0.0, 0.0
    n = int(dur * SR)
    for i in range(n):
        x = i / n
        g = 2 * math.sin(math.pi * min(f(x), SR / 6.5) / SR)
        hi = random.uniform(-1, 1) - lo - band / q
        band += g * hi
        lo += g * band
        out.append(band * env(x))
    return out

bell = lambda x: math.sin(math.pi * x) ** 2
write('whoosh', swept_noise(0.55, lambda x: 250 + 3600 * math.sin(math.pi * x) ** 1.5, bell))
write('swish', swept_noise(0.32, lambda x: 900 + 5200 * x, lambda x: math.sin(math.pi * x) ** 1.6, q=1.1))
write('riser', swept_noise(2.25, lambda x: 180 + 6400 * x ** 2.2, lambda x: x ** 2.4 * (1 if x < 0.985 else (1 - x) / 0.015)))

def tone(dur, f, env, noise=0.0):
    out, ph = [], 0.0
    n = int(dur * SR)
    for i in range(n):
        x = i / n
        ph += 2 * math.pi * f(x) / SR
        out.append((math.sin(ph) + noise * random.uniform(-1, 1) * (1 - x) ** 8) * env(x))
    return out

write('pop', tone(0.13, lambda x: 560 * (0.32 ** x), lambda x: min(1, x * 60) * (1 - x) ** 2.2))
write('tick', tone(0.045, lambda x: 2100, lambda x: (1 - x) ** 4, noise=0.6))
write('impact', tone(1.0, lambda x: 38 + 46 * (1 - x) ** 6, lambda x: min(1, x * 300) * (1 - x) ** 2.6, noise=0.9))
print('wrote', sorted(os.listdir(os.path.join(HERE, 'sfx'))))
