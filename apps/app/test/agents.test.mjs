// The steps to connect an assistant (packages/shared/agents.json): one address everywhere, in the lines to copy and inside the buttons' links.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const at = (p) => new URL(`../../../${p}`, import.meta.url), read = (p) => readFileSync(at(p), 'utf8');
const { address, agents, ask } = JSON.parse(read('packages/shared/agents.json')), of = (id) => agents.find((a) => a.id === id);

test('every line to copy and every button carries our address', () => {
  assert.equal(address, 'https://app.flexmywork.com/api/mcp');
  for (const a of agents) for (const s of a.steps) for (const url of s.run?.match(/https:\/\/[^"\s]+/g) ?? []) assert.equal(url, address, a.id);
  const claude = new URL(of('claude').open.href);
  assert.deepEqual([claude.host, claude.searchParams.get('connectorUrl'), claude.searchParams.get('connectorName')], ['claude.ai', address, 'Flexmywork']);
  assert.deepEqual(JSON.parse(Buffer.from(new URL(of('cursor').open.href).searchParams.get('config'), 'base64')), { url: address });
  assert.deepEqual(JSON.parse(decodeURIComponent(of('vscode').open.href.split('?')[1])), { name: 'flexmywork', type: 'http', url: address });
  assert.deepEqual(JSON.parse(of('cursor').steps[1].run), { mcpServers: { flexmywork: { url: address } } });
});

test('each has steps, a guide of its maker and a logo we hold', () => {
  assert.equal(new Set(agents.map((a) => a.id)).size, agents.length);
  for (const a of agents) {
    assert.ok(a.steps.length && a.where && a.source.startsWith('https://'), a.id);
    if (a.mark) assert.ok(existsSync(at(`apps/app/public/skills/${a.mark}.svg`)), a.mark);
  }
  assert.ok(ask.length > 2);
  for (const f of ['apps/app/src/app/connect.tsx', 'apps/web/src/pages/connect.astro']) assert.match(read(f), /shared\/agents\.json/);
});
