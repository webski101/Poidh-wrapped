/* Tiny builder for fixture events, shaped exactly like decoded v3 logs in data/{chain}.events.json. */
import type { ChainKey } from '../lib/chains';
import type { Args, PoidhEvent, V3EventName } from '../lib/types';

export const ALICE = '0x00000000000000000000000000000000000a11ce';
export const BOB = '0x0000000000000000000000000000000000000b0b';
export const CAROL = '0x00000000000000000000000000000000000ca201';
export const DAVE = '0x0000000000000000000000000000000000000da7';

export const ETH = (x: number) => BigInt(Math.round(x * 1e6)) * 10n ** 12n;
export const T0 = Date.UTC(2026, 0, 20) / 1000; // 2026-01-20

let n = 0;
export function ev(name: V3EventName, args: Record<string, string | number | bigint | boolean>, opts: { chain?: ChainKey; ts?: number } = {}): PoidhEvent {
  n++;
  const norm: Args = {};
  for (const [k, v] of Object.entries(args)) norm[k] = typeof v === 'boolean' ? v : typeof v === 'string' ? v.toLowerCase() : v.toString();
  return { chain: opts.chain ?? 'base', name, block: 1000 + n, logIndex: 0, tx: `0x${n.toString(16).padStart(64, '0')}`, ts: opts.ts ?? T0 + n * 60, args: norm };
}

export const bounty = (id: number, issuer: string, amount: bigint, open = true, title = `bounty ${id}`, o = {}) =>
  ev('BountyCreated', { id, issuer, title, description: 'd', amount, createdAt: T0, isOpenBounty: open, round: 0 }, o);
export const join = (bountyId: number, participant: string, amount: bigint, latest: bigint, o = {}) =>
  ev('BountyJoined', { bountyId, participant, amount, latestBountyBalance: latest, round: 0 }, o);
export const withdrawOpen = (bountyId: number, participant: string, amount: bigint, o = {}) =>
  ev('WithdrawFromOpenBounty', { bountyId, participant, amount, latestBountyAmount: 0n, round: 0 }, o);
export const refund = (bountyId: number, participant: string, amount: bigint, o = {}) => ev('RefundClaimed', { bountyId, participant, amount, round: 0 }, o);
export const cancel = (bountyId: number, issuer: string, issuerRefund: bigint, o = {}) => ev('BountyCancelled', { bountyId, issuer, issuerRefund, round: 0 }, o);
export const claim = (id: number, issuer: string, bountyId: number, bountyIssuer: string, title = `claim ${id}`, o: { chain?: ChainKey; ts?: number } = {}) =>
  ev('ClaimCreated', { id, issuer, bountyId, bountyIssuer, title, description: 'd', createdAt: o.ts ?? T0, imageUri: 'ipfs://x', round: 0 }, o);
export const accept = (bountyId: number, claimId: number, claimIssuer: string, bountyIssuer: string, pot: bigint, o = {}) => {
  const fee = (pot * 25n) / 1000n;
  return ev('ClaimAccepted', { bountyId, claimId, claimIssuer, bountyIssuer, bountyAmount: pot, payout: pot - fee, fee, round: 1 }, o);
};
export const voteStart = (bountyId: number, claimId: number, issuerYesWeight: bigint, round = 1, o = {}) =>
  ev('VotingStarted', { bountyId, claimId, deadline: T0 + 172800, issuerYesWeight, round }, o);
export const vote = (voter: string, bountyId: number, claimId: number, support: boolean, weight: bigint, round = 1, o = {}) =>
  ev('VoteCast', { voter, bountyId, claimId, support, weight, round }, o);
export const resolve = (bountyId: number, claimId: number, passed: boolean, yes: bigint, no: bigint, round = 1, o = {}) =>
  ev('VotingResolved', { bountyId, claimId, passed, yes, no, round }, o);
export const withdrawal = (user: string, amount: bigint, o = {}) => ev('Withdrawal', { user, amount }, o);
