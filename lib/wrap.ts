/**
 * Everything on a wrap beyond the core counts: standout moments, the month heatmap, percentiles and the archetype.
 * Pure functions; the thresholds here are quoted on /method.
 */
import { bountyLabel, type ChainKey } from './chains';
import { buildIndex, walletCore, type EventIndex, type WalletCore } from './stats';
import type { PoidhEvent } from './types';
import { contractIdOf } from './legacy';

export interface Moment {
  chain: ChainKey;
  bountyId: number;
  claimId?: number;
  title: string;
  ts: number;
  tx: string;
  /** a second receipt, e.g. the accept tx for "fastest claim-to-accept" */
  tx2?: string;
}

export interface Standouts {
  /** won claim with the shortest time from ClaimCreated to ClaimAccepted */
  fastestWin?: Moment & { seconds: number };
  /** a vote that flipped the result (largest pot if several) */
  decidingVote?: Moment & { support: boolean; weight: string; yes: string; no: string; passed: boolean };
  /** bounty with the most claims among those the wallet posted, funded or claimed on */
  mostContested?: Moment & { claims: number; role: 'posted' | 'funded' | 'claimed' };
  /** earliest ClaimCreated by the wallet in 2026 */
  firstClaim?: Moment;
  /** largest ClaimAccepted.payout */
  biggestWin?: Moment & { payout: string; fee: string; imageUri: string };
}

export interface MonthCell {
  posted: number;
  funded: number;
  claims: number;
  wins: number;
  votes: number;
  total: number;
}

export type ArchetypeKey = 'degen' | 'juror' | 'hunter' | 'patron';
export const ARCHETYPES: Record<ArchetypeKey, { name: string; emoji: string; tagline: string }> = {
  degen: { name: 'Degen-of-all-trades', emoji: '🎲', tagline: 'posts, funds, hunts and votes. does it all.' },
  juror: { name: 'Juror', emoji: '⚖️', tagline: 'the community’s judge. your votes decide who gets paid.' },
  hunter: { name: 'Hunter', emoji: '📸', tagline: 'pics or it didn’t happen, and you brought the pics.' },
  patron: { name: 'Patron', emoji: '💰', tagline: 'you put up the eth that makes poidh go.' },
};

export const PERCENTILE_METRICS = ['earned', 'posted', 'claims', 'funded', 'votes'] as const;
export type PercentileMetric = (typeof PERCENTILE_METRICS)[number];

export interface Wrap extends WalletCore {
  standouts: Standouts;
  months: MonthCell[];
  archetype: { key: ArchetypeKey; reason: string };
  /** "top X%" per metric, null when the wallet's value is 0 */
  percentiles: Record<PercentileMetric, number | null>;
  /** number of 2026 wallets the percentiles are computed against */
  population: number;
}

const big = (s: unknown) => BigInt((s as string) ?? '0');
const titleOf = (idx: EventIndex, chain: ChainKey, bountyId: number | string) => String(idx.bountyCreated.get(`${chain}:${bountyId}`)?.args.title ?? bountyLabel(chain, bountyId)).trim();

export function standouts(core: WalletCore, myEvents: PoidhEvent[], idx: EventIndex): Standouts {
  const out: Standouts = {};
  const me = core.address;

  // Fastest claim-to-accept and biggest win, over the wallet's won claims.
  for (const e of myEvents) {
    if (e.name !== 'ClaimAccepted' || e.args.claimIssuer !== me) continue;
    const created = idx.claimCreated.get(`${e.chain}:${e.args.claimId}`);
    const bountyId = Number(e.args.bountyId);
    const claimId = Number(e.args.claimId);
    const title = String(created?.args.title ?? titleOf(idx, e.chain, bountyId)).trim();
    if (created) {
      const seconds = e.ts - created.ts;
      if (!out.fastestWin || seconds < out.fastestWin.seconds)
        out.fastestWin = { chain: e.chain, bountyId, claimId, title, ts: e.ts, tx: created.tx, tx2: e.tx, seconds };
    }
    if (!out.biggestWin || big(e.args.payout) > big(out.biggestWin.payout))
      out.biggestWin = { chain: e.chain, bountyId, claimId, title, ts: e.ts, tx: e.tx, payout: String(e.args.payout), fee: String(e.args.fee), imageUri: String(created?.args.imageUri ?? '') };
  }

  // The vote that decided a bounty: decisive votes, largest total weight first.
  let bestPot = -1n;
  for (const v of core.votes.receipts) {
    if (!v.decisive) continue;
    const res = idx.resolved.get(`${v.chain}:${v.bountyId}:${v.round}`)!;
    const pot = big(res.args.yes) + big(res.args.no);
    if (pot > bestPot) {
      bestPot = pot;
      out.decidingVote = {
        chain: v.chain, bountyId: v.bountyId!, claimId: v.claimId, title: titleOf(idx, v.chain, v.bountyId!), ts: v.ts, tx: v.tx, tx2: res.tx,
        support: v.support, weight: v.weight, yes: String(res.args.yes), no: String(res.args.no), passed: Boolean(res.args.passed),
      };
    }
  }

  // Most contested bounty the wallet was in.
  const roles = new Map<string, { role: 'posted' | 'funded' | 'claimed'; tx: string; ts: number }>();
  for (const r of core.posted.receipts) roles.set(`${r.chain}:${r.bountyId}`, { role: 'posted', tx: r.tx, ts: r.ts });
  for (const r of core.funded.receipts) if (!roles.has(`${r.chain}:${r.bountyId}`)) roles.set(`${r.chain}:${r.bountyId}`, { role: 'funded', tx: r.tx, ts: r.ts });
  for (const r of core.claims.submittedReceipts) if (!roles.has(`${r.chain}:${r.bountyId}`)) roles.set(`${r.chain}:${r.bountyId}`, { role: 'claimed', tx: r.tx, ts: r.ts });
  for (const [k, info] of roles) {
    const claims = idx.claimsPerBounty.get(k) ?? 0;
    if (claims === 0) continue;
    if (!out.mostContested || claims > out.mostContested.claims || (claims === out.mostContested.claims && info.ts < out.mostContested.ts)) {
      const [chain, id] = k.split(':') as [ChainKey, string];
      out.mostContested = { chain, bountyId: Number(id), title: titleOf(idx, chain, id), ts: info.ts, tx: info.tx, claims, role: info.role };
    }
  }

  // First claim of the year.
  const first = core.claims.submittedReceipts.reduce<(typeof core.claims.submittedReceipts)[number] | undefined>((a, r) => (!a || r.ts < a.ts ? r : a), undefined);
  if (first) out.firstClaim = { chain: first.chain, bountyId: first.bountyId!, claimId: first.claimId, title: String(idx.claimCreated.get(`${first.chain}:${first.claimId}`)?.args.title ?? `claim #${contractIdOf(first.claimId ?? 0)}`).trim(), ts: first.ts, tx: first.tx };

  return out;
}

