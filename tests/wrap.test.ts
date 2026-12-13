import { describe, expect, it } from 'vitest';
import { buildIndex, walletCore } from '../lib/stats';
import { archetype, months, standouts, topPercent, wrapFor } from '../lib/wrap';
import { accept, ALICE, BOB, bounty, CAROL, claim, DAVE, ETH, join, resolve, T0, vote, voteStart } from './fixtures';

const day = 86400;

describe('standout moments', () => {
  const events = [
    bounty(1, ALICE, ETH(0.1), true, 'touch grass', { ts: T0 }),
    bounty(2, CAROL, ETH(0.5), true, 'big one', { ts: T0 + 1 }),
    claim(10, BOB, 1, ALICE, 'grass pic', { ts: T0 + day }),
    claim(11, BOB, 2, CAROL, 'big pic', { ts: T0 + 2 * day }),
    claim(12, DAVE, 2, CAROL, 'rival pic', { ts: T0 + 2 * day + 5 }),
    claim(13, ALICE, 2, CAROL, 'third pic', { ts: T0 + 2 * day + 9 }),
    accept(1, 10, BOB, ALICE, ETH(0.1), { ts: T0 + day + 3600 }), // 1h after claim
    accept(2, 11, BOB, CAROL, ETH(0.5), { ts: T0 + 5 * day }), // 3 days after claim
  ];
  const idx = buildIndex(events);
  const bob = walletCore(BOB, events, idx);
  const s = standouts(bob, events, idx);

  it('fastest claim-to-accept = ClaimAccepted time − ClaimCreated time, over claims you won', () => {
    expect(s.fastestWin?.seconds).toBe(3600);
    expect(s.fastestWin?.title).toBe('grass pic');
    expect(s.fastestWin?.tx2).toBe(events[6].tx);
  });
  it('biggest win = largest payout, with the claim’s imageUri for the proof image', () => {
    expect(s.biggestWin?.claimId).toBe(11);
    expect(s.biggestWin?.payout).toBe((ETH(0.5) - ETH(0.0125)).toString());
    expect(s.biggestWin?.imageUri).toBe('ipfs://x');
  });
  it('most contested = bounty with the most claims among those you posted, funded or claimed on', () => {
    expect(s.mostContested?.bountyId).toBe(2);
    expect(s.mostContested?.claims).toBe(3);
    expect(s.mostContested?.role).toBe('claimed');
  });
  it('first claim of the year = your earliest ClaimCreated', () => {
    expect(s.firstClaim?.claimId).toBe(10);
    expect(s.firstClaim?.title).toBe('grass pic');
  });
  it('a poster sees the bounty they posted as their most contested', () => {
    const carol = walletCore(CAROL, events, idx);
    expect(standouts(carol, events, idx).mostContested).toMatchObject({ bountyId: 2, role: 'posted', claims: 3 });
  });
  it('the vote that decided a bounty: a decisive vote, largest pot first', () => {
    const ev2 = [
      voteStart(5, 1, ETH(0.01)),
      vote(BOB, 5, 1, true, ETH(0.02)),
      vote(DAVE, 5, 1, false, ETH(0.025)),
      resolve(5, 1, true, ETH(0.03), ETH(0.025)), // without BOB: 0.01 vs 0.025 → fails → decisive
      voteStart(6, 2, ETH(0.5)),
      vote(BOB, 6, 2, true, ETH(0.01)),
      resolve(6, 2, true, ETH(0.51), 0n), // not decisive
    ];
    const i2 = buildIndex(ev2);
    const sv = standouts(walletCore(BOB, ev2, i2), ev2, i2);
    expect(sv.decidingVote).toMatchObject({ bountyId: 5, support: true, passed: true });
  });
  it('wallets with no claims have no claim moments', () => {
    expect(standouts(walletCore(CAROL, events, idx), events, idx).firstClaim).toBeUndefined();
  });
});

describe('month heatmap uses real event timestamps (UTC months)', () => {
  it('puts each action in its month', () => {
    const jan = Date.UTC(2026, 0, 31, 23, 59) / 1000;
    const feb = Date.UTC(2026, 1, 1, 0, 1) / 1000;
    const dec = Date.UTC(2026, 11, 31, 23, 59, 59) / 1000;
    const events = [bounty(1, ALICE, ETH(0.01), true, 'a', { ts: jan }), claim(1, BOB, 1, ALICE, 'c', { ts: feb }), bounty(2, ALICE, ETH(0.01), true, 'b', { ts: dec })];
    const m = months(walletCore(ALICE, events));
    expect(m[0]).toMatchObject({ posted: 1, total: 1 });
    expect(m[1].total).toBe(0);
    expect(m[11]).toMatchObject({ posted: 1, total: 1 });
    expect(months(walletCore(BOB, events))[1]).toMatchObject({ claims: 1, total: 1 });
  });
});

describe('archetype rules (checked in order)', () => {
  const core = (posted: number, funded: number, claims: number, votes: number) => {
    const w = walletCore(DAVE, []);
    return { ...w, posted: { ...w.posted, count: posted }, funded: { ...w.funded, count: funded }, claims: { ...w.claims, submitted: claims }, votes: { ...w.votes, count: votes } };
  };
  it('Degen-of-all-trades: active in ≥ 3 of 4 roles', () => {
    expect(archetype(core(1, 1, 1, 0)).key).toBe('degen');
    expect(archetype(core(0, 2, 5, 9)).key).toBe('degen');
  });
  it('Juror: ≥ 3 votes and votes ≥ posts + funds and votes ≥ claims', () => {
    expect(archetype(core(0, 3, 0, 3)).key).toBe('juror');
    expect(archetype(core(0, 4, 0, 3)).key).toBe('patron');
    expect(archetype(core(0, 2, 0, 2)).key).toBe('patron'); // fewer than 3 votes
  });
  it('Hunter: claims > posts + funds', () => {
    expect(archetype(core(0, 0, 4, 0)).key).toBe('hunter');
    expect(archetype(core(2, 0, 2, 0)).key).toBe('patron'); // tie goes to Patron
  });
  it('Patron: everyone else', () => {
    expect(archetype(core(5, 0, 0, 0)).key).toBe('patron');
  });
});

describe('rank percentiles: top X% against all 2026 wallets', () => {
  const tbl = [100n, 50n, 50n, 10n, 0n, 0n, 0n, 0n, 0n, 0n];
  it('X = ceil(100 × (wallets strictly above + 1) / wallets)', () => {
    expect(topPercent(100n, tbl)).toBe(10);
    expect(topPercent(50n, tbl)).toBe(20); // ties share the best rank
    expect(topPercent(10n, tbl)).toBe(40);
  });
  it('no badge for 0', () => {
    expect(topPercent(0n, tbl)).toBeNull();
  });
  it('never shows top 0%', () => {
    expect(topPercent(5n, [5n, ...Array(999).fill(0n)])).toBe(1);
  });
  it('is wired into the wrap', () => {
    const events = [bounty(1, ALICE, ETH(0.1)), claim(1, BOB, 1, ALICE), accept(1, 1, BOB, ALICE, ETH(0.1)), join(1, CAROL, ETH(0.01), ETH(0.11))];
    const w = wrapFor(BOB, events, [ALICE, BOB, CAROL]);
    expect(w.population).toBe(3);
    expect(w.percentiles.earned).toBe(34);
    expect(w.percentiles.posted).toBeNull();
    expect(w.archetype.key).toBe('hunter');
  });
});
