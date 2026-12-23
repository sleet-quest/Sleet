'use client';
// Reads for the vault app. Everything comes from the chain, every 15 seconds while the tab is visible.
import { useMemo, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { erc20Abi, getAddress, multicall3Abi, zeroAddress } from 'viem';
import { useAccount, usePublicClient, useReadContracts } from 'wagmi';
import { clock, contractsReady, startBlock, vault as at } from '../../lib/contracts';
import { chain } from '../../lib/wallet/config';
import { agentsFrom, extend, packHistory, tokensFrom, unpackHistory } from '../../lib/vault/history';
import { cleanSymbol } from '../../lib/vault/words';

const EVERY = 15_000;
export const LIVE = { refetchInterval: EVERY, refetchIntervalInBackground: false, staleTime: 5_000 };
export const ETH = { asset: zeroAddress, symbol: 'ETH', decimals: 18 };
const multicall = { address: chain.contracts.multicall3.address, abi: multicall3Abi };
const on = (contract, functionName, args) => ({ ...contract, functionName, args, chainId: chain.id });

/**
 * useReadContracts, all or nothing, with one word for how it went. When the chain stops answering, the last
 * good answer stays and `stale` is true: the page must not take the freeze button away because of an outage.
 */
export function useReads(contracts, enabled = true) {
  const { data, isError } = useReadContracts({
    contracts, allowFailure: false, batchSize: 16_384, query: { ...LIVE, retry: 1, enabled: enabled && contracts.length > 0 },
  });
  if (!contracts.length) return { step: 'done', values: [], stale: false };
  return { step: data ? 'done' : isError ? 'failed' : 'reading', values: data ?? [], stale: isError };
}

const never = () => () => {};
/** False on the server and in the first render, so what the wallet says cannot break hydration. */
const useMounted = () => useSyncExternalStore(never, () => true, () => false);

/** Who is here, and why writing is not possible right now, if it is not. */
export function useStand(owner) {
  const account = useAccount();
  const { address, chainId, status } = useMounted() ? account : { status: 'connecting' };
  let reason = null;
  if (!contractsReady) reason = 'Contracts are not deployed yet.';
  else if (!address) reason = status === 'connecting' || status === 'reconnecting' ? 'Looking for your wallet.' : 'Connect a wallet first.';
  else if (chainId !== chain.id) reason = 'Switch to Robinhood Chain first.';
  else if (owner && getAddress(owner) !== getAddress(address)) reason = `Only the owner can change this vault. Connect ${owner}.`;
  return { address: address ? getAddress(address) : null, reason };
}

export function useVault(address, enabled = true) {
  const v = at(address);
  const { step, values, stale } = useReads([
    on(v, 'owner'), on(v, 'ethCap'), on(v, 'frozen'), on(multicall, 'getEthBalance', [v.address]),
    on(clock, 'phase'), on(multicall, 'getCurrentBlockTimestamp'),
  ], enabled && contractsReady);
  if (step !== 'done') return { step };
  const [owner, ethCap, frozen, balance, phase, time] = values;
  return { step, stale, address: v.address, owner, ethCap, frozen, balance, phase: Number(phase), time: Number(time) };
}

const CACHE = 'sleet-history-1:';
const kept = new Map();
function recall(address) {
  if (kept.has(address)) return kept.get(address);
  try {
    return unpackHistory(localStorage.getItem(CACHE + address));
  } catch {
    return null; // storage can be blocked
  }
}
function keep(address, history) {
  kept.set(address, history);
  try {
    localStorage.setItem(CACHE + address, packHistory(history));
  } catch {
    // full or blocked: the next visit reads everything again
  }
}

export function useHistory(address, enabled = true) {
  const client = usePublicClient({ chainId: chain.id });
  const { data, isError } = useQuery({
    ...LIVE,
    queryKey: ['vault-history', address],
    enabled,
    retry: 1,
    queryFn: async () => {
      const known = recall(address);
      const next = await extend({ client, address, start: startBlock, known });
      keep(address, next);
      return next;
    },
  });
  return { step: data ? 'done' : isError ? 'failed' : 'reading', stale: isError, events: data?.events ?? [], to: data?.to };
}

/** The block times of these blocks, as { [block]: seconds }. The RPC does not send them with the events. */
export function useBlockTimes(blocks) {
  const client = usePublicClient({ chainId: chain.id });
  const list = [...new Set(blocks.map(String))];
  const { data } = useQuery({
    queryKey: ['block-times', list.join()],
    enabled: list.length > 0,
    staleTime: Infinity,
    placeholderData: (before) => before,
    queryFn: async () => Object.fromEntries(await Promise.all(list.map(async (n) => {
      if (!times.has(n)) times.set(n, Number((await client.getBlock({ blockNumber: BigInt(n) })).timestamp));
      return [n, times.get(n)];
    }))),
  });
  return data ?? {};
}
const times = new Map();

/** Symbol, decimals and the vault's balance for each token address. `decimals` is null when unreadable. */
export function useTokens(addresses, holder) {
  const contracts = addresses.flatMap((address) => {
    const token = { address, abi: erc20Abi };
    return [on(token, 'symbol'), on(token, 'decimals'), on(token, 'balanceOf', [holder])];
  });
  // each on its own, because a token may lack any of these; if none answers, it is the RPC, and the last answer stays
  const { data } = useReadContracts({
    contracts, batchSize: 16_384,
    query: { ...LIVE, enabled: contracts.length > 0, structuralSharing: (before, now) => (before && now.every((r) => r.status === 'failure') ? before : now) },
  });
  const map = { [zeroAddress]: ETH };
  addresses.forEach((asset, i) => {
    if (!data) return;
    const [symbol, decimals, balance] = data.slice(i * 3, i * 3 + 3).map((r) => (r.status === 'success' ? r.result : null));
    map[asset] = {
      asset,
      symbol: cleanSymbol(symbol ?? undefined),
      decimals,
      balance,
    };
  });
  return map;
}

/** The agents of one vault with their limits as the chain has them now. */
export function useAgents(address, enabled = true) {
  const history = useHistory(address, enabled);
  const { events } = history;
  const listed = useMemo(() => agentsFrom(events), [events]);
  const tokens = useMemo(() => tokensFrom(events), [events]);
  const v = at(address);
  const contracts = [];
  const plan = listed.map((a) => {
    const put = (...call) => contracts.push(on(v, ...call)) - 1;
    return {
      ...a,
      frozen: put('agentFrozen', [a.agent]),
      limits: a.assets.map((asset) => ({ asset, policy: put('policyOf', [a.agent, asset]), available: put('available', [a.agent, asset]) })),
      recipients: a.recipients.map((to) => ({ to, allowed: put('isRecipient', [a.agent, to]) })),
    };
  });
  const { step, values } = useReads(contracts, history.step === 'done');
  const all = history.step === 'done' ? step : history.step;
  const agents = all !== 'done' ? [] : plan.map((a) => ({
    ...a,
    frozen: values[a.frozen],
    limits: a.limits.map((l) => ({ asset: l.asset, policy: values[l.policy], available: values[l.available][0] })).filter((l) => l.policy.set),
    recipients: a.recipients.filter((r) => values[r.allowed]).map((r) => r.to),
  }));
  return { step: all, agents, tokens, history };
}

/** An agent that could spend, the clock and the balance aside. */
export const isActive = (agent, time) => !agent.frozen && agent.limits.some(({ policy }) => time < policy.expiry);