export function months(core: WalletCore): MonthCell[] {
  const cells: MonthCell[] = Array.from({ length: 12 }, () => ({ posted: 0, funded: 0, claims: 0, wins: 0, votes: 0, total: 0 }));
  const add = (ts: number, k: keyof Omit<MonthCell, 'total'>) => {
    const m = new Date(ts * 1000).getUTCMonth();
    cells[m][k]++;
    cells[m].total++;
  };
  core.posted.receipts.forEach((r) => add(r.ts, 'posted'));
  core.funded.receipts.forEach((r) => add(r.ts, 'funded'));
  core.claims.submittedReceipts.forEach((r) => add(r.ts, 'claims'));
  core.claims.wonReceipts.forEach((r) => add(r.ts, 'wins'));
  core.votes.receipts.forEach((r) => add(r.ts, 'votes'));
  return cells;
}

/**
 * Archetype rules, checked in order (quoted on /method):
 *  1. Degen-of-all-trades: active in at least 3 of the 4 roles: posted, funded, claimed, voted.
 *  2. Juror: at least 3 votes, and votes ≥ posts + funds and votes ≥ claims.
 *  3. Hunter: claims submitted > posts + funds.
 *  4. Patron: everyone else.
 */
export function archetype(core: WalletCore): { key: ArchetypeKey; reason: string } {
  const posted = core.posted.count;
  const funded = core.funded.count;
  const claims = core.claims.submitted;
  const votes = core.votes.count;
  const roles = [posted > 0, funded > 0, claims > 0, votes > 0].filter(Boolean).length;
  if (roles >= 3) return { key: 'degen', reason: `active in ${roles} of 4 roles (post, fund, claim, vote)` };
  if (votes >= 3 && votes >= posted + funded && votes >= claims) return { key: 'juror', reason: `${votes} votes, more than posts + funds (${posted + funded}) and claims (${claims})` };
  if (claims > posted + funded) return { key: 'hunter', reason: `${claims} claims vs ${posted + funded} bounties posted or funded` };
  return { key: 'patron', reason: `${posted + funded} bounties posted or funded vs ${claims} claims` };
}

export function metricValue(core: WalletCore, m: PercentileMetric): bigint {
  switch (m) {
    case 'earned':
      return big(core.earned.wei);
    case 'posted':
      return BigInt(core.posted.count);
    case 'claims':
      return BigInt(core.claims.submitted);
    case 'funded':
      return big(core.funded.wei);
    case 'votes':
      return BigInt(core.votes.count);
  }
}

/**
 * "Top X%": X = ceil(100 × (wallets with a strictly higher value + 1) / all 2026 wallets). Ties share the best rank.
 * A value of 0 gets no badge (null). `sortedDesc` is every wallet's value for the metric, largest first.
 */
export function topPercent(value: bigint, sortedDesc: bigint[]): number | null {
  if (value <= 0n || sortedDesc.length === 0) return null;
  let lo = 0;
  let hi = sortedDesc.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sortedDesc[mid] > value) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(1, Math.ceil((100 * (lo + 1)) / sortedDesc.length));
}

export function percentileTables(cores: WalletCore[]): Record<PercentileMetric, bigint[]> {
  return Object.fromEntries(
    PERCENTILE_METRICS.map((m) => [m, cores.map((c) => metricValue(c, m)).sort((a, b) => (a > b ? -1 : a < b ? 1 : 0))]),
  ) as Record<PercentileMetric, bigint[]>;
}

export function buildWrap(core: WalletCore, myEvents: PoidhEvent[], idx: EventIndex, tables: Record<PercentileMetric, bigint[]>, population: number): Wrap {
  return {
    ...core,
    standouts: standouts(core, myEvents, idx),
    months: months(core),
    archetype: archetype(core),
    percentiles: Object.fromEntries(PERCENTILE_METRICS.map((m) => [m, topPercent(metricValue(core, m), tables[m])])) as Wrap['percentiles'],
    population,
  };
}

/** Convenience for tests: full wrap for one wallet given all events. */
export function wrapFor(address: string, events: PoidhEvent[], allWallets: string[]): Wrap {
  const idx = buildIndex(events);
  const cores = allWallets.map((a) => walletCore(a, events, idx));
  const core = cores.find((c) => c.address === address.toLowerCase()) ?? walletCore(address, events, idx);
  return buildWrap(core, events, idx, percentileTables(cores), cores.length);
}
