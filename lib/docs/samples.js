// The code shown in /docs. tests/docs.test.mjs writes each program to a file and runs it on a local
// chain, so what a reader copies is what was tested.

export const ENV_FILE = `# .env, on the agent's own machine. Keep it out of git.
VAULT=0x...        # the vault's address
AGENT=0x...        # the agent's address
PAY_TO=0x...       # an address the owner put on the agent's list
AMOUNT=0.001       # in ETH
AGENT_KEY=0x...    # the agent's own private key, never the owner's`;

export const LOOK = `// look.mjs: what may the agent spend, and would this payment go through?
import { createPublicClient, formatEther, http, parseAbi, parseEther, zeroAddress } from 'viem';
import { robinhood } from 'viem/chains';

const { VAULT, AGENT, PAY_TO, AMOUNT, RPC_URL } = process.env;
const abi = parseAbi([
  'function available(address agent, address asset) view returns (uint256 amount, uint8 ph)',
  'function check(address agent, address asset, address to, uint256 amount) view returns (uint8)',
]);
const verdicts = [
  'ok', 'vault frozen', 'agent frozen', 'no limit for this asset', 'expired', 'receiver not on the list',
  'amount is zero', 'over the limit for one spend', 'over the limit for today', 'over the total limit', 'vault balance too low',
];
const ETH = zeroAddress; // the vault's name for ETH; use a token's address for a token

const client = createPublicClient({ chain: robinhood, transport: http(RPC_URL) });
const read = (functionName, args) => client.readContract({ address: VAULT, abi, functionName, args });

const [most, phase] = await read('available', [AGENT, ETH]);
console.log('Phase:', ['thaw', 'frost', 'deep freeze'][phase]);
console.log('Most in one spend now:', formatEther(most), 'ETH');

const verdict = await read('check', [AGENT, ETH, PAY_TO, parseEther(AMOUNT)]);
console.log('Verdict:', verdicts[verdict]);`;

export const SPEND = `// spend.mjs: ask first, then spend, signed by the agent's own key on this machine
import { createPublicClient, createWalletClient, http, parseAbi, parseEther, zeroAddress, zeroHash } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { robinhood } from 'viem/chains';

const { VAULT, PAY_TO, AMOUNT, AGENT_KEY, RPC_URL } = process.env;
if (!AGENT_KEY) throw new Error('Set AGENT_KEY in the environment.');
const agent = privateKeyToAccount(AGENT_KEY);
const abi = parseAbi([
  'function check(address agent, address asset, address to, uint256 amount) view returns (uint8)',
  'function spend(address asset, address to, uint256 amount, bytes32 memo)',
  'error Refused(uint8 verdict)',
]);
const vault = { address: VAULT, abi };
const amount = parseEther(AMOUNT);

const client = createPublicClient({ chain: robinhood, transport: http(RPC_URL) });
const wallet = createWalletClient({ account: agent, chain: robinhood, transport: http(RPC_URL) });

const verdict = await client.readContract({ ...vault, functionName: 'check', args: [agent.address, zeroAddress, PAY_TO, amount] });
if (verdict !== 0) {
  console.log('The vault would refuse this. Verdict number:', verdict);
  process.exit(1);
}

// zeroHash is an empty memo. Any 32 bytes you want on record can go there.
const { request } = await client.simulateContract({
  ...vault, account: agent, functionName: 'spend', args: [zeroAddress, PAY_TO, amount, zeroHash],
});
const hash = await wallet.writeContract(request);
const receipt = await client.waitForTransactionReceipt({ hash });
console.log(receipt.status === 'success' ? 'Spent.' : 'Refused on the chain.', 'Transaction:', hash);`;

export const flakeSample = (registry) => `// log-flake.mjs: put one call on the agent's record, signed by its operator
import { createPublicClient, createWalletClient, http, keccak256, parseAbi, parseUnits, stringToHex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { robinhood } from 'viem/chains';

const { AGENT_ID, SYMBOL, WEIGHT_BPS, PRICE, REASON, AGENT_KEY, RPC_URL } = process.env;
if (!AGENT_KEY) throw new Error('Set AGENT_KEY in the environment.');
const operator = privateKeyToAccount(AGENT_KEY);
const abi = parseAbi([
  'function logFlake(uint256 agentId, bytes32 symbol, uint16 weightBps, uint128 priceE8, bytes32 reasonHash) returns (uint256 index)',
]);

const client = createPublicClient({ chain: robinhood, transport: http(RPC_URL) });
const wallet = createWalletClient({ account: operator, chain: robinhood, transport: http(RPC_URL) });

const { request, result } = await client.simulateContract({
  address: '${registry}',
  abi,
  account: operator,
  functionName: 'logFlake',
  args: [
    BigInt(AGENT_ID),
    stringToHex(SYMBOL, { size: 32 }), // "NVDA"
    Number(WEIGHT_BPS), // the share the agent now wants: 2500 is 25%, 0 is out
    parseUnits(PRICE, 8), // the price it saw, in dollars
    keccak256(stringToHex(REASON)), // only the hash goes on the chain; keep the text
  ],
});
const hash = await wallet.writeContract(request);
await client.waitForTransactionReceipt({ hash });
console.log('Flake', result, 'logged. Transaction:', hash);`;

export const setupSample = ({ clock, factory }) => `// check-setup.mjs: are these contracts wired the way the docs say?
import { createPublicClient, formatEther, http, parseAbi } from 'viem';
import { robinhood } from 'viem/chains';

const CLOCK = '${clock}';
const FACTORY = '${factory}';
const abi = parseAbi([
  'function clock() view returns (address)',
  'function ethCap() view returns (uint256)',
  'function sessionCount() view returns (uint256)',
  'function owner() view returns (address)',
]);
const client = createPublicClient({ chain: robinhood, transport: http(process.env.RPC_URL) });
const read = (address, functionName) => client.readContract({ address, abi, functionName });

console.log('The factory uses this clock:', (await read(FACTORY, 'clock')).toLowerCase() === CLOCK.toLowerCase());
console.log('Most ETH a vault takes as a deposit:', formatEther(await read(FACTORY, 'ethCap')));
console.log('Trading sessions on the clock:', await read(CLOCK, 'sessionCount'));
console.log('Who can add sessions:', await read(CLOCK, 'owner'));`;

export const mcpUrlConfig = (url) => `{
  "mcpServers": {
    "sleet": { "type": "http", "url": "${url}" }
  }
}`;
export const MCP_CONFIG = `{
  "mcpServers": {
    "sleet": { "command": "npx", "args": ["-y", "sleet-mcp"] }
  }
}`;
export const MCP_CONFIG_LOCAL = `{
  "mcpServers": {
    "sleet": { "command": "node", "args": ["/full/path/to/Sleet/packages/mcp/bin/sleet-mcp.js"] }
  }
}`;

/** The numbers of the worked example on /docs/scores, as lib/server/scores.js takes them. */
export const SCORE_EXAMPLE = {
  flakes: [{ idx: 0, at: 1800, symbol: 'NVDA', weightBps: 5000, seen: 100 }],
  prices: { NVDA: { 0: 100, 3600: 110 }, SP500: { 0: 50, 3600: 51 } },
  to: 3600,
};
