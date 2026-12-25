// The ten functions of the app, in the order a new owner needs them, and where each one stands. No React here, so it is tested alone.

/** `need` is what must be there before the function can work: a wallet, or a vault to work on. `setup` ones are ticked off. */
export const FUNCTIONS = [
  { id: 'wallet', name: 'Connect your wallet', line: 'It signs, you decide', need: null, setup: true },
  { id: 'vault', name: 'Open a vault', line: 'It holds the money', need: 'wallet', setup: true },
  { id: 'deposit', name: 'Deposit ETH', line: 'Up to the cap', need: 'vault', setup: true },
  { id: 'agent', name: 'Add an agent', line: 'Its limit and its addresses', need: 'vault', setup: true },
  { id: 'agents', name: 'Manage agents', line: 'Change, freeze or revoke', need: 'vault' },
  { id: 'freeze', name: 'Freeze the vault', line: 'Stop every agent at once', need: 'vault' },
  { id: 'withdraw', name: 'Withdraw', line: 'Any asset, at any hour', need: 'vault' },
  { id: 'history', name: 'Vault history', line: 'Every event on the chain', need: 'vault' },
  { id: 'register', name: 'Register an agent', line: 'Start its public record', need: 'wallet' },
  { id: 'paper', name: 'Paper run', line: 'Practice, no money', need: 'wallet' },
];
export const place = (id) => FUNCTIONS.findIndex((f) => f.id === id);
export const isFunction = (id) => place(id) >= 0;

/** `facts` is { wallet: 'ok' | 'looking' | 'none' | 'wrong', vault, funded, agent }. */
const DONE = {
  wallet: (f) => f.wallet === 'ok',
  vault: (f) => f.vault,
  deposit: (f) => f.vault && f.funded,
  agent: (f) => f.vault && f.agent,
};

/** The function that must come first, or null when `id` can be used now. */
export function missing(id, facts) {
  const { need } = FUNCTIONS[place(id)];
  if (need === 'vault' && facts.vault) return null; // anybody may look at a vault; signing has its own check
  if (need && !DONE.wallet(facts)) return 'wallet';
  if (need === 'vault') return 'vault';
  return null;
}
/** The first step of the set-up that is still open, or null when the set-up is complete. */
export const nextUp = (facts) => FUNCTIONS.find((f) => f.setup && !DONE[f.id](facts))?.id ?? null;

/** 'done', 'next', 'wait' (another one comes first) or 'open'. */
export function standing(id, facts) {
  if (DONE[id]?.(facts)) return 'done';
  if (nextUp(facts) === id) return 'next';
  return missing(id, facts) ? 'wait' : 'open';
}
/** What follows `id` in the row; the last one has nothing after it. */
export const after = (id) => FUNCTIONS[place(id) + 1]?.id ?? null;
/** What to offer when `id` is finished: the next open set-up step after it, or simply the next in the row. */
export function onward(id, facts) {
  const next = nextUp(facts);
  return next && next !== id && place(next) > place(id) ? next : after(id);
}

/** The address bar with `id` open, or with none. Everything else in it stays. */
export function urlFor(href, id) {
  const url = new URL(href);
  if (id) url.searchParams.set('do', id);
  else url.searchParams.delete('do');
  return `${url.pathname}${url.search}`;
}
/** `list` cut to page `at` of `size`; a page that no longer exists becomes the last one. */
export function pageOf(list, at, size) {
  const pages = Math.max(1, Math.ceil(list.length / size));
  const now = Math.min(Math.max(0, at), pages - 1);
  return { now, pages, rows: list.slice(now * size, now * size + size) };
}
