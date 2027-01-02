// The site promises what the app shows. What is open is said twice, in `state` of the app's pages and in `OPENED` of the site: they have to agree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('a part is open on the site only when the app shows it', () => {
  const tabs = read('../src/constants/tabs.ts'), [, said] = read('../../web/src/data/launch.ts').match(/OPENED = \{([^}]*)\}/);
  const open = Object.fromEntries(said.split(',').map((x) => x.split(':').map((y) => y.trim())));
  assert.ok(Object.keys(open).length >= 4);
  for (const [name, value] of Object.entries(open)) {
    const line = tabs.split('\n').find((l) => l.includes(`name: '${name}'`));
    assert.ok(line, `${name} is a page of the app`);
    assert.equal(value, String(!/state: '/.test(line)), name);
  }
});
