import { describe, expect, it } from 'vitest';
import { bountyLabel, bountyUrl, frontendBountyId } from '../lib/chains';
import { contractIdOf, eraOf, isFilledIn, legacyToEvents } from '../lib/legacy';
import { buildIndex, walletCore } from '../lib/stats';
import type { LegacyEvent } from '../lib/types';

const ev = (label: string, name: string, args: Record<string, string | boolean>, ts: number, chain: 'base' | 'arbitrum' = 'base'): LegacyEvent => ({
  chain, contract: '0x0', label, name, block: ts, logIndex: 0, tx: `0x${ts}`, ts, args,
});
const A = '0x00000000000000000000000000000000000000aa';
const B = '0x00000000000000000000000000000000000000bb';

describe('legacy contracts', () => {
  const legacy: LegacyEvent[] = [
    // v2: bounty 987 posted then cancelled; a win on an older v2 bounty
    ev('v2', 'BountyCreated', { id: '987', issuer: A, name: '360 flip', description: '', amount: '4400000000000000', createdAt: '1' }, 1),
    ev('v2', 'BountyCancelled', { bountyId: '987', issuer: A }, 2),
    ev('v2', 'ClaimCreated', { id: '5319', issuer: B, bountyId: '450', bountyIssuer: A, name: 'x', description: 'x', createdAt: '3' }, 3),
    ev('v2', 'ClaimAccepted', { bountyId: '450', claimId: '5319', claimIssuer: B, bountyIssuer: A, fee: '25000000000000' }, 3),
    // interim: id 0 must not collide with v3 bounty 0; votes without a round
    ev('interim', 'BountyCreated', { id: '0', issuer: A, title: 'smile', description: '', amount: '1000000000000000', createdAt: '4', isOpenBounty: true }, 4),
    ev('interim', 'VotingStarted', { bountyId: '0', claimId: '1', deadline: '9', issuerYesWeight: '1000000000000000', round: '1' }, 5),
    ev('interim', 'VoteCast', { voter: B, bountyId: '0', claimId: '1', support: true, weight: '1' }, 6),
    ev('interim', 'VotingResolved', { bountyId: '0', claimId: '1', passed: true, yes: '1000000000000001', no: '0' }, 7),
    ev('v2', 'unknown(0x12345678)', {}, 8),
  ];
  const out = legacyToEvents(legacy);

  it('moves ids into their own ranges and fills in v2 fields', () => {
    expect(out).toHaveLength(8); // unknown events dropped
    const created = out.find((e) => e.name === 'BountyCreated' && e.args.title === '360 flip')!;
    expect(created.args.id).toBe('200987');
    expect(created.args.isOpenBounty).toBe(false);
    expect(out.find((e) => e.name === 'BountyCancelled')!.args.issuerRefund).toBe('4400000000000000');
    const acc = out.find((e) => e.name === 'ClaimAccepted')!;
    expect(acc.args).toMatchObject({ bountyId: '200450', claimId: '205319', payout: '975000000000000', bountyAmount: '1000000000000000' });
    expect(out.find((e) => e.name === 'BountyCreated' && e.args.title === 'smile')!.args.id).toBe('100000');
  });

  it('gives interim votes the round of the latest VotingStarted', () => {
    expect(out.find((e) => e.name === 'VoteCast')!.args.round).toBe('1');
    expect(out.find((e) => e.name === 'VotingResolved')!.args.round).toBe('1');
  });

  it('counts legacy activity with the v3 rules', () => {
    const idx = buildIndex(out);
    const a = walletCore(A, out.filter((e) => [e.args.issuer, e.args.bountyIssuer].includes(A)), idx);
    expect(a.posted.count).toBe(2);
    const b = walletCore(B, out.filter((e) => [e.args.issuer, e.args.claimIssuer, e.args.voter].includes(B)), idx);
    expect(b.claims.won).toBe(1);
    expect(b.earned.wei).toBe('975000000000000');
    expect(b.votes.count).toBe(1);
  });

  it('links and labels each era', () => {
    expect([eraOf(5), eraOf(100003), eraOf(200987)]).toEqual(['v3', 'interim', 'v2']);
    expect(contractIdOf(200987)).toBe(987);
    expect(frontendBountyId('base', 5)).toBe(991);
    expect(frontendBountyId('base', 200450)).toBe(450); // v2 ids are their own poidh.xyz ids
    expect(frontendBountyId('base', 200987)).toBeUndefined(); // collides with the v3 offset: no page
    expect(frontendBountyId('base', 100000)).toBeUndefined(); // interim: no page
    expect(bountyUrl('base', 200450)).toBe('https://poidh.xyz/base/bounty/450');
    expect(bountyUrl('base', 100000)).toMatch(/basescan\.org\/address\/0xf3872201171a0ff0a6e789627583e8036c41baec/i);
    expect(bountyLabel('base', 100002)).toBe('interim bounty #2');
    expect(bountyLabel('base', 5)).toBe('poidh bounty #991');
  });

  it('marks only v2 events as filled in', () => {
    expect(out.filter(isFilledIn).map((e) => e.name)).toEqual(['BountyCreated', 'BountyCancelled', 'ClaimCreated', 'ClaimAccepted']);
  });
});
