/** Year-wide standout moments for /all. Pure; every highlight carries its tx receipt. */
import { bountyLabel, type ChainKey } from './chains';
import type { EventIndex } from './stats';
import type { PoidhEvent } from './types';

export interface Highlight {
  chain: ChainKey;
  bountyId: number;
  title: string;
  tx: string;
  ts: number;
  who?: string;
}

export interface Highlights {
  /** largest ClaimAccepted.payout */
  biggestPayout?: Highlight & { claimId: number; payout: string; imageUri: string };
  /** largest BountyCreated.amount (the creator's own stake) */
  biggestBounty?: Highlight & { amount: string };
  /** bounty with the most ClaimCreated */
  mostContested?: Highlight & { claims: number };
  /** bounty with the most distinct BountyJoined contributors */
  mostCrowdfunded?: Highlight & { contributors: number };
  /** shortest ClaimCreated → ClaimAccepted */
  fastestWin?: Highlight & { seconds: number };
  /** VotingResolved with the smallest yes/no margin relative to the total */
  closestVote?: Highlight & { yes: string; no: string; passed: boolean };
  /** UTC day with the most events */
  busiestDay?: { date: string; events: number };
}

const B = (s: unknown) => BigInt((s as string) ?? '0');

export function highlights(events: PoidhEvent[], idx: EventIndex): Highlights {
  const h: Highlights = {};
  const title = (chain: ChainKey, id: unknown) => String(idx.bountyCreated.get(`${chain}:${id}`)?.args.title ?? bountyLabel(chain, id as string)).trim();
  const contributors = new Map<string, Set<string>>();
  const days = new Map<string, number>();

  for (const e of events) {
    const day = new Date(e.ts * 1000).toISOString().slice(0, 10);
    days.set(day, (days.get(day) ?? 0) + 1);
    const a = e.args;
    switch (e.name) {
      case 'BountyCreated':
        if (!h.biggestBounty || B(a.amount) > B(h.biggestBounty.amount))
          h.biggestBounty = { chain: e.chain, bountyId: Number(a.id), title: String(a.title).trim(), tx: e.tx, ts: e.ts, who: String(a.issuer), amount: String(a.amount) };
        break;
      case 'BountyJoined': {
        const k = `${e.chain}:${a.bountyId}`;
        (contributors.get(k) ?? contributors.set(k, new Set()).get(k)!).add(String(a.participant));
        break;
      }
      case 'ClaimAccepted': {
        const c = idx.claimCreated.get(`${e.chain}:${a.claimId}`);
        const base = { chain: e.chain, bountyId: Number(a.bountyId), title: String(c?.args.title ?? title(e.chain, a.bountyId)).trim(), tx: e.tx, ts: e.ts, who: String(a.claimIssuer) };
        if (!h.biggestPayout || B(a.payout) > B(h.biggestPayout.payout)) h.biggestPayout = { ...base, claimId: Number(a.claimId), payout: String(a.payout), imageUri: String(c?.args.imageUri ?? '') };
        if (c && (!h.fastestWin || e.ts - c.ts < h.fastestWin.seconds)) h.fastestWin = { ...base, seconds: e.ts - c.ts };
        break;
      }
      case 'VotingResolved': {
        const yes = B(a.yes), no = B(a.no);
        const total = yes + no;
        if (total === 0n) break;
        const margin = Number(((yes > no ? yes - no : no - yes) * 1_000_000n) / total);
        const cur = h.closestVote ? Number(((B(h.closestVote.yes) > B(h.closestVote.no) ? B(h.closestVote.yes) - B(h.closestVote.no) : B(h.closestVote.no) - B(h.closestVote.yes)) * 1_000_000n) / (B(h.closestVote.yes) + B(h.closestVote.no))) : Infinity;
        if (margin < cur) h.closestVote = { chain: e.chain, bountyId: Number(a.bountyId), title: title(e.chain, a.bountyId), tx: e.tx, ts: e.ts, yes: String(a.yes), no: String(a.no), passed: Boolean(a.passed) };
        break;
      }
    }
  }

  for (const [k, n] of idx.claimsPerBounty) {
    if (h.mostContested && n <= h.mostContested.claims) continue;
    const [chain, id] = k.split(':') as [ChainKey, string];
    const created = idx.bountyCreated.get(k);
    h.mostContested = { chain, bountyId: Number(id), title: title(chain, id), tx: created?.tx ?? '', ts: created?.ts ?? 0, who: created ? String(created.args.issuer) : undefined, claims: n };
  }
  for (const [k, set] of contributors) {
    if (h.mostCrowdfunded && set.size <= h.mostCrowdfunded.contributors) continue;
    const [chain, id] = k.split(':') as [ChainKey, string];
    const created = idx.bountyCreated.get(k);
    h.mostCrowdfunded = { chain, bountyId: Number(id), title: title(chain, id), tx: created?.tx ?? '', ts: created?.ts ?? 0, who: created ? String(created.args.issuer) : undefined, contributors: set.size };
  }
  for (const [date, n] of days) if (!h.busiestDay || n > h.busiestDay.events) h.busiestDay = { date, events: n };
  return h;
}
