// The companies a person can follow by typing a few letters (made by scripts/companies.mjs): each leads to a list our API can read.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { boardOf } from '../../../services/app/src/boards.mjs';

const text = readFileSync(new URL('../public/companies.json', import.meta.url), 'utf8'), list = JSON.parse(text);

test('each company has a name, its own site and a list we read', () => {
  assert.ok(list.length > 150 && text.length < 40_000, `${list.length} companies, ${text.length} characters`);
  for (const [name, site, link, about, ...more] of list) {
    assert.ok(name && about && !more.length, name);
    assert.match(site, /^[a-z0-9-]+(\.[a-z0-9-]+)+$/, name);
    assert.ok(boardOf(link)?.list.startsWith('https://'), `${name}: ${link}`);
    assert.ok(!/greenhouse|lever\.co|ashbyhq|smartrecruiters|workable|recruitee/.test(site), name);
  }
  assert.equal(new Set(list.map((x) => x[0].toLowerCase())).size, list.length);
});
