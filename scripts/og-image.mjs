#!/usr/bin/env node
// Draws the link preview picture (apps/web/public/og.png, 1200 x 630).
// Needs the two brand font files, which are not in the repository:
//   node scripts/og-image.mjs <folder with BricolageGrotesque-ExtraBold.ttf, BricolageGrotesque-SemiBold.ttf, HankenGrotesk-Medium.ttf>
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = createRequire(join(ROOT, 'apps/web/package.json'));
const sharp = createRequire(web.resolve('astro'))('sharp');
const fonts = resolve(process.argv[2] || '.');
const LINES = ['Log what you did.', 'AI remembers the rest.'], SUB = "A work log that becomes AI's memory of you.";

const text = (t, file, font, colour) => sharp({ text: { text: `<span foreground="${colour}">${t.replace(/&/g, '&amp;')}</span>`, font, fontfile: join(fonts, file), rgba: true, dpi: 72 } }).png().toBuffer();
const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><rect width="1200" height="630" fill="#f6f4ee"/><circle cx="1010" cy="-40" r="150" fill="#1fa59c"/><circle cx="1190" cy="650" r="230" fill="#ff5a1f"/></svg>`);
const mark = await sharp(join(ROOT, 'apps/web/public/logo/mark-512.png')).resize({ height: 84 }).toBuffer();

await sharp(bg).composite([
  { input: mark, left: 78, top: 72 },
  { input: await text('flexmywork', 'BricolageGrotesque-SemiBold.ttf', 'Bricolage Grotesque SemiBold, 46', '#14161a'), left: 172, top: 88 },
  { input: await text(LINES[0], 'BricolageGrotesque-ExtraBold.ttf', 'Bricolage Grotesque ExtraBold, 92', '#14161a'), left: 84, top: 232 },
  { input: await text(LINES[1], 'BricolageGrotesque-ExtraBold.ttf', 'Bricolage Grotesque ExtraBold, 92', '#ff5a1f'), left: 84, top: 340 },
  { input: await text(SUB, 'HankenGrotesk-Medium.ttf', 'Hanken Grotesk Medium, 33', '#4a4e57'), left: 88, top: 494 },
]).png({ compressionLevel: 9 }).toFile(join(ROOT, 'apps/web/public/og.png'));
console.log('Wrote apps/web/public/og.png');
