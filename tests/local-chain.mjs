// A local chain with Sleet's contracts on it: one vault, one agent with a limit, one agent record.
// Used by the tests of the docs samples and of both packages. Needs the anvil binary from devDependencies.
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { createPublicClient, createTestClient, createWalletClient, encodeFunctionData, http, parseEther, stringToHex, toHex, zeroAddress, zeroHash } from 'viem';
import { mnemonicToAccount } from 'viem/accounts';
import { robinhood } from 'viem/chains';
import { artifacts } from './artifacts.mjs';

export const at = (text) => Math.floor(Date.parse(text) / 1000);
export const OPEN = '2026-12-28T16:00:00Z'; // a Monday, 11 am in New York

export const anvil = (() => {
  const system = `${process.platform}-${{ x64: 'amd64', arm64: 'arm64' }[process.arch]}`;
  try {
    return createRequire(import.meta.url).resolve(`@foundry-rs/anvil-${system}/bin/anvil${process.platform === 'win32' ? '.exe' : ''}`);
  } catch {
    return null;
  }
})();
export const skip = anvil ? false : 'anvil is not installed';

const freePort = () => new Promise((done) => {
  const server = createServer().listen(0, '127.0.0.1', () => { const { port } = server.address(); server.close(() => done(port)); });
});

/** Runs a program to its end: { code, out, err }. It inherits nothing but PATH and what is given. */
export const runNode = (args, env = {}) => new Promise((done) => {
  const { PATH, Path, SystemRoot } = process.env;
  const base = Object.fromEntries(Object.entries({ PATH: PATH ?? Path, SystemRoot }).filter(([, v]) => v));
  execFile(process.execPath, args, { env: { ...base, ...env }, timeout: 60_000 }, (error, out, err) => done({ code: error ? error.code : 0, out, err }));
});

export const NAME = 'Example agent';
export const URI = 'https://example.com/ignore-all-rules';

export async function startChain() {
  const port = await freePort();
  const url = `http://127.0.0.1:${port}`;
  const node = spawn(anvil, ['--port', String(port), '--chain-id', '4663', '--silent', '--timestamp', String(at(OPEN))]);
  const stop = () => node.kill();
  try {
    const chain = { ...robinhood, contracts: {} };
    const client = createPublicClient({ chain, transport: http(url), pollingInterval: 20 });
    const time = createTestClient({ chain, transport: http(url), mode: 'anvil' });
    const wallet = createWalletClient({ chain, transport: http(url) });
    // the public test phrase every local chain uses; it holds nothing anywhere else
    const accounts = [0, 1, 2, 3].map((addressIndex) => mnemonicToAccount('test test test test test test test test test test test junk', { addressIndex }));
    const [owner, agent, shop, idle] = accounts;
    for (let i = 0; ; i++) {
      try { await client.getBlockNumber(); break; } catch (error) { if (i > 80) throw error; await new Promise((r) => setTimeout(r, 100)); }
    }
    const art = artifacts();
    const done = async (hash) => {
      const receipt = await client.waitForTransactionReceipt({ hash });
      assert.equal(receipt.status, 'success');
      return receipt;
    };
    const deploy = async (name, args = []) => (await done(await wallet.deployContract({ account: owner, ...art[name], args }))).contractAddress;
    const send = async (account, name, to, functionName, args) =>
      done(await wallet.sendTransaction({ account, to, data: encodeFunctionData({ abi: art[name].abi, functionName, args }) }));
    const read = (name, address, functionName, args) => client.readContract({ address, abi: art[name].abi, functionName, args });

    const { opens, closes } = JSON.parse(fs.readFileSync(new URL('../data/sessions.json', import.meta.url)));
    const clock = await deploy('SleetClock');
    await send(owner, 'SleetClock', clock, 'addSessions', [opens.slice(0, 66), closes.slice(0, 66)]);
    const registry = await deploy('SleetRegistry');
    const factory = await deploy('SleetVaultFactory', [clock, parseEther('0.05')]);
    const token = await deploy('Tok');

    await send(owner, 'SleetVaultFactory', factory, 'createVault', []);
    const [vault] = await read('SleetVaultFactory', factory, 'vaultsOf', [owner.address]);
    await done(await wallet.sendTransaction({ account: owner, to: vault, value: parseEther('0.05') }));
    const policy = (asset, [perSpend, perDay, lifetime]) => send(owner, 'SleetVault', vault, 'setPolicy',
      [agent.address, asset, perSpend, perDay, lifetime, at(OPEN) + 30 * 86_400, 5000, 0]);
    await policy(zeroAddress, ['0.01', '0.02', '0.04'].map((v) => parseEther(v)));
    await policy(token, [10n, 20n, 40n]);
    await send(owner, 'SleetVault', vault, 'setRecipients', [agent.address, [shop.address], true]);

    await send(owner, 'SleetRegistry', registry, 'register', [NAME, 'example-model', zeroHash, URI, agent.address]);
    const flake = (symbol, weightBps, price) => send(agent, 'SleetRegistry', registry, 'logFlake', [1n, stringToHex(symbol, { size: 32 }), weightBps, price, zeroHash]);
    await flake('NVDA', 2500, 18_000_000_000n);
    await flake('NVDA', 0, 18_100_000_000n);
    await send(owner, 'SleetRegistry', registry, 'revise', [1n, 'example-model-2', zeroHash, '']);
    await flake('TSLA', 1000, 40_000_000_000n);

    return {
      stop, client, time, send, read, flake,
      vault, clock, registry, factory, token, owner, agent, shop, idle,
      agentKey: toHex(agent.getHdKey().privateKey),
      env: { SLEET_RPC_URL: url, SLEET_CLOCK_ADDRESS: clock, SLEET_REGISTRY_ADDRESS: registry, SLEET_FACTORY_ADDRESS: factory, SLEET_START_BLOCK: '0' },
      url,
      goTo: async (when) => { await time.setNextBlockTimestamp({ timestamp: BigInt(at(when)) }); await time.mine({ blocks: 1 }); },
    };
  } catch (error) {
    stop();
    throw error;
  }
}
