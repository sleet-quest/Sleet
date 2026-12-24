// What to say when a wallet does not change its network. No wallet code in here, so it can be tested alone.
function* causes(error) {
  const seen = new Set();
  for (let e = error; e && typeof e === 'object' && !seen.has(e); e = e.cause) {
    seen.add(e);
    yield e;
  }
}
const code = (error, ...codes) => [...causes(error)].some((e) => codes.includes(e.code) || codes.includes(e.data?.originalError?.code));

export const refused = (error) => code(error, 4001, 5000, 'ACTION_REJECTED');
/** wagmi asks to add the chain after 4902 by itself. Some wallets say "I do not know it" with these codes instead. */
export const maybeUnknown = (error) => !refused(error) && code(error, 4902, -32603, -32602);

export function switchWords(error) {
  if (code(error, -32002)) return 'Your wallet already has an open request. Open your wallet and answer it there.';
  if (refused(error)) return 'You said no in your wallet, so it is still on the other network. Nothing else changed. You can press the button again.';
  return 'Your wallet did not switch. Open it and choose Robinhood Chain there, chain number 4663.';
}
