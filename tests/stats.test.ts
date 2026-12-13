import { describe, expect, it } from 'vitest';
import { decidingVote, groupByActor, walletCore } from '../lib/stats';
import { accept, ALICE, BOB, bounty, cancel, CAROL, claim, DAVE, ETH, join, refund, resolve, vote, voteStart, withdrawal, withdrawOpen } from './fixtures';

describe('Posted = BountyCreated where issuer = wallet', () => {
  it('counts every bounty the wallet created, on every chain, with receipts', () => {
    const events = [bounty(1, ALICE, ETH(0.01)), bounty(2, ALICE, ETH(0.02), false, 'solo', { chain: 'arbitrum' }), bounty(3, BOB, ETH(1))];
    const w = walletCore(ALICE, events);
    expect(w.posted.count).toBe(2);
    expect(w.posted.wei).toBe(ETH(0.03).toString());
    expect(w.posted.receipts.map((r) => r.tx)).toEqual([events[0].tx, events[1].tx]);
    expect(w.chains.sort()).toEqual(['arbitrum', 'base']);
  });
});

describe('Funded = BountyJoined where participant = wallet (exclude bounties they created themselves)', () => {
  it('counts distinct bounties joined, and leaves out joins to the wallet’s own bounty', () => {
    const events = [
      bounty(1, ALICE, ETH(0.01)),
      bounty(2, BOB, ETH(0.01)),
      join(1, BOB, ETH(0.005), ETH(0.015)),
      join(2, BOB, ETH(0.002), ETH(0.012)), // own bounty: not "funded"
    ];
    const w = walletCore(BOB, events);
    expect(w.funded.count).toBe(1);
    expect(w.funded.wei).toBe(ETH(0.005).toString());
    expect(w.funded.receipts).toHaveLength(1);
    expect(w.funded.receipts[0].bountyId).toBe(1);
  });
  it('a bounty on another chain with the same contract id is a different bounty', () => {
    const events = [bounty(1, ALICE, ETH(0.01)), bounty(1, BOB, ETH(0.01), true, 'b', { chain: 'mainnet' }), join(1, BOB, ETH(0.001), ETH(0.011))];
    // BOB owns mainnet #1, but joined base #1 (ALICE's)
    expect(walletCore(BOB, events).funded.count).toBe(1);
  });
});

describe('ETH contributed (net) = joined amount + own bounty amounts − WithdrawFromOpenBounty − RefundClaimed − issuerRefund', () => {
  it('applies every term', () => {
    const events = [
      bounty(1, ALICE, ETH(0.1)), // + 0.1 own
      bounty(2, BOB, ETH(0.05)),
      join(2, ALICE, ETH(0.03), ETH(0.08)), // + 0.03
      withdrawOpen(2, ALICE, ETH(0.01)), // − 0.01
      bounty(3, CAROL, ETH(0.05)),
      join(3, ALICE, ETH(0.02), ETH(0.07)), // + 0.02
      cancel(3, CAROL, ETH(0.05)),
      refund(3, ALICE, ETH(0.02)), // − 0.02
      cancel(1, ALICE, ETH(0.1)), // − 0.1
    ];
    const w = walletCore(ALICE, events);
    expect(w.netContributed.joinedWei).toBe(ETH(0.05).toString());
    expect(w.netContributed.ownBountyWei).toBe(ETH(0.1).toString());
    expect(w.netContributed.withdrawnWei).toBe(ETH(0.01).toString());
    expect(w.netContributed.refundedWei).toBe(ETH(0.02).toString());
    expect(w.netContributed.issuerRefundWei).toBe(ETH(0.1).toString());
    expect(w.netContributed.wei).toBe(ETH(0.02).toString());
    expect(w.netContributed.receipts).toHaveLength(6);
  });
});

describe('Claims submitted / won', () => {
  const events = [
    bounty(1, ALICE, ETH(0.1)),
    claim(1, BOB, 1, ALICE),
    claim(2, BOB, 1, ALICE),
    claim(3, CAROL, 1, ALICE),
    accept(1, 2, BOB, ALICE, ETH(0.1)),
  ];
  it('Claims submitted = ClaimCreated where issuer = wallet', () => {
    expect(walletCore(BOB, events).claims.submitted).toBe(2);
    expect(walletCore(CAROL, events).claims.submitted).toBe(1);
  });
  it('Claims won = ClaimAccepted where claimIssuer = wallet; win rate = won / submitted', () => {
    const w = walletCore(BOB, events);
    expect(w.claims.won).toBe(1);
    expect(w.claims.winRate).toBe(0.5);
    expect(w.claims.wonReceipts[0].label).toContain('claim 2');
    expect(walletCore(CAROL, events).claims.winRate).toBe(0);
    expect(walletCore(DAVE, events).claims.winRate).toBeNull();
  });
});

