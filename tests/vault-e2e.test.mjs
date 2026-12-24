// The whole life of a vault on a local chain, through the code the vault app uses.
// Needs the anvil binary from devDependencies; without it the test is skipped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { createPublicClient, createTestClient, createWalletClient, http, parseEther, zeroAddress, zeroHash } from 'viem';
import { foundry } from 'viem/chains';
import { mnemonicToAccount } from 'viem/accounts';
import { artifacts } from './artifacts.mjs';
import { explain } from '../lib/vault/errors.js';
import { policyArgs, toLimits } from '../lib/vault/forms.js';
import { agentsFrom, extend } from '../lib/vault/history.js';
import { simulate } from '../lib/vault/send.js';
import { available, check } from '../lib/vault-rules.js';

const at = (text) => Math.floor(Date.parse(text) / 1000);
const read = (path) => JSON.parse(fs.readFileSync(new URL(path, import.meta.url)));

function findAnvil() {
  const system = `${process.platform}-${{ x64: 'amd64', arm64: 'arm64' }[process.arch]}`;
  try {
    return createRequire(import.meta.url).resolve(`@foundry-rs/anvil-${system}/bin/anvil${process.platform === 'win32' ? '.exe' : ''}`);
  } catch {
    return null;
  }
}
const freePort = () => new Promise((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)); });
});

const anvil = findAnvil();

test('create a vault, set a limit, spend, be refused, withdraw everything', { skip: anvil ? false : 'anvil is not installed' }, async (t) => {
  const port = await freePort();
  const node = spawn(anvil, ['--port', String(port), '--silent', '--timestamp', String(at('2026-12-28T16:00:00Z'))]);
  t.after(() => node.kill());

  const art = artifacts();
  const calendar = read('../data/sessions.json');
  const transport = http(`http://127.0.0.1:${port}`);
  const client = createPublicClient({ chain: foundry, transport, pollingInterval: 20 });
  const time = createTestClient({ chain: foundry, transport, mode: 'anvil' });
  const wallet = createWalletClient({ chain: foundry, transport });
  const [owner, agent, shop] = [0, 1, 2].map((addressIndex) => mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex }));
  for (let i = 0; ; i++) {
    try { await client.getBlockNumber(); break; } catch (error) { if (i > 80) throw error; await new Promise((r) => setTimeout(r, 100)); }
  }

  const done = async (hash) => {
    const receipt = await client.waitForTransactionReceipt({ hash });
    assert.equal(receipt.status, 'success');
    return receipt;
  };
  const deploy = async (name, args = []) => (await done(await wallet.deployContract({ account: owner, ...art[name], args }))).contractAddress;
  // what the page does: simulate, and only then give it to the wallet
  const write = async (account, call) => done(await wallet.sendTransaction({ account, ...await simulate(client, account, call) }));
  const refused = async (account, call) => {
    try { await simulate(client, account, call); } catch (error) { return explain(error); }
    return assert.fail('it should have been refused');
  };

  const clock = await deploy('SleetClock');
  for (let i = 0; i < calendar.opens.length; i += 66) {
    await write(owner, { address: clock, abi: art.SleetClock.abi, functionName: 'addSessions', args: [calendar.opens.slice(i, i + 66), calendar.closes.slice(i, i + 66)] });
  }
  const factory = { address: await deploy('SleetVaultFactory', [clock, parseEther('0.05')]), abi: art.SleetVaultFactory.abi };

  await write(owner, { ...factory, functionName: 'createVault' });
  const [address] = await client.readContract({ ...factory, functionName: 'vaultsOf', args: [owner.address] });
  assert.equal(await client.readContract({ ...factory, functionName: 'isVault', args: [address] }), true);
  const vault = { address, abi: art.SleetVault.abi };
  const ask = (functionName, args) => client.readContract({ ...vault, functionName, args });

  assert.match((await refused(owner, { to: address, value: parseEther('0.0501') })).text, /ETH cap/);
  await write(owner, { to: address, value: parseEther('0.05') });

  const limits = toLimits({ perSpend: '0.01', perDay: '0.02', lifetime: '0.04', frostPercent: '50', deepPercent: '0', days: '30' });
  const expiry = at('2026-12-28T16:00:00Z') + 30 * 86_400;
  const policy = { ...vault, functionName: 'setPolicy', args: policyArgs(agent.address, zeroAddress, limits, expiry) };
  assert.match((await refused(agent, policy)).text, /Only the owner/);
  assert.match((await refused(owner, { ...policy, args: policyArgs(agent.address, zeroAddress, limits, 5) })).text, /does not accept these limits/);
  await write(owner, policy);

  const spend = (amount) => ({ ...vault, functionName: 'spend', args: [zeroAddress, shop.address, parseEther(amount), zeroHash] });
  assert.match((await refused(agent, spend('0.01'))).text, /not on the agent’s list/);
  await write(owner, { ...vault, functionName: 'setRecipients', args: [agent.address, [shop.address], true] });

  const before = await client.getBalance({ address: shop.address });
  await write(agent, spend('0.01'));
  assert.equal(await client.getBalance({ address: shop.address }) - before, parseEther('0.01'));
  assert.deepEqual(await refused(agent, spend('0.011')), { kind: 'refused', text: 'This is more than one spend may be right now.' });

  // the copy of the rules in lib/vault-rules.js says the same as the contract, open, at night and at the weekend
  const compare = async (when, phase) => {
    await time.setNextBlockTimestamp({ timestamp: BigInt(at(when)) });
    await time.mine({ blocks: 1 });
    const [most, ph] = await ask('available', [agent.address, zeroAddress]);
    assert.equal(ph, phase);
    const now = Number((await client.getBlock()).timestamp);
    const mine = { frozen: false, agentFrozen: false, recipientAllowed: true, balance: await client.getBalance({ address }), policy: await ask('policyOf', [agent.address, zeroAddress]) };
    assert.equal(available(mine, phase, now), most);
    for (const amount of [0n, 1n, most, most + 1n, parseEther('0.03'), parseEther('1')]) {
      assert.equal(check(mine, amount, phase, now), Number(await ask('check', [agent.address, zeroAddress, shop.address, amount])), `${when} ${amount}`);
    }
  };
  await compare('2026-12-28T17:00:00Z', 0);
  await compare('2026-12-28T22:00:00Z', 1);
  await compare('2026-12-29T03:00:00Z', 1);
  await compare('2027-01-01T16:00:00Z', 2);

  await write(owner, { ...vault, functionName: 'setFrozen', args: [true] });
  assert.equal((await refused(agent, spend('0.001'))).text, 'The owner has frozen this vault.');

  const { events } = await extend({ client, address, start: 0n });
  assert.deepEqual(events.map((e) => e.name), ['Deposited', 'PolicySet', 'RecipientSet', 'Spent', 'VaultFrozenSet']);
  assert.deepEqual(agentsFrom(events), [{ agent: agent.address, assets: [zeroAddress], recipients: [shop.address], revoked: false }]);

  const withdraw = (amount) => ({ ...vault, functionName: 'withdraw', args: [zeroAddress, owner.address, amount] });
  assert.match((await refused(owner, withdraw(parseEther('1')))).text, /transfer did not go through/);
  await write(owner, withdraw(await client.getBalance({ address })));
  assert.equal(await client.getBalance({ address }), 0n);
});
