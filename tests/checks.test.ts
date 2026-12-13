import { describe, expect, it } from 'vitest';
import { ruleChecks } from '../lib/checks';
import { accept as acc2, bounty as bo2, cancel as ca2, join as jo2, resolve as re2, vote as vo2, voteStart as vs2, ALICE as A2, BOB as B2, CAROL as C2, ETH as E2 } from './fixtures';

describe('contract rule checks (/method)', () => {
  it('passes on well-formed events and counts what it checked', () => {
    const evs = [bo2(1, A2, E2(1)), jo2(1, B2, E2(0.5), E2(1.5)), vs2(1, 7, E2(1)), vo2(C2, 1, 7, false, E2(0.5)), re2(1, 7, true, E2(1), E2(0.5)), acc2(1, 7, C2, A2, E2(1.5)), bo2(2, B2, E2(0.2)), ca2(2, B2, E2(0.2))];
    const c = ruleChecks(evs);
    expect(c.creatorNeverJoinsOwnBounty).toEqual({ ok: 1, of: 1 });
    expect(c.joinBalanceModel).toEqual({ ok: 1, of: 1 });
    expect(c.payoutPlusFeeIsPot).toEqual({ ok: 1, of: 1 });
    expect(c.feeIs2_5Percent).toEqual({ ok: 1, of: 1 });
    expect(c.issuerRefundIsOwnStake).toEqual({ ok: 1, of: 1 });
    expect(c.voteRule).toEqual({ ok: 1, of: 1 });
  });
  it('flags a creator joining their own bounty and a vote that breaks the rule', () => {
    const c = ruleChecks([bo2(1, A2, E2(1)), jo2(1, A2, E2(0.1), E2(1.1)), vs2(1, 7, E2(1)), re2(1, 7, false, E2(1), 0n)]);
    expect(c.creatorNeverJoinsOwnBounty).toEqual({ ok: 0, of: 1 });
    expect(c.voteRule).toEqual({ ok: 0, of: 1 });
  });
});
