import 'server-only';
import { createPublicClient, fallback, http, isAddress } from 'viem';
import { mainnet } from 'viem/chains';
import { normalize } from 'viem/ens';

/** ENS straight from mainnet public RPCs via viem (no third-party ENS APIs). */
const client = createPublicClient({
  chain: mainnet,
  transport: fallback([
    http('https://ethereum-rpc.publicnode.com', { timeout: 4000, retryCount: 1 }),
    http('https://mainnet.gateway.tenderly.co', { timeout: 4000, retryCount: 1 }),
  ]),
});

const cache = new Map<string, { value: unknown; at: number }>();
async function memo<T>(key: string, fn: () => Promise<T>, ttlMs = 6 * 3600_000): Promise<T> {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  const value = await fn();
  cache.set(key, { value, at: Date.now() });
  return value;
}

export interface Resolved {
  input: string;
  address: `0x${string}` | null;
  ensName: string | null;
  error?: string;
}

export async function resolveInput(raw: string): Promise<Resolved> {
  const input = decodeURIComponent(raw).trim();
  if (isAddress(input, { strict: false })) {
    const address = input.toLowerCase() as `0x${string}`;
    const ensName = await memo(`rev:${address}`, () => client.getEnsName({ address }).catch(() => null));
    return { input, address, ensName };
  }
  if (/\.[a-z]{2,}$/i.test(input)) {
    try {
      const name = normalize(input);
      const address = await memo(`fwd:${name}`, () => client.getEnsAddress({ name }));
      return { input, address: (address?.toLowerCase() as `0x${string}`) ?? null, ensName: name, error: address ? undefined : 'no address set for this name' };
    } catch {
      return { input, address: null, ensName: null, error: 'could not resolve this name' };
    }
  }
  return { input, address: null, ensName: null, error: 'not an address or ENS name' };
}
