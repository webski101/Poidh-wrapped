/**
 * Counting rules for poidh Wrapped 2026. Pure functions over decoded v3 events, so every rule is unit-tested
 * with fixtures (tests/stats.test.ts) and /method can quote them word for word.
 *
 * All ETH values are kept as wei strings (bigint-safe) and only formatted for display.
 */
import type { ChainKey } from './chains';
import type { PoidhEvent } from './types';

export interface Receipt {
  chain: ChainKey;
  tx: string;
  ts: number;
  /** contract bounty id (convert with frontendBountyId for poidh.xyz links) */
  bountyId?: number;
  claimId?: number;
  /** wei */
  amount?: string;
  label: string;
}

export interface VoteReceipt extends Receipt {
  support: boolean;
  weight: string;
  round: number;
  /** 'matched' = your vote equals the final result; 'pending' = round not resolved yet */
  outcome: 'matched' | 'not_matched' | 'pending';
  /** true if, without your weight, the result would have flipped (see decidingVote) */
  decisive: boolean;
}

export interface WalletCore {
  address: string;
  chains: ChainKey[];
  eventCount: number;
  posted: { count: number; wei: string; receipts: Receipt[] };
  funded: { count: number; wei: string; receipts: Receipt[] };
  /** joined + own bounty amounts − WithdrawFromOpenBounty − RefundClaimed − issuerRefund */
  netContributed: {
    wei: string;
    joinedWei: string;
    ownBountyWei: string;
    withdrawnWei: string;
    refundedWei: string;
    issuerRefundWei: string;
    receipts: Receipt[];
  };
  claims: { submitted: number; won: number; winRate: number | null; submittedReceipts: Receipt[]; wonReceipts: Receipt[] };
  earned: { wei: string; feeWei: string; receipts: Receipt[] };
  votes: { count: number; matched: number; pending: number; decisive: number; receipts: VoteReceipt[] };
  cashedOut: { wei: string; receipts: Receipt[] };
}

const big = (s: string | boolean | undefined) => BigInt((s as string) ?? '0');
const n = (s: string | boolean | undefined) => Number(s as string);
const bkey = (chain: ChainKey, bountyId: string | number) => `${chain}:${bountyId}`;

/** Index the facts that several rules need: bounty issuers and vote results. */
export function buildIndex(events: PoidhEvent[]) {
  const bountyIssuer = new Map<string, string>();
  const bountyCreated = new Map<string, PoidhEvent>();
  const claimCreated = new Map<string, PoidhEvent>();
  const resolved = new Map<string, PoidhEvent>();
  const claimsPerBounty = new Map<string, number>();
  for (const e of events) {
    if (e.name === 'BountyCreated') {
      bountyIssuer.set(bkey(e.chain, e.args.id as string), e.args.issuer as string);
      bountyCreated.set(bkey(e.chain, e.args.id as string), e);
    } else if (e.name === 'ClaimCreated') {
      claimCreated.set(bkey(e.chain, e.args.id as string), e);
      const k = bkey(e.chain, e.args.bountyId as string);
      claimsPerBounty.set(k, (claimsPerBounty.get(k) ?? 0) + 1);
    } else if (e.name === 'VotingResolved') {
      resolved.set(`${bkey(e.chain, e.args.bountyId as string)}:${e.args.round}`, e);
    }
  }
  return { bountyIssuer, bountyCreated, claimCreated, resolved, claimsPerBounty };
}
export type EventIndex = ReturnType<typeof buildIndex>;

/**
 * Contract rule, verified against every VotingResolved log: yes = issuer's weight + YES vote weights,
 * no = NO vote weights, passed = yes > no. A vote is decisive if it was on the winning side and removing
 * its weight would have flipped the result.
 */
export function decidingVote(support: boolean, weight: bigint, yes: bigint, no: bigint, passed: boolean): boolean {
  if (support !== passed) return false;
  return passed ? !(yes - weight > no) : yes > no - weight;
}

/** Wallets that did something themselves in 2026 (not just being named as a bounty issuer in someone else's event). */
export function actorsOf(e: PoidhEvent): string[] {
  const a = e.args;
  switch (e.name) {
    case 'BountyCreated':
    case 'BountyCancelled':
    case 'ClaimCreated':
    case 'Withdrawal':
    case 'WithdrawalTo':
      return [a.issuer ?? a.user].filter(Boolean) as string[];
    case 'BountyJoined':
    case 'WithdrawFromOpenBounty':
    case 'RefundClaimed':
      return [a.participant as string];
    case 'ClaimAccepted':
      return [a.claimIssuer as string];
    case 'VoteCast':
      return [a.voter as string];
    default:
      return [];
  }
}

