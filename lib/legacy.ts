/**
 * 2026 activity on the pre-v3 poidh contracts (v2 and the short-lived interim contract), turned into the same event
 * shape as v3 so the same counting rules apply to it.
 *
 * Each contract numbers its bounties and claims from 0/1, so legacy ids are moved into their own ranges to keep them
 * apart from v3 ids: interim id n becomes 100000 + n, v2 id n becomes 200000 + n. `eraOf` / `contractIdOf` undo that
 * for display and links.
 *
 * The interim contract emits exactly the v3 events. v2 differs in three places, filled in here:
 *  - BountyCreated / ClaimCreated call the title `name`;
 *  - ClaimAccepted logs the fee but not the payout: v2 takes a 2.5% fee, so pot = 40 × fee and payout = 39 × fee
 *    (checked onchain for the one 2026 v2 acceptance: pot 0.001 ETH, fee 0.000025 ETH, the contract paid out 0.001 ETH);
 *  - BountyCancelled has no issuerRefund: a v2 bounty has a single funder, so the refund is the bounty's amount.
 * The interim contract's VoteCast / VotingResolved don't log the round; it is taken from the bounty's latest
 * VotingStarted, which is what the contract votes on.
 */
import type { Args, LegacyEvent, PoidhEvent, V3EventName } from './types';

export type Era = 'v3' | 'interim' | 'v2';
export const ERA_ID_BASE = { interim: 100_000, v2: 200_000 } as const;

export const eraOf = (id: number | string): Era => (Number(id) >= ERA_ID_BASE.v2 ? 'v2' : Number(id) >= ERA_ID_BASE.interim ? 'interim' : 'v3');
/** the id as the contract itself numbers it */
export const contractIdOf = (id: number | string) => {
  const era = eraOf(id);
  return era === 'v3' ? Number(id) : Number(id) - ERA_ID_BASE[era];
};

const V3_NAMES = new Set<V3EventName>([
  'BountyCreated', 'BountyJoined', 'WithdrawFromOpenBounty', 'RefundClaimed', 'BountyCancelled', 'ClaimCreated',
  'ClaimAccepted', 'VotingStarted', 'VoteCast', 'VotingResolved', 'Withdrawal', 'WithdrawalTo',
]);
const ID_FIELDS = ['bountyId', 'claimId'] as const;

export function legacyToEvents(legacy: LegacyEvent[]): PoidhEvent[] {
  const amounts = new Map<string, string>(); // `${chain}:${label}:${bountyId}` -> amount, for v2 refunds
  for (const e of legacy) if (e.name === 'BountyCreated') amounts.set(`${e.chain}:${e.label}:${e.args.id}`, String(e.args.amount ?? '0'));

  const out: PoidhEvent[] = [];
  const round = new Map<string, string>(); // `${chain}:${label}:${bountyId}` -> current voting round
  for (const e of [...legacy].sort((x, y) => x.ts - y.ts || x.block - y.block || x.logIndex - y.logIndex)) {
    if (!V3_NAMES.has(e.name as V3EventName)) continue;
    const era = e.label === 'v2' ? 'v2' : 'interim';
    const shift = (v: string | boolean | undefined) => (v === undefined ? v : String(BigInt(String(v)) + BigInt(ERA_ID_BASE[era])));
    const a: Args = { ...e.args };
    for (const f of ID_FIELDS) if (a[f] !== undefined) a[f] = shift(a[f])!;
    if (a.id !== undefined && (e.name === 'BountyCreated' || e.name === 'ClaimCreated')) a.id = shift(a.id)!;
    const rk = `${e.chain}:${e.label}:${e.args.bountyId}`;
    if (e.name === 'VotingStarted' && a.round !== undefined) round.set(rk, String(a.round));
    if ((e.name === 'VoteCast' || e.name === 'VotingResolved') && a.round === undefined && round.has(rk)) a.round = round.get(rk)!;
    if (era === 'v2') {
      if (a.title === undefined && a.name !== undefined) a.title = a.name;
      if (e.name === 'BountyCreated' && a.isOpenBounty === undefined) a.isOpenBounty = false;
      if (e.name === 'ClaimAccepted' && a.payout === undefined) {
        const fee = BigInt(String(a.fee ?? '0'));
        a.payout = (fee * 39n).toString();
        a.bountyAmount = (fee * 40n).toString();
      }
      if (e.name === 'BountyCancelled' && a.issuerRefund === undefined) a.issuerRefund = amounts.get(`${e.chain}:${e.label}:${e.args.bountyId}`) ?? '0';
    }
    out.push({ chain: e.chain, name: e.name as V3EventName, block: e.block, logIndex: e.logIndex, tx: e.tx, ts: e.ts, args: a });
  }
  return out;
}

/** v3 and interim run the same contract code; v2 fields are partly filled in above, so behaviour checks skip them */
export const isFilledIn = (e: PoidhEvent) => ['bountyId', 'id'].some((f) => e.args[f] !== undefined && eraOf(String(e.args[f])) === 'v2');
