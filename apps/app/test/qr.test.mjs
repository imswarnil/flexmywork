// The QR code of a page's address (components/website/qr.ts), read back the way a camera would: every size it can be, the
// repair bytes checked, and the text found again.
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { qrOf, qrSvg } from '../src/components/website/qr.ts';

const MASKS = [(r, c) => (r + c) % 2 === 0, (r) => r % 2 === 0, (_r, c) => c % 3 === 0, (r, c) => (r + c) % 3 === 0, (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0, (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0, (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0];
// the fifteen bits for level M and masks 0 to 7, as printed in the standard
const FORMATS = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'];
function read(m) {
  const n = m.length, size = (n - 21) / 4, taken = (r, c) => r === 6 || c === 6 || (r < 9 && c < 9) || (r < 9 && c >= n - 8) || (r >= n - 8 && c < 9) || (size > 0 && Math.abs(r - (n - 7)) <= 2 && Math.abs(c - (n - 7)) <= 2);
  let first = '', second = '';
  for (let i = 0; i < 6; i++) first += m[8][i] ? 1 : 0;
  first += [m[8][7], m[8][8], m[7][8]].map(Number).join('');
  for (let i = 5; i >= 0; i--) first += m[i][8] ? 1 : 0;
  for (let i = 0; i < 7; i++) second += m[n - 1 - i][8] ? 1 : 0;
  for (let i = 8; i > 0; i--) second += m[8][n - i] ? 1 : 0;
  assert.equal(first, second, 'both copies of the format say the same');
  const mask = FORMATS.indexOf(first);
  assert.ok(mask >= 0, first);
  const bits = [];
  for (let c = n - 1, up = true; c > 0; c -= 2, up = !up) { if (c === 6) c--; for (let i = 0; i < n; i++) for (const x of [c, c - 1]) { const r = up ? n - 1 - i : i; if (!taken(r, x)) bits.push(m[r][x] !== MASKS[mask](r, x) ? 1 : 0); } }
  const bytes = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  const [data, repair, blocks] = [[16, 10, 1], [28, 16, 1], [44, 26, 1], [64, 18, 2]][size], each = data / blocks;
  const parts = Array.from({ length: blocks }, (_, b) => [...Array.from({ length: each }, (_x, i) => bytes[i * blocks + b]), ...Array.from({ length: repair }, (_x, i) => bytes[data + i * blocks + b])]);
  // a block without a mistake gives zero at every power of two in the field
  const times = (a, b) => { let out = 0; for (; b; b >>= 1) { if (b & 1) out ^= a; a <<= 1; if (a & 256) a ^= 0x11d; } return out; };
  for (const p of parts) for (let i = 0, x = 1; i < repair; i++, x = times(x, 2)) assert.equal(p.reduce((sum, b) => times(sum, x) ^ b, 0), 0, `repair ${i}`);
  const text = parts.flatMap((p) => p.slice(0, each)).map((b) => b.toString(2).padStart(8, '0')).join('');
  assert.equal(text.slice(0, 4), '0100');
  const length = parseInt(text.slice(4, 12), 2);
  return new TextDecoder().decode(Uint8Array.from({ length }, (_, i) => parseInt(text.slice(12 + i * 8, 20 + i * 8), 2)));
}

test('every address of ours fits, in each size, and reads back', () => {
  for (const text of ['https://a.io', 'https://flexmywork.com/abc', 'https://flexmywork.com/asha-lovelace', `https://flexmywork.com/${'a1-'.repeat(9)}abc`, 'x'.repeat(62)]) assert.equal(read(qrOf(text)), text);
  assert.deepEqual([14, 26, 42, 62].map((n) => qrOf('x'.repeat(n)).length), [21, 25, 29, 33]);
  assert.equal(qrOf('x'.repeat(63)), null);
});
test('the drawing is black on white with an edge, and brings nothing from anywhere', () => {
  const svg = qrSvg(qrOf('https://flexmywork.com/asha'));
  assert.match(svg, /viewBox="0 0 37 37"/);
  assert.ok(!/href|<script|<image/.test(svg));
});
