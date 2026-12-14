import { contractIdOf, eraOf } from './legacy';
export type ChainKey = 'mainnet' | 'arbitrum' | 'base';

export interface ChainConfig {
  key: ChainKey;
  id: number;
  name: string;
  /** poidh.xyz URL segment */
  slug: string;
  core: `0x${string}`;
  nft: `0x${string}`;
  /** frontend bounty id = contract bounty id + offset */
  offset: number;
  explorer: string;
  explorerName: string;
  /** first block with timestamp >= 2026-01-01T00:00:00Z; found and verified by scripts/year-blocks.ts */
  first2026Block: number;
  /** blocks to stay behind head so we never index a reorged log */
  confirmations: number;
  /** keyless JSON-RPC endpoints, in order of preference */
  rpcs: string[];
  /** max eth_getLogs span the primary RPC accepts */
  rpcMaxSpan: number;
  /** pre-v3 contracts, indexed only to disclose their 2026 activity on /method (never counted) */
  legacy: { label: string; address: `0x${string}` }[];
}

export const CHAINS: Record<ChainKey, ChainConfig> = {
  mainnet: {
    key: 'mainnet',
    id: 1,
    name: 'Ethereum',
    slug: 'mainnet',
    core: '0xE731dFadBFf20542E10D09D26Fc71445C70d4232',
    nft: '0x9c5f45d5e1382e4058d334d93c6c01442012a4d9',
    offset: 0,
    explorer: 'https://etherscan.io',
    explorerName: 'Etherscan',
    first2026Block: 24136053,
    confirmations: 12,
    rpcs: ['https://mainnet.gateway.tenderly.co', 'https://ethereum-rpc.publicnode.com'],
    rpcMaxSpan: 1000,
    legacy: [],
  },
  arbitrum: {
    key: 'arbitrum',
    id: 42161,
    name: 'Arbitrum',
    slug: 'arbitrum',
    core: '0x5555Fa783936C260f77385b4E153B9725feF1719',
    nft: '0x27e117cc9a8da363442e7bd0618939e3eeeacf6a',
    offset: 180,
    explorer: 'https://arbiscan.io',
    explorerName: 'Arbiscan',
    first2026Block: 416593974,
    confirmations: 240,
    rpcs: ['https://arb1.arbitrum.io/rpc', 'https://arbitrum-one-rpc.publicnode.com'],
    rpcMaxSpan: 5_000_000,
    legacy: [
      { label: 'v2', address: '0x0Aa50ce0d724cc28f8F7aF4630c32377B4d5c27d' },
      { label: 'interim', address: '0xF3872201171A0fF0a6e789627583E8036C41Baec' },
    ],
  },
  base: {
    key: 'base',
    id: 8453,
    name: 'Base',
    slug: 'base',
    core: '0x5555Fa783936C260f77385b4E153B9725feF1719',
    nft: '0x27e117cc9a8da363442e7bd0618939e3eeeacf6a',
    offset: 986,
    explorer: 'https://basescan.org',
    explorerName: 'Basescan',
    first2026Block: 40218127,
    confirmations: 60,
    rpcs: ['https://base.gateway.tenderly.co', 'https://mainnet.base.org'],
    rpcMaxSpan: 1000,
    legacy: [
      { label: 'v2', address: '0xb502c5856F7244DccDd0264A541Cc25675353D39' },
      { label: 'interim', address: '0xF3872201171A0fF0a6e789627583E8036C41Baec' },
    ],
  },
};

export const CHAIN_KEYS: ChainKey[] = ['mainnet', 'arbitrum', 'base'];

/** 2026-01-01T00:00:00Z */
export const YEAR_START = 1767225600;
/** 2026-12-31T23:59:59Z */
export const YEAR_END = 1798761599;

export const BOUNTY_URL = 'https://poidh.xyz/base/bounty/1592';

export const txUrl = (chain: ChainKey, tx: string) => `${CHAINS[chain].explorer}/tx/${tx}`;
export const addressUrl = (chain: ChainKey, a: string) => `${CHAINS[chain].explorer}/address/${a}`;
/**
 * poidh.xyz bounty number for an id as stored in our data (see lib/legacy.ts for the v2/interim id ranges).
 * v3: contract id + offset. v2: its own id, except the last few Base v2 ids that collide with the v3 offset.
 * Interim-contract bounties have no poidh.xyz page: undefined.
 */
export const frontendBountyId = (chain: ChainKey, id: number | string): number | undefined => {
  const era = eraOf(id);
  const cid = contractIdOf(id);
  if (era === 'v3') return cid + CHAINS[chain].offset;
  if (era === 'v2' && cid < CHAINS[chain].offset) return cid;
  return undefined;
};
/** poidh.xyz page for the bounty, or the old contract on the explorer when poidh.xyz has no page for it */
export const bountyUrl = (chain: ChainKey, id: number | string) => {
  const f = frontendBountyId(chain, id);
  if (f !== undefined) return `https://poidh.xyz/${CHAINS[chain].slug}/bounty/${f}`;
  const legacy = CHAINS[chain].legacy.find((l) => l.label === eraOf(id));
  return addressUrl(chain, legacy?.address ?? CHAINS[chain].core);
};
export const isOnPoidh = (chain: ChainKey, id: number | string) => frontendBountyId(chain, id) !== undefined;
/** short human label: "poidh bounty #1234", or "v2 bounty #988" / "interim bounty #3" for older contracts */
export const bountyLabel = (chain: ChainKey, id: number | string) => {
  const era = eraOf(id);
  const f = frontendBountyId(chain, id);
  return era === 'v3' ? `poidh bounty #${f}` : `${era} bounty #${contractIdOf(id)}`;
};
export const profileUrl = (a: string) => `https://poidh.xyz/account/${a.toLowerCase()}`;
