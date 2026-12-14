/* Build data/wallets/*.json, data/global.json and data/legacy.json from the per-chain event files. */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { ruleChecks } from '../../lib/checks';
import { highlights } from '../../lib/highlights';
import { isFilledIn, legacyToEvents } from '../../lib/legacy';
import { CHAIN_KEYS, CHAINS, type ChainKey } from '../../lib/chains';
import { buildIndex, groupByActor, walletCore, type WalletCore } from '../../lib/stats';
import { buildWrap, percentileTables, type Wrap } from '../../lib/wrap';
import { loadMediaCache, resolveAll } from './media';
import { resolveNames } from './names';
import type { ChainEventsFile, LegacyEvent, PoidhEvent } from '../../lib/types';

type ChainFile = ChainEventsFile & { legacyEvents: LegacyEvent[] };

export function loadChainFiles(dir: string): ChainFile[] {
  return CHAIN_KEYS.filter((c) => existsSync(`${dir}/${c}.events.json`)).map((c) => JSON.parse(readFileSync(`${dir}/${c}.events.json`, 'utf8')));
}

const sum = (xs: (string | boolean | undefined)[]) => xs.reduce((s, x) => s + BigInt((x as string) ?? '0'), 0n).toString();

export function chainTotals(events: PoidhEvent[]) {
  const by = (name: PoidhEvent['name']) => events.filter((e) => e.name === name);
  const created = by('BountyCreated');
  const joins = by('BountyJoined');
  const accepted = by('ClaimAccepted');
  const wallets = new Set(groupByActor(events).keys());
  return {
    wallets: wallets.size,
    bountiesPosted: created.length,
    openBounties: created.filter((e) => e.args.isOpenBounty).length,
    ethPostedWei: sum(created.map((e) => e.args.amount)),
    joins: joins.length,
    bountiesWithContributors: new Set(joins.map((e) => `${e.chain}:${e.args.bountyId}`)).size,
    ethJoinedWei: sum(joins.map((e) => e.args.amount)),
    claimsSubmitted: by('ClaimCreated').length,
    claimsAccepted: accepted.length,
    ethPaidOutWei: sum(accepted.map((e) => e.args.payout)),
    feesWei: sum(accepted.map((e) => e.args.fee)),
    bountiesCancelled: by('BountyCancelled').length,
    votingRounds: by('VotingStarted').length,
    votesCast: by('VoteCast').length,
    cashedOutWei: sum([...by('Withdrawal'), ...by('WithdrawalTo')].map((e) => e.args.amount)),
  };
}

function monthOf(ts: number) {
  return new Date(ts * 1000).toISOString().slice(0, 7);
}

function leaderboard(wallets: WalletCore[], value: (w: WalletCore) => bigint, count: (w: WalletCore) => number, limit = 50) {
  return wallets
    .map((w) => ({ address: w.address, value: value(w).toString(), count: count(w) }))
    .filter((r) => BigInt(r.value) > 0n)
    .sort((a, b) => (BigInt(b.value) > BigInt(a.value) ? 1 : BigInt(b.value) < BigInt(a.value) ? -1 : b.count - a.count))
    .slice(0, limit);
}