describe('ETH earned = sum of ClaimAccepted.payout (after the fee); fee shown separately', () => {
  it('sums payouts and fees', () => {
    const events = [accept(1, 1, BOB, ALICE, ETH(0.1)), accept(2, 5, BOB, CAROL, ETH(0.04), { chain: 'arbitrum' })];
    const w = walletCore(BOB, events);
    expect(w.earned.wei).toBe((ETH(0.1) - ETH(0.0025) + ETH(0.04) - ETH(0.001)).toString());
    expect(w.earned.feeWei).toBe((ETH(0.0025) + ETH(0.001)).toString());
  });
  it('does not credit the bounty issuer', () => {
    expect(walletCore(ALICE, [accept(1, 1, BOB, ALICE, ETH(0.1))]).earned.wei).toBe('0');
  });
  it('cash-outs (Withdrawal) are receipts only and never count as earned', () => {
    const w = walletCore(BOB, [accept(1, 1, BOB, ALICE, ETH(0.1)), withdrawal(BOB, ETH(0.0975))]);
    expect(w.earned.wei).toBe(ETH(0.0975).toString());
    expect(w.cashedOut.wei).toBe(ETH(0.0975).toString());
  });
});

describe('Votes = VoteCast where voter = wallet, with weight and whether it matched the final result', () => {
  it('marks matched / not matched / pending', () => {
    const events = [
      voteStart(1, 1, ETH(0.01)),
      vote(BOB, 1, 1, true, ETH(0.02)),
      vote(CAROL, 1, 1, false, ETH(0.005)),
      resolve(1, 1, true, ETH(0.03), ETH(0.005)),
      voteStart(2, 4, ETH(0.01)),
      vote(BOB, 2, 4, false, ETH(0.001)),
    ];
    const bob = walletCore(BOB, events);
    expect(bob.votes.count).toBe(2);
    expect(bob.votes.receipts.map((v) => v.outcome)).toEqual(['matched', 'pending']);
    expect(bob.votes.receipts[0].weight).toBe(ETH(0.02).toString());
    expect(walletCore(CAROL, events).votes.receipts[0].outcome).toBe('not_matched');
  });
  it('matches the vote to the result of the same round only', () => {
    const events = [vote(BOB, 1, 1, false, ETH(0.05), 1), resolve(1, 1, false, ETH(0.01), ETH(0.05), 1), vote(BOB, 1, 2, false, ETH(0.05), 2), resolve(1, 2, true, ETH(0.1), ETH(0.05), 2)];
    expect(walletCore(BOB, events).votes.receipts.map((v) => v.outcome)).toEqual(['matched', 'not_matched']);
  });
});

describe('decidingVote: contract rule yes = issuer weight + YES votes, no = NO votes, passed = yes > no', () => {
  it('a YES vote is decisive when the bounty would not have passed without it', () => {
    expect(decidingVote(true, ETH(0.02), ETH(0.03), ETH(0.015), true)).toBe(true); // 0.01 > 0.015? no → flips
    expect(decidingVote(true, ETH(0.001), ETH(0.03), ETH(0.015), true)).toBe(false);
  });
  it('without YES weight a tie fails, so removing a YES vote that leaves a tie is decisive', () => {
    expect(decidingVote(true, ETH(0.01), ETH(0.02), ETH(0.01), true)).toBe(true);
  });
  it('a NO vote is decisive when the bounty would have passed without it', () => {
    expect(decidingVote(false, ETH(0.02), ETH(0.01), ETH(0.025), false)).toBe(true);
    expect(decidingVote(false, ETH(0.002), ETH(0.01), ETH(0.025), false)).toBe(false);
  });
  it('a vote on the losing side is never decisive', () => {
    expect(decidingVote(false, ETH(1), ETH(2), ETH(1), true)).toBe(false);
  });
  it('is reported on the wallet’s vote receipts', () => {
    const events = [vote(BOB, 1, 1, true, ETH(0.02)), resolve(1, 1, true, ETH(0.03), ETH(0.015))];
    expect(walletCore(BOB, events).votes.decisive).toBe(1);
  });
});

describe('groupByActor', () => {
  it('assigns each event to the wallets that acted in it, not to bounty issuers named in others’ events', () => {
    const events = [bounty(1, ALICE, ETH(0.1)), claim(1, BOB, 1, ALICE), accept(1, 1, BOB, ALICE, ETH(0.1))];
    const g = groupByActor(events);
    expect(g.get(ALICE)).toHaveLength(1);
    expect(g.get(BOB)).toHaveLength(2);
  });
});
