#!/usr/bin/env node
// Makes the list of places the app suggests while somebody types where they work or live: apps/app/public/places.json. It is read by the
// browser from our own address, so what a person types is never sent anywhere. Run it again to refresh the list.
//   node scripts/places.mjs
// Source: GeoNames (https://www.geonames.org), licence CC BY 4.0: cities with 15,000 people or more. Kept: 50,000 or more, and capitals.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const FROM = 'https://download.geonames.org/export/dump', OUT = fileURLToPath(new URL('../apps/app/public/places.json', import.meta.url)), LEAST = 50000;
const get = async (name) => { const r = await fetch(`${FROM}/${name}`, { signal: AbortSignal.timeout(40000) }); if (!r.ok) throw new Error(`${name}: ${r.status}`); return Buffer.from(await r.arrayBuffer()); };
const dir = mkdtempSync(join(tmpdir(), 'places-'));
try {
  const [zip, countries, regions] = await Promise.all([get('cities15000.zip'), get('countryInfo.txt'), get('admin1CodesASCII.txt')]);
  writeFileSync(join(dir, 'c.zip'), zip);
  const rows = execFileSync('unzip', ['-p', join(dir, 'c.zip'), 'cities15000.txt'], { maxBuffer: 64e6 }).toString('utf8').split('\n').filter(Boolean).map((l) => l.split('\t'));
  const country = new Map(countries.toString('utf8').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')).map((c) => [c[0], c[4]]));
  const region = new Map(regions.toString('utf8').split('\n').filter(Boolean).map((l) => l.split('\t')).map((c) => [c[0], c[1]]));
  // PPLX is a part of a city, not a place somebody would name on a resume
  const cities = rows.filter((c) => c[7] !== 'PPLX' && country.has(c[8]) && (Number(c[14]) >= LEAST || c[7] === 'PPLC')).map((c) => ({ name: c[1], plain: c[2], land: country.get(c[8]), region: region.get(`${c[8]}.${c[10]}`) || '', people: Number(c[14]) })).sort((a, b) => b.people - a.people);
  const twice = new Map(); for (const c of cities) { const k = `${c.name}|${c.land}`; twice.set(k, (twice.get(k) || 0) + 1); }
  const seen = new Set(), list = [];
  for (const c of cities) {
    const shown = [c.name, twice.get(`${c.name}|${c.land}`) > 1 || c.land === 'United States' ? c.region : '', c.land].filter((x, i, all) => x && x !== all[i - 1]).join(', ');
    if (seen.has(shown)) continue;
    seen.add(shown); list.push(c.plain && c.plain !== c.name ? [shown, c.plain] : shown);
  }
  writeFileSync(OUT, JSON.stringify({ from: 'GeoNames, geonames.org, CC BY 4.0', places: list }));
  console.log(`${list.length} places, ${Math.round(readFileSync(OUT).length / 1024)} KB`);
} finally { rmSync(dir, { recursive: true, force: true }); }
