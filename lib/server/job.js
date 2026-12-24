import 'server-only';
import { after } from 'next/server';
import vaultAbi from '../../data/abi/SleetVault.json' with { type: 'json' };
import { contractsReady, factory, registry, startBlock } from '../contracts';
import { chainClient } from './chain';
import { sql } from './db';
import { index, syncOne, withLock } from './indexer';
import { updateScores } from './scores';

const contracts = { factory, registry, vaultAbi };

/** viem puts the RPC address in its messages, and that can hold a key. Only the short text goes further. */
const safely = async (work) => {
  try {
    return await work();
  } catch (error) {
    throw new Error(`${error.name}: ${error.shortMessage ?? error.message}`);
  }
};

/** The whole run: the chain first, for at most 40 seconds, then prices and scores in what is left of 50. */
export const runJob = () => safely(async () => {
  if (!contractsReady) return { step: 'not_deployed' };
  const began = Date.now();
  const report = await withLock(sql, startBlock, async (cursor) => {
    const read = await index({ sql, client: chainClient, contracts, cursor, until: began + 40_000 });
    // no price source must not undo or hide what was read from the chain
    const scores = await updateScores({ sql, until: began + 50_000 })
      .catch((error) => { console.error('[scores]', error.message); return null; });
    return { step: read.done ? 'done' : 'out_of_time', from: String(read.from), to: String(read.to), head: String(read.head), events: read.events, scores };
  });
  return report ?? { step: 'busy' };
});

export const sync = (hash) => safely(() => syncOne({ sql, client: chainClient, contracts, hash }));

/** Starts a run after the answer has been sent, when the last full read is older than 10 minutes. */
export async function freshen() {
  if (!contractsReady) return;
  const [fresh] = await sql`SELECT 1 AS yes FROM sleet.cursors WHERE name = 'main' AND updated_at > now() - interval '10 minutes'`;
  if (!fresh) after(() => runJob().catch((error) => console.error('[index]', error.message)));
}