export function walletCore(address: string, events: PoidhEvent[], idx: EventIndex = buildIndex(events)): WalletCore {
  const me = address.toLowerCase();
  const chains = new Set<ChainKey>();
  let eventCount = 0;

  const posted: Receipt[] = [];
  let postedWei = 0n;
  const funded: Receipt[] = [];
  const fundedBounties = new Set<string>();
  let fundedWei = 0n;
  let joinedWei = 0n; // every BountyJoined by me, including (in theory) my own bounties
  let withdrawnWei = 0n;
  let refundedWei = 0n;
  let issuerRefundWei = 0n;
  const netReceipts: Receipt[] = [];
  const submitted: Receipt[] = [];
  const won: Receipt[] = [];
  let earnedWei = 0n;
  let feeWei = 0n;
  const votes: VoteReceipt[] = [];
  const cashed: Receipt[] = [];
  let cashedWei = 0n;

  for (const e of events) {
    const a = e.args;
    if (!actorsOf(e).includes(me)) continue;
    chains.add(e.chain);
    eventCount++;
    const base = { chain: e.chain, tx: e.tx, ts: e.ts };
    switch (e.name) {
      case 'BountyCreated': {
        const r = { ...base, bountyId: n(a.id), amount: a.amount as string, label: `Posted “${a.title}”` };
        posted.push(r);
        netReceipts.push({ ...r, label: `+ own bounty “${a.title}”` });
        postedWei += big(a.amount);
        break;
      }
      case 'BountyJoined': {
        joinedWei += big(a.amount);
        const k = bkey(e.chain, a.bountyId as string);
        const own = idx.bountyIssuer.get(k) === me;
        const title = idx.bountyCreated.get(k)?.args.title;
        netReceipts.push({ ...base, bountyId: n(a.bountyId), amount: a.amount as string, label: `+ joined${own ? ' own bounty' : ''} “${title ?? `#${a.bountyId}`}”` });
        if (!own) {
          fundedBounties.add(k);
          fundedWei += big(a.amount);
          funded.push({ ...base, bountyId: n(a.bountyId), amount: a.amount as string, label: `Funded “${title ?? `#${a.bountyId}`}”` });
        }
        break;
      }
      case 'WithdrawFromOpenBounty':
        withdrawnWei += big(a.amount);
        netReceipts.push({ ...base, bountyId: n(a.bountyId), amount: a.amount as string, label: '− withdrew from open bounty' });
        break;
      case 'RefundClaimed':
        refundedWei += big(a.amount);
        netReceipts.push({ ...base, bountyId: n(a.bountyId), amount: a.amount as string, label: '− refund from cancelled bounty' });
        break;
      case 'BountyCancelled':
        issuerRefundWei += big(a.issuerRefund);
        netReceipts.push({ ...base, bountyId: n(a.bountyId), amount: a.issuerRefund as string, label: '− cancelled own bounty (issuer refund)' });
        break;
      case 'ClaimCreated':
        submitted.push({ ...base, bountyId: n(a.bountyId), claimId: n(a.id), label: `Claimed “${a.title}”` });
        break;
      case 'ClaimAccepted': {
        const c = idx.claimCreated.get(bkey(e.chain, a.claimId as string));
        won.push({ ...base, bountyId: n(a.bountyId), claimId: n(a.claimId), amount: a.payout as string, label: `Won “${c?.args.title ?? `claim #${a.claimId}`}”` });
        earnedWei += big(a.payout);
        feeWei += big(a.fee);
        break;
      }
      case 'VoteCast': {
        const res = idx.resolved.get(`${bkey(e.chain, a.bountyId as string)}:${a.round}`);
        const support = a.support as boolean;
        const outcome: VoteReceipt['outcome'] = !res ? 'pending' : res.args.passed === support ? 'matched' : 'not_matched';
        const decisive = !!res && decidingVote(support, big(a.weight), big(res.args.yes), big(res.args.no), res.args.passed as boolean);
        votes.push({ ...base, bountyId: n(a.bountyId), claimId: n(a.claimId), support, weight: a.weight as string, round: n(a.round), outcome, decisive, label: `Voted ${support ? 'YES' : 'NO'}` });
        break;
      }
      case 'Withdrawal':
      case 'WithdrawalTo':
        cashedWei += big(a.amount);
        cashed.push({ ...base, amount: a.amount as string, label: e.name === 'WithdrawalTo' ? `Cashed out to ${a.to}` : 'Cashed out' });
        break;
    }
  }

  const net = joinedWei + postedWei - withdrawnWei - refundedWei - issuerRefundWei;
  return {
    address: me,
    chains: [...chains],
    eventCount,
    posted: { count: posted.length, wei: postedWei.toString(), receipts: posted },
    funded: { count: fundedBounties.size, wei: fundedWei.toString(), receipts: funded },
    netContributed: {
      wei: net.toString(),
      joinedWei: joinedWei.toString(),
      ownBountyWei: postedWei.toString(),
      withdrawnWei: withdrawnWei.toString(),
      refundedWei: refundedWei.toString(),
      issuerRefundWei: issuerRefundWei.toString(),
      receipts: netReceipts,
    },
    claims: { submitted: submitted.length, won: won.length, winRate: submitted.length ? won.length / submitted.length : null, submittedReceipts: submitted, wonReceipts: won },
    earned: { wei: earnedWei.toString(), feeWei: feeWei.toString(), receipts: won },
    votes: {
      count: votes.length,
      matched: votes.filter((v) => v.outcome === 'matched').length,
      pending: votes.filter((v) => v.outcome === 'pending').length,
      decisive: votes.filter((v) => v.decisive).length,
      receipts: votes,
    },
    cashedOut: { wei: cashedWei.toString(), receipts: cashed },
  };
}

/** Every wallet that acted in 2026, with its events (one pass, so the whole snapshot stays O(events)). */
export function groupByActor(events: PoidhEvent[]): Map<string, PoidhEvent[]> {
  const m = new Map<string, PoidhEvent[]>();
  for (const e of events)
    for (const a of actorsOf(e)) {
      const list = m.get(a);
      if (list) list.push(e);
      else m.set(a, [e]);
    }
  return m;
}
