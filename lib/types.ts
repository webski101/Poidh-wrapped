import type { ChainKey } from './chains';

export type V3EventName =
  | 'BountyCreated'
  | 'BountyJoined'
  | 'WithdrawFromOpenBounty'
  | 'RefundClaimed'
  | 'BountyCancelled'
  | 'ClaimCreated'
  | 'ClaimAccepted'
  | 'VotingStarted'
  | 'VoteCast'
  | 'VotingResolved'
  | 'Withdrawal'
  | 'WithdrawalTo';

/** Decoded event args: uint256 as decimal strings, addresses lowercased. */
export type Args = Record<string, string | boolean>;

/** One onchain log, decoded. Every stat in the app is built from these. */
export interface PoidhEvent {
  chain: ChainKey;
  name: V3EventName;
  block: number;
  logIndex: number;
  tx: string;
  /** block timestamp, unix seconds */
  ts: number;
  args: Args;
}

export interface ChainEventsFile {
  chain: ChainKey;
  chainId: number;
  contract: string;
  source: string;
  fromBlock: number;
  /** last block fully scanned (inclusive) */
  lastBlock: number;
  /** timestamp of lastBlock */
  lastBlockTs: number;
  /** true once lastBlock is past 2026-12-31T23:59:59Z: reruns become no-ops */
  complete: boolean;
  updatedAt: string;
  /**
   * bountyCounter() is the next bounty id (ids start at 0); claimCounter() is the next claim id (ids start at 1,
   * id 0 means "no claim"). So we expect bounty ids 0..bountyCounter-1 and claim ids 1..claimCounter-1, each exactly once.
   */
  completeness?: {
    atBlock: number;
    bountyCounter: number;
    bountyCreatedEvents: number;
    bountyIdsMissing: number[];
    claimCounter: number;
    claimCreatedEvents: number;
    claimIdsMissing: number[];
    ok: boolean;
  };
  crossCheck?: { source: string; fromBlock: number; toBlock: number; primary: number; secondary: number; ok: boolean };
  events: PoidhEvent[];
}

export interface LegacyEvent {
  chain: ChainKey;
  contract: string;
  label: string;
  name: string;
  block: number;
  logIndex: number;
  tx: string;
  ts: number;
  args: Args;
}
