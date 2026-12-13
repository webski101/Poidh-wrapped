/**
 * Find and verify the first block of 2026 on each chain (block.timestamp >= 2026-01-01T00:00:00Z).
 * Full-range binary search: no assumptions about block time (Base and Arbitrum have changed theirs).
 * The result is verified: block-1 must be before the boundary and the block itself on or after it.
 *
 *   npx tsx scripts/year-blocks.ts
 */
import { CHAIN_KEYS, CHAINS, YEAR_START } from '../lib/chains';
import { Rpc } from './lib/sources';

async function firstBlockAtOrAfter(rpc: Rpc, ts: number) {
  let lo = 1;
  let hi = await rpc.blockNumber();
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if ((await rpc.blockTs(mid)) < ts) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

async function main() {
  for (const chain of CHAIN_KEYS) {
    const c = CHAINS[chain];
    const rpc = new Rpc(c.rpcs, 100);
    const b = await firstBlockAtOrAfter(rpc, YEAR_START);
    const before = await rpc.blockTs(b - 1);
    const at = await rpc.blockTs(b);
    const ok = before < YEAR_START && at >= YEAR_START;
    console.log(
      `${chain.padEnd(8)} first 2026 block ${b} (block ${b - 1} at ${new Date(before * 1000).toISOString()}, block ${b} at ${new Date(at * 1000).toISOString()}) ` +
        `${ok ? 'VERIFIED' : 'NOT VERIFIED'} · configured ${c.first2026Block} ${c.first2026Block === b ? '✓' : '✗ DIFFERENT'}`,
    );
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
