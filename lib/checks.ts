/**
 * Contract behaviour the counting rules rely on, re-checked against every event on every snapshot and shown on /method.
 * Each check reports [events that fit, events checked] so a reader can see nothing was assumed.
 */
import type { PoidhEvent } from './types';

export type Fit = { ok: number; of: number };
export interface RuleChecks {
  /** creating a bounty emits no BountyJoined; no creator ever joins their own bounty */
  creatorNeverJoinsOwnBounty: Fit;
  /** pot after a join = pot before + join amount (pot starts at BountyCreated.amount, withdrawals lower it) */
  joinBalanceModel: Fit;
  /** ClaimAccepted: payout + fee = bountyAmount = the whole pot */
  payoutPlusFeeIsPot: Fit;
  /** fee = 2.5% of the pot */
  feeIs2_5Percent: Fit;
  /** BountyCancelled.issuerRefund = the creator's own BountyCreated.amount (contributors use RefundClaimed) */
  issuerRefundIsOwnStake: Fit;
  /** VotingResolved: yes = issuerYesWeight + Σ YES weights, no = Σ NO weights, passed = yes > no */
  voteRule: Fit;
  /** resolutions with yes = no (none means the tie case never came up) */
  voteTies: number;
}

const B = (x: unknown) => BigInt((x as string) ?? '0');

export function ruleChecks(events: PoidhEvent[]): RuleChecks {
  const f = (): Fit => ({ ok: 0, of: 0 });
  const c: RuleChecks = { creatorNeverJoinsOwnBounty: f(), joinBalanceModel: f(), payoutPlusFeeIsPot: f(), feeIs2_5Percent: f(), issuerRefundIsOwnStake: f(), voteRule: f(), voteTies: 0 };
  const tick = (fit: Fit, ok: boolean) => {
    fit.of++;
    if (ok) fit.ok++;
  };
  const created = new Map<string, PoidhEvent>();
  const pot = new Map<string, bigint>();
  const starts = new Map<string, PoidhEvent>();
  const votes = new Map<string, { yes: bigint; no: bigint }>();

  for (const e of events) {
    const a = e.args;
    const bk = `${e.chain}:${a.bountyId ?? a.id}`;
    switch (e.name) {
      case 'BountyCreated':
        created.set(bk, e);
        pot.set(bk, B(a.amount));
        break;
      case 'BountyJoined':
        tick(c.creatorNeverJoinsOwnBounty, created.get(bk)?.args.issuer !== a.participant);
        tick(c.joinBalanceModel, (pot.get(bk) ?? 0n) + B(a.amount) === B(a.latestBountyBalance));
        pot.set(bk, B(a.latestBountyBalance));
        break;
      case 'WithdrawFromOpenBounty':
        pot.set(bk, B(a.latestBountyAmount));
        break;
      case 'ClaimAccepted':
        tick(c.payoutPlusFeeIsPot, B(a.payout) + B(a.fee) === B(a.bountyAmount) && pot.get(bk) === B(a.bountyAmount));
        tick(c.feeIs2_5Percent, B(a.fee) === (B(a.bountyAmount) * 25n) / 1000n);
        break;
      case 'BountyCancelled':
        tick(c.issuerRefundIsOwnStake, B(a.issuerRefund) === B(created.get(bk)?.args.amount));
        break;
      case 'VotingStarted':
        starts.set(`${bk}:${a.round}`, e);
        votes.set(`${bk}:${a.round}`, { yes: 0n, no: 0n });
        break;
      case 'VoteCast': {
        const v = votes.get(`${bk}:${a.round}`) ?? { yes: 0n, no: 0n };
        if (a.support) v.yes += B(a.weight);
        else v.no += B(a.weight);
        votes.set(`${bk}:${a.round}`, v);
        break;
      }
      case 'VotingResolved': {
        const k = `${bk}:${a.round}`;
        const s = starts.get(k);
        const v = votes.get(k) ?? { yes: 0n, no: 0n };
        const yes = B(a.yes), no = B(a.no);
        tick(c.voteRule, !!s && yes === B(s.args.issuerYesWeight) + v.yes && no === v.no && Boolean(a.passed) === yes > no);
        if (yes === no) c.voteTies++;
        break;
      }
    }
  }
  return c;
}
