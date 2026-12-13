/* ENS reverse names for wallets shown on leaderboards and /all, resolved at snapshot time with viem on public mainnet RPCs. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createPublicClient, fallback, http } from 'viem';
import { mainnet } from 'viem/chains';
import { CHAINS } from '../../lib/chains';
import { sleep } from './net';

type Cache = Record<string, { name: string | null; at: number }>;
const TTL = 7 * 86400_000;

export async function resolveNames(addresses: string[], path: string): Promise<Record<string, string>> {
  const cache: Cache = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
  const client = createPublicClient({ chain: mainnet, transport: fallback(CHAINS.mainnet.rpcs.map((u) => http(u, { timeout: 8000, retryCount: 2 }))) });
  const todo = [...new Set(addresses.map((a) => a.toLowerCase()))].filter((a) => !cache[a] || Date.now() - cache[a].at > TTL);
  let ok = 0;
  for (const a of todo) {
    try {
      // viem's reverse lookup checks the name resolves back to this address.
      const name = await client.getEnsName({ address: a as `0x${string}` });
      cache[a] = { name: name ?? null, at: Date.now() };
      ok++;
    } catch {
      // network trouble: leave it for the next run rather than caching "no name"
    }
    await sleep(120);
  }
  writeFileSync(path, JSON.stringify(cache, null, 1) + '\n');
  console.log(`ens: ${ok}/${todo.length} looked up, ${Object.values(cache).filter((c) => c.name).length} named`);
  return Object.fromEntries(Object.entries(cache).filter(([, c]) => c.name).map(([a, c]) => [a, c.name!]));
}
