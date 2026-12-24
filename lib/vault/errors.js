// What went wrong with a transaction, in plain words. Nothing from the error itself is shown,
// because its text can come from a wallet or a contract we do not control.
import { BaseError, ContractFunctionRevertedError, decodeErrorResult } from 'viem';
import clockAbi from '../../data/abi/SleetClock.json' with { type: 'json' };
import registryAbi from '../../data/abi/SleetRegistry.json' with { type: 'json' };
import vaultAbi from '../../data/abi/SleetVault.json' with { type: 'json' };
import factoryAbi from '../../data/abi/SleetVaultFactory.json' with { type: 'json' };
import { VERDICTS } from '../contracts.js';

const ERRORS = [...vaultAbi, ...factoryAbi, ...clockAbi, ...registryAbi].filter((x) => x.type === 'error');
const WORDS = {
  NotOwner: 'Only the owner of this vault can do this.',
  Reentered: 'The vault is in the middle of another payment. Try again.',
  BadAddress: 'The vault does not accept one of these addresses.',
  BadPolicy: 'The vault does not accept these limits. One spend must fit in a day, a day in the total, and the end date must be within 365 days.',
  BadBatch: 'Send between 1 and 50 addresses at a time.',
  OverCap: 'This would put the vault above its ETH cap, so the vault would send it back.',
  TransferFailed: 'The transfer did not go through. The vault may not hold enough, or the receiver refused it.',
  TooMany: 'This wallet already has 10 vaults, the most the factory allows.',
  BadClock: 'The factory could not use its clock.',
  UnknownAgent: 'The registry has no agent with this number.',
  NotBuilder: 'Only the builder of this agent can do this.',
  NotOperator: 'Only the operator of this agent can log a flake.',
  Retired: 'This agent is retired, so nothing about it can change.',
  BadText: 'The registry does not accept one of these texts. A name and a model take 1 to 48 bytes, a link up to 200.',
  BadOperator: 'The operator cannot be the zero address.',
  BadFlake: 'The registry does not accept this flake.',
};
const NO_REASON = 'The contract would refuse this and gave no reason.';

/** The words for a decoded custom error. */
export function errorWords(name, args = []) {
  if (name === 'Refused') return VERDICTS[Number(args[0])]?.[1] ?? NO_REASON;
  return WORDS[name] ?? NO_REASON;
}

function* chain(error) {
  const seen = new Set();
  for (let e = error; e && typeof e === 'object' && !seen.has(e); e = e.cause) {
    seen.add(e);
    yield e;
  }
}

const isHex = (v) => typeof v === 'string' && /^0x[0-9a-f]{8,}$/i.test(v);

/** Returns { kind: 'rejected' | 'refused' | 'failed', text }. */
export function explain(error) {
  const list = [...chain(error)];
  const named = (...names) => list.some((e) => names.includes(e.name));

  if (list.some((e) => e.code === 4001 || e.code === 5000 || e.code === 'ACTION_REJECTED') || named('UserRejectedRequestError')) {
    return { kind: 'rejected', text: 'You rejected it in your wallet. Nothing was sent.' };
  }
  const reverted = error instanceof BaseError && error.walk((e) => e instanceof ContractFunctionRevertedError);
  if (reverted?.data?.errorName) return { kind: 'refused', text: errorWords(reverted.data.errorName, reverted.data.args) };
  for (const e of list) {
    const data = isHex(e.data) ? e.data : isHex(e.data?.data) ? e.data.data : isHex(e.raw) ? e.raw : null;
    if (!data) continue;
    try {
      const { errorName, args } = decodeErrorResult({ abi: ERRORS, data });
      return { kind: 'refused', text: errorWords(errorName, args) };
    } catch {
      // not one of ours
    }
  }
  const say = (text) => ({ kind: 'failed', text });
  if (named('InsufficientFundsError')) return say('Your wallet does not hold enough ETH for this and the network fee.');
  // before the next line, because viem wraps an unreachable RPC in a CallExecutionError too
  if (named('HttpRequestError', 'TimeoutError')) return say('Robinhood Chain did not answer. Nothing was sent. Try again in a moment.');
  if (reverted || named('ExecutionRevertedError', 'CallExecutionError')) return { kind: 'refused', text: NO_REASON };
  if (named('ConnectorChainMismatchError', 'ChainMismatchError')) return say('Your wallet is on another network. Switch to Robinhood Chain and try again.');
  if (named('ConnectorNotConnectedError', 'ConnectorAccountNotFoundError')) return say('Your wallet is not connected with this address any more. Connect it again.');
  if (named('RpcRequestError')) return say('Robinhood Chain did not answer. Nothing was sent. Try again in a moment.');
  return say('Your wallet or the network gave an error we do not know.');
}