export async function derive(dir: string) {
  const files = loadChainFiles(dir);
  // v3 plus the 2026 activity on the older poidh contracts (v2, interim), all counted by the same rules
  const chainEvents = (f: ChainFile) => [...f.events, ...legacyToEvents(f.legacyEvents ?? [])];
  const events = files.flatMap(chainEvents).sort((a, b) => a.ts - b.ts || a.chain.localeCompare(b.chain) || a.block - b.block || a.logIndex - b.logIndex);
  const idx = buildIndex(events);
  const groups = groupByActor(events);

  const cores: WalletCore[] = [];
  for (const [address, evs] of groups) cores.push(walletCore(address, evs, idx));
  const tables = percentileTables(cores);
  const wraps: Wrap[] = cores.map((c) => buildWrap(c, groups.get(c.address)!, idx, tables, cores.length));

  // Proof image for each wallet's biggest win (cached; network failures retried next run).
  const mediaPath = `${dir}/media.json`;
  const hl = highlights(events, idx);
  const media = await resolveAll(
    [...wraps.map((w) => w.standouts.biggestWin?.imageUri ?? ''), hl.biggestPayout?.imageUri ?? ''].filter(Boolean),
    loadMediaCache(mediaPath),
  );
  writeFileSync(mediaPath, JSON.stringify(media, null, 1) + '\n');

  rmSync(`${dir}/wallets`, { recursive: true, force: true });
  mkdirSync(`${dir}/wallets`, { recursive: true });
  for (const w of wraps) {
    const bw = w.standouts.biggestWin;
    const out = bw ? { ...w, standouts: { ...w.standouts, biggestWin: { ...bw, media: media[bw.imageUri] ?? null } } } : w;
    writeFileSync(`${dir}/wallets/${w.address}.json`, JSON.stringify(out) + '\n');
  }

  const months: Record<string, Record<string, number>> = {};
  for (const e of events) {
    const m = (months[monthOf(e.ts)] ??= {});
    m[e.name] = (m[e.name] ?? 0) + 1;
  }

  const byChain = Object.fromEntries(files.map((f) => [f.chain, chainTotals(chainEvents(f))])) as Record<ChainKey, ReturnType<typeof chainTotals>>;
  const global = {
    generatedAt: new Date().toISOString(),
    window: { from: '2026-01-01T00:00:00Z', to: '2026-12-31T23:59:59Z' },
    chains: Object.fromEntries(
      files.map((f) => [
        f.chain,
        {
          contract: f.contract,
          source: f.source,
          fromBlock: f.fromBlock,
          lastBlock: f.lastBlock,
          lastBlockTime: new Date(f.lastBlockTs * 1000).toISOString(),
          complete: f.complete,
          firstEvent: f.events[0] ? { ts: f.events[0].ts, time: new Date(f.events[0].ts * 1000).toISOString(), tx: f.events[0].tx, name: f.events[0].name } : null,
          events: f.events.length,
          legacyEvents: (f.legacyEvents ?? []).length,
          completeness: f.completeness,
          crossCheck: f.crossCheck,
        },
      ]),
    ),
    totals: chainTotals(events),
    byChain,
    months,
    /** every wallet's value per metric, largest first: lets the app rank any wallet without loading all wallet files */
    percentileTables: Object.fromEntries(Object.entries(tables).map(([m, xs]) => [m, xs.filter((x) => x > 0n).map(String)])),
    archetypes: wraps.reduce<Record<string, number>>((m, w) => ((m[w.archetype.key] = (m[w.archetype.key] ?? 0) + 1), m), {}),
    ruleChecks: Object.fromEntries(files.map((f) => [f.chain, ruleChecks(chainEvents(f).filter((e) => !isFilledIn(e)))])),
    highlights: hl.biggestPayout ? { ...hl, biggestPayout: { ...hl.biggestPayout, media: media[hl.biggestPayout.imageUri] ?? null } } : hl,
    leaderboard: {
      earners: leaderboard(cores, (w) => BigInt(w.earned.wei), (w) => w.claims.won),
      posters: leaderboard(cores, (w) => BigInt(w.posted.count), (w) => w.posted.count),
      claimers: leaderboard(cores, (w) => BigInt(w.claims.submitted), (w) => w.claims.won),
      funders: leaderboard(cores, (w) => BigInt(w.funded.wei), (w) => w.funded.count),
      patrons: leaderboard(cores, (w) => BigInt(w.netContributed.wei), (w) => w.posted.count + w.funded.count),
      jurors: leaderboard(cores, (w) => BigInt(w.votes.count), (w) => w.votes.decisive),
    },
  };
  // Display names for every wallet the public pages list.
  const shown = [...Object.values(global.leaderboard).flat().map((r) => r.address), ...Object.values(hl).map((x) => (x as { who?: string }).who ?? '')].filter(Boolean);
  if (process.env.SKIP_ENS !== '1') await resolveNames(shown, `${dir}/names.json`);
  writeFileSync(`${dir}/global.json`, JSON.stringify(global, null, 1) + '\n');

  const legacy = files.flatMap((f) => f.legacyEvents ?? []);
  writeFileSync(
    `${dir}/legacy.json`,
    JSON.stringify(
      {
        note: 'Pre-v3 poidh contracts (v2 and interim). Their 2026 activity is counted in every stat with the same rules as v3 (see lib/legacy.ts for how ids and v2 fields are mapped).',
        contracts: CHAIN_KEYS.flatMap((c) => CHAINS[c].legacy.map((l) => ({ chain: c, label: l.label, address: l.address.toLowerCase(), events2026: legacy.filter((e) => e.chain === c && e.contract === l.address.toLowerCase()).length }))),
        events: legacy,
      },
      null,
      1,
    ) + '\n',
  );

  console.log(`\nderived: ${cores.length} wallets, ${events.length} events`);
  console.log(JSON.stringify(global.totals, null, 1));
  // Remove stale per-wallet files from older layouts, if any.
  for (const f of readdirSync(dir)) if (f.endsWith('.tmp')) rmSync(`${dir}/${f}`);
}
