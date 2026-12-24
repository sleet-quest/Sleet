// packages/cli and packages/mcp stand alone on npm, so they carry copies. This keeps the copies honest.
// Their own tests run inside each folder: `npm test` in packages/cli and packages/mcp.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { toEventSignature, toFunctionSignature } from 'viem';
import { VERDICTS } from '../lib/contracts.js';
import * as core from '../packages/cli/src/core.js';

const text = (path) => fs.readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const json = (path) => JSON.parse(text(path));

test('both packages carry the same core', () => {
  assert.equal(text('../packages/mcp/src/core.js'), text('../packages/cli/src/core.js'), 'copy packages/cli/src/core.js to packages/mcp/src/core.js');
});

test('their ABIs and verdicts are the contracts’ own', () => {
  const plain = (list) => (list ?? []).map((x) => [x.type, x.indexed ?? false, x.components ? plain(x.components) : null]);
  const sign = (x) => JSON.stringify([x.type, x.type === 'event' ? toEventSignature(x) : toFunctionSignature(x), plain(x.inputs), plain(x.outputs), x.stateMutability ?? null]);
  for (const [name, abi] of [['SleetClock', core.clockAbi], ['SleetRegistry', core.registryAbi], ['SleetVault', core.vaultAbi], ['SleetVaultFactory', core.factoryAbi]]) {
    const real = new Set(json(`../data/abi/${name}.json`).filter((x) => x.type === 'function' || x.type === 'event').map(sign));
    for (const x of abi) assert.ok(real.has(sign(x)), `${name}.${x.name}`);
  }
  assert.deepEqual(core.VERDICTS, VERDICTS);
});

test('they are read-only and only use the packages we agreed on', () => {
  const [cli, mcp] = ['cli', 'mcp'].map((name) => json(`../packages/${name}/package.json`));
  assert.deepEqual([cli.name, Object.keys(cli.dependencies)], ['sleet-cli', ['viem']]);
  assert.deepEqual([mcp.name, Object.keys(mcp.dependencies)], ['sleet-mcp', ['@modelcontextprotocol/server', 'viem', 'zod']]);
  for (const path of ['cli/src/core.js', 'cli/src/cli.js', 'cli/bin/sleet.js', 'mcp/src/server.js', 'mcp/bin/sleet-mcp.js']) {
    assert.doesNotMatch(text(`../packages/${path}`), /createWalletClient|viem\/accounts|sendTransaction|writeContract|signMessage|PRIVATE_KEY/, path);
  }
  for (const [name, { version }] of Object.entries({ cli, mcp })) {
    assert.ok(text(`../packages/${name}/src/${name === 'cli' ? 'cli' : 'server'}.js`).includes(`VERSION = '${version}'`), `${name} says another version than its package.json`);
  }
  assert.equal(json('../package.json').workspaces, undefined, 'workspaces would make Vercel install both packages');
});
