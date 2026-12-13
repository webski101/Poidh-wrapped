import { describe, expect, it } from 'vitest';
import { highlights } from '../lib/highlights';
import { buildIndex } from '../lib/stats';
import { accept, ALICE, BOB, bounty, CAROL, claim, DAVE, ETH, join, resolve, T0 } from './fixtures';

describe('global highlights', () => {
  const events = [
    bounty(1, ALICE, ETH(0.1), true, 'small'),
    bounty(2, BOB, ETH(1), true, 'big one '),
    join(1, CAROL, ETH(0.01), ETH(0.11)),
    join(1, DAVE, ETH(0.01), ETH(0.12)),
    join(2, CAROL, ETH(0.5), ETH(1.5)),
    claim(10, CAROL, 1, ALICE, 'c10', { ts: T0 + 1000 }),
    claim(11, DAVE, 1, ALICE, 'c11', { ts: T0 + 1100 }),
    claim(12, DAVE, 2, BOB, 'c12', { ts: T0 + 1200 }),
    accept(1, 10, CAROL, ALICE, ETH(0.12), { ts: T0 + 1300 }),
    accept(2, 12, DAVE, BOB, ETH(1.5), { ts: T0 + 90000 }),
    resolve(1, 10, true, ETH(0.11), ETH(0.01)),
    resolve(2, 12, true, ETH(1), ETH(0.5)),
  ];
  const h = highlights(events, buildIndex(events));

  it('biggest payout is the largest ClaimAccepted.payout, after the fee', () => {
    expect(h.biggestPayout).toMatchObject({ bountyId: 2, claimId: 12, who: DAVE, payout: (ETH(1.5) - (ETH(1.5) * 25n) / 1000n).toString() });
  });
  it('biggest bounty is by the creator stake, titles trimmed', () => {
    expect(h.biggestBounty).toMatchObject({ bountyId: 2, amount: ETH(1).toString(), title: 'big one' });
  });
  it('most contested counts claims; most crowdfunded counts distinct contributors', () => {
    expect(h.mostContested).toMatchObject({ bountyId: 1, claims: 2 });
    expect(h.mostCrowdfunded).toMatchObject({ bountyId: 1, contributors: 2 });
  });
  it('fastest win is ClaimAccepted.ts − ClaimCreated.ts', () => {
    expect(h.fastestWin).toMatchObject({ bountyId: 1, seconds: 300 });
  });
  it('closest vote has the smallest margin relative to the total', () => {
    expect(h.closestVote).toMatchObject({ bountyId: 2 });
  });
});
