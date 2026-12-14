import 'server-only';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { Receipt, VoteReceipt } from './stats';
import type { Wrap } from './wrap';

const DATA = path.join(process.cwd(), 'data');

export type Media = { url: string | null; type: 'image' | 'video' | 'none' } | null;
export type StoredWrap = Wrap & { standouts: Wrap['standouts'] & { biggestWin?: NonNullable<Wrap['standouts']['biggestWin']> & { media: Media } } };

/** Stats a receipts drawer can show. */
export const RECEIPT_KEYS = ['posted', 'funded', 'net', 'claims', 'won', 'earned', 'votes', 'cashedOut'] as const;
export type ReceiptKey = (typeof RECEIPT_KEYS)[number];

/** The wrap without its receipt lists: what the slides and OG images need. Receipts load on demand. */
export type WrapSummary = Omit<StoredWrap, 'posted' | 'funded' | 'netContributed' | 'claims' | 'earned' | 'votes' | 'cashedOut'> & {
  posted: { count: number; wei: string };
  funded: { count: number; wei: string };
  netContributed: Omit<StoredWrap['netContributed'], 'receipts'>;
  claims: { submitted: number; won: number; winRate: number | null };
  earned: { wei: string; feeWei: string };
  votes: { count: number; matched: number; pending: number; decisive: number };
  cashedOut: { wei: string };
};

const readJson = <T>(file: string): T | null => {
  const p = path.join(DATA, file);
  return existsSync(p) ? (JSON.parse(readFileSync(p, 'utf8')) as T) : null;
};

export const isAddress = (s: string) => /^0x[0-9a-fA-F]{40}$/.test(s);

export function getWrap(address: string): StoredWrap | null {
  if (!isAddress(address)) return null;
  return readJson<StoredWrap>(`wallets/${address.toLowerCase()}.json`);
}

export function summarize(w: StoredWrap): WrapSummary {
  const { receipts: _p, ...posted } = w.posted;
  const { receipts: _f, ...funded } = w.funded;
  const { receipts: _n, ...netContributed } = w.netContributed;
  const { submittedReceipts: _s, wonReceipts: _w, ...claims } = w.claims;
  const { receipts: _e, ...earned } = w.earned;
  const { receipts: _v, ...votes } = w.votes;
  const { receipts: _c, ...cashedOut } = w.cashedOut;
  return { ...w, posted, funded, netContributed, claims, earned, votes, cashedOut };
}

export function receiptsFor(w: StoredWrap, key: ReceiptKey): (Receipt | VoteReceipt)[] {
  switch (key) {
    case 'posted':
      return w.posted.receipts;
    case 'funded':
      return w.funded.receipts;
    case 'net':
      return w.netContributed.receipts;
    case 'claims':
      return w.claims.submittedReceipts;
    case 'won':
    case 'earned':
      return w.claims.wonReceipts;
    case 'votes':
      return w.votes.receipts;
    case 'cashedOut':
      return w.cashedOut.receipts;
  }
}

export interface LeaderRow { address: string; value: string; count: number }
export interface Global {
  generatedAt: string;
  chains: Record<string, { contract: string; source: string; fromBlock: number; lastBlock: number; lastBlockTime: string; complete: boolean; firstEvent: { time: string; tx: string; name: string } | null; events: number; completeness?: { ok: boolean; bountyCounter: number; claimCounter: number; bountyCreatedEvents: number; claimCreatedEvents: number; atBlock: number }; crossCheck?: { ok: boolean; primary: number; secondary: number; fromBlock: number; toBlock: number; source: string } }>;
  totals: Totals;
  byChain: Record<string, Totals>;
  months: Record<string, Record<string, number>>;
  percentileTables: Record<string, string[]>;
  archetypes: Record<string, number>;
  ruleChecks: Record<string, import('./checks').RuleChecks>;
  highlights: import('./highlights').Highlights & { biggestPayout?: { media: Media } };
  leaderboard: Record<'earners' | 'posters' | 'claimers' | 'funders' | 'patrons' | 'jurors', LeaderRow[]>;
}
export interface Totals {
  wallets: number; bountiesPosted: number; openBounties: number; ethPostedWei: string; joins: number; bountiesWithContributors: number; ethJoinedWei: string;
  claimsSubmitted: number; claimsAccepted: number; ethPaidOutWei: string; feesWei: string; bountiesCancelled: number; votingRounds: number; votesCast: number; cashedOutWei: string;
}

let globalCache: Global | null = null;
export function getGlobal(): Global {
  if (!globalCache) globalCache = readJson<Global>('global.json');
  if (!globalCache) throw new Error('data/global.json missing: run `npm run snapshot`');
  return globalCache;
}

export interface ReconcileDiff { field: string; item: string; side: 'poidh_only' | 'onchain_only'; reason: string; tx?: string; txUrl?: string; poidhUrl?: string }
export interface Reconcile {
  generatedAt: string; source: string; scope: string; snapshotCutoff: Record<string, string>;
  wallets: number; walletsFetched: number; walletsFullyMatched: number; fieldsCompared: number; fieldsMatched: number; matchRate: number | null;
  fieldsMatchedExcludingInterim?: number; matchRateExcludingInterim?: number | null; walletsFullyMatchedExcludingInterim?: number;
  perField: Record<string, { matched: number; compared: number }>; differences: number; differenceReasons: Record<string, number>; reasonGlossary: Record<string, string>;
  results: { address: string; allMatch?: boolean; differences?: (ReconcileDiff & { address?: string })[]; error?: string }[];
}
export const getReconcile = () => readJson<Reconcile>('reconcile.json');
export const getLegacy = () => readJson<{ contracts: { chain: string; label: string; address: string; events2026: number }[]; events: { chain: string; label: string; contract: string; name: string; tx: string; ts: number; args: Record<string, string | boolean> }[] }>('legacy.json');

let namesCache: Record<string, string> | null = null;
/** ENS reverse names resolved at snapshot time (data/names.json), for lists that can't afford live lookups. */
export function getNames(): Record<string, string> {
  if (!namesCache) {
    const raw = readJson<Record<string, { name: string | null }>>('names.json') ?? {};
    namesCache = Object.fromEntries(Object.entries(raw).filter(([, v]) => v.name).map(([a, v]) => [a, v.name!]));
  }
  return namesCache;
}
