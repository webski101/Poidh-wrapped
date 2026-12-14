/**
 * Compare our per-wallet 2026 numbers with poidh.xyz's own account data for the 50 most active wallets.
 *
 *   npm run reconcile            # writes data/reconcile.json
 *
 * poidh.xyz data comes from poidh's offchain indexer. We filter it to v3 + mainnet/Arbitrum/Base + 2026, and
 * ignore anything poidh.xyz shows that happened after our snapshot's last block on that chain.
 */
import { writeFileSync } from 'node:fs';
import { CHAINS, YEAR_END, YEAR_START, bountyUrl, isOnPoidh, txUrl, type ChainKey } from '../lib/chains';
import { buildIndex, groupByActor, walletCore } from '../lib/stats';
import { loadChainFiles } from './lib/derive';
import { contractIdOf, ERA_ID_BASE, eraOf, legacyToEvents } from '../lib/legacy';
import { fetchJson, sleep, withRetry } from './lib/net';

const DATA = 'data';
const TOP = Number(process.env.RECONCILE_TOP ?? 50);
/** Spot-check mode: RECONCILE_ADDRESSES=0xa,0xb writes data/spotcheck.json instead of the top-N report. */
const PICK = (process.env.RECONCILE_ADDRESSES ?? '').toLowerCase().split(',').filter(Boolean);
const CHAIN_BY_NAME: Record<string, ChainKey> = { mainnet: 'mainnet', ethereum: 'mainnet', arbitrum: 'arbitrum', base: 'base' };

interface PoidhBounty {
  onChainId: number; bountyId?: number; chain: string; protocolVersion: string; createdAt: string | number; title: string;
  relationship?: { createdByProfile: boolean; fundedByProfile: boolean; contributionAmount?: string };
}
interface PoidhClaim { onChainId: number; chain: string; createdAt: string | number; claimStatus: string; bounty: { protocolVersion: string; onChainId: number; bountyId?: number } }
interface PoidhAccount { bounties: PoidhBounty[]; claims: PoidhClaim[] }

interface PoidhBountyPage { onChainId?: number; issuer?: string; claims?: { issuerAddress?: string; title?: string }[] }

/** Why an item differs. Everything except `not_found_onchain` means poidh.xyz's offchain view differs from the chain. */
type Reason =
  | 'joined_then_withdrew'
  | 'on_bounty_page_missing_from_account_data'
  | 'not_listed_on_poidh_xyz'
  | 'interim_contract_not_on_poidh_xyz'
  | 'not_found_onchain';

interface Difference { field: string; item: string; side: 'onchain_only' | 'poidh_only'; reason: Reason; tx?: string; txUrl?: string; poidhUrl?: string }

const bountyPages = new Map<string, PoidhBountyPage | null>();
async function bountyPage(chain: ChainKey, contractId: number): Promise<PoidhBountyPage | null> {
  const key = `${chain}:${contractId}`;
  if (bountyPages.has(key)) return bountyPages.get(key)!;
  let page: PoidhBountyPage | null = null;
  try {
    page = (await withRetry(`poidh.xyz bounty ${key}`, () => fetchJson(`${bountyUrl(chain, contractId)}/data`, undefined, 60_000), 3)) as PoidhBountyPage;
    if (page?.onChainId === undefined || Number(page.onChainId) !== contractIdOf(contractId)) page = null;
  } catch {
    page = null;
  }
  await sleep(300);
  bountyPages.set(key, page);
  return page;
}

type FieldResult = { ours: number | string; theirs: number | string; match: boolean; onlyOurs?: string[]; onlyTheirs?: string[] };

function compareSets(ours: Set<string>, theirs: Set<string>): FieldResult {
  const onlyOurs = [...ours].filter((x) => !theirs.has(x));
  const onlyTheirs = [...theirs].filter((x) => !ours.has(x));
  return { ours: ours.size, theirs: theirs.size, match: onlyOurs.length === 0 && onlyTheirs.length === 0, onlyOurs, onlyTheirs };
}

async function main() {
  const files = loadChainFiles(DATA);
  const cutoff = Object.fromEntries(files.map((f) => [f.chain, f.lastBlockTs])) as Record<ChainKey, number>;
  const events = files.flatMap((f) => [...f.events, ...legacyToEvents(f.legacyEvents ?? [])]);
  const idx = buildIndex(events);
  const all = [...groupByActor(events)];
  const groups = PICK.length ? all.filter(([a]) => PICK.includes(a)) : all.sort((a, b) => b[1].length - a[1].length).slice(0, TOP);

  const inScope = (chain: string | undefined, createdAt: string | number, version: string) => {
    const c = chain ? CHAIN_BY_NAME[chain] : undefined;
    const ts = Number(createdAt);
    return c && (version === 'v3' || version === 'v2') && ts >= YEAR_START && ts <= YEAR_END && ts <= (cutoff[c] ?? 0) ? c : null;
  };
  // poidh.xyz labels the first v3 bounty on Arbitrum and Base (contract id 0, pages 180 / 986) "v2", so the era is
  // read from the page number instead: v3 pages are contract id + offset, v2 pages are the v2 contract id.
  const versionOf = (chain: string | undefined, label: string, page: number | undefined, onChainBountyId: number) => {
    const c = chain ? CHAIN_BY_NAME[chain] : undefined;
    if (c && page !== undefined && CHAINS[c].offset > 0 && Number(page) === Number(onChainBountyId) + CHAINS[c].offset) return 'v3';
    return label;
  };
  // poidh.xyz numbers v2 items with their own contract ids; ours live in the v2 id range (lib/legacy.ts)
  const idFor = (version: string, onChainId: number | string) => (version === 'v2' ? ERA_ID_BASE.v2 : 0) + Number(onChainId);

  const results = [];
  for (const [address, evs] of groups) {
    const w = walletCore(address, evs, idx);
    let acct: PoidhAccount;
    try {
      acct = (await withRetry(`poidh.xyz ${address}`, () => fetchJson(`https://poidh.xyz/account/${address}/data`, undefined, 120_000), 4)) as PoidhAccount;
    } catch (e) {
      results.push({ address, error: String((e as Error).message).slice(0, 200) });
      continue;
    }
    await sleep(500);

    const k = (c: ChainKey, id: number | string) => `${c}:${id}`;
    // Ours
    const oPosted = new Set(w.posted.receipts.map((r) => k(r.chain, r.bountyId!)));
    const oFunded = new Set(w.funded.receipts.map((r) => k(r.chain, r.bountyId!)));
    const oClaims = new Set(w.claims.submittedReceipts.map((r) => k(r.chain, r.claimId!)));
    const oWon = new Set(w.claims.wonReceipts.map((r) => k(r.chain, r.claimId!)));
    // Contribution still in others' bounties: joins − withdrawals on bounties the wallet didn't create.
    let oContrib = 0n;
    for (const e of evs) {
      const own = idx.bountyIssuer.get(`${e.chain}:${e.args.bountyId}`) === address;
      if (own) continue;
      if (e.name === 'BountyJoined' && e.args.participant === address) oContrib += BigInt(e.args.amount as string);
      if (e.name === 'WithdrawFromOpenBounty' && e.args.participant === address) oContrib -= BigInt(e.args.amount as string);
    }
    // Theirs
    const tPosted = new Set<string>(), tFunded = new Set<string>(), tClaims = new Set<string>(), tWon = new Set<string>();
    let tContrib = 0n;
    for (const b of acct.bounties ?? []) {
      const version = versionOf(b.chain, b.protocolVersion, b.bountyId, b.onChainId);
      const c = inScope(b.chain, b.createdAt, version);
      if (!c) continue;
      const id = idFor(version, b.onChainId);
      if (b.relationship?.createdByProfile) tPosted.add(k(c, id));
      else if (b.relationship?.fundedByProfile) {
        tFunded.add(k(c, id));
        tContrib += BigInt(b.relationship.contributionAmount ?? '0');
      }
    }
    for (const cl of acct.claims ?? []) {
      const version = versionOf(cl.chain, cl.bounty?.protocolVersion, cl.bounty?.bountyId, cl.bounty?.onChainId);
      const c = inScope(cl.chain, cl.createdAt, version);
      if (!c) continue;
      const id = idFor(version, cl.onChainId);
      tClaims.add(k(c, id));
      if (cl.claimStatus === 'won') tWon.add(k(c, id));
    }
    const fields: Record<string, FieldResult> = {
      posted: compareSets(oPosted, tPosted),
      funded: compareSets(oFunded, tFunded),
      claimsSubmitted: compareSets(oClaims, tClaims),
      claimsWon: compareSets(oWon, tWon),
      fundedEthWei: { ours: oContrib.toString(), theirs: tContrib.toString(), match: oContrib === tContrib },
    };
    // Explain every difference, item by item, with the onchain receipt.
    const receiptFor = new Map<string, { tx: string; bountyId: number; title?: string }>();
    for (const r of [...w.posted.receipts, ...w.funded.receipts]) receiptFor.set(`b:${r.chain}:${r.bountyId}`, { tx: r.tx, bountyId: r.bountyId! });
    for (const e of evs)
      if (e.name === 'ClaimCreated' && e.args.issuer === address)
        receiptFor.set(`c:${e.chain}:${e.args.id}`, { tx: e.tx, bountyId: Number(e.args.bountyId), title: String(e.args.title) });
    const withdrew = new Set(evs.filter((e) => e.name === 'WithdrawFromOpenBounty' && e.args.participant === address).map((e) => `${e.chain}:${e.args.bountyId}`));
    const differences: Difference[] = [];
    for (const [field, res] of Object.entries(fields)) {
      for (const item of res.onlyTheirs ?? []) differences.push({ field, item, side: 'poidh_only', reason: 'not_found_onchain' });
      for (const item of res.onlyOurs ?? []) {
        const [chain, id] = item.split(':') as [ChainKey, string];
        const isClaim = field === 'claimsSubmitted' || field === 'claimsWon';
        const rec = receiptFor.get(`${isClaim ? 'c' : 'b'}:${item}`);
        const d: Difference = { field, item, side: 'onchain_only', reason: 'not_listed_on_poidh_xyz', tx: rec?.tx, txUrl: rec ? txUrl(chain, rec.tx) : undefined };
        const contractBounty = isClaim ? rec?.bountyId : Number(id);
        if (contractBounty !== undefined) d.poidhUrl = bountyUrl(chain, contractBounty);
        if (contractBounty !== undefined && eraOf(contractBounty) === 'interim') d.reason = 'interim_contract_not_on_poidh_xyz';
        else if (field === 'funded' && withdrew.has(item)) d.reason = 'joined_then_withdrew';
        else if (contractBounty !== undefined && isOnPoidh(chain, contractBounty)) {
          const page = await bountyPage(chain, contractBounty);
          const listed = isClaim
            ? page?.claims?.some((c) => c.issuerAddress?.toLowerCase() === address && c.title?.trim() === rec?.title?.trim())
            : Boolean(page);
          if (listed) d.reason = 'on_bounty_page_missing_from_account_data';
        }
        differences.push(d);
      }
    }
    const allMatch = Object.values(fields).every((f) => f.match);
    results.push({ address, eventCount: evs.length, allMatch, fields, differences });
    console.log(`${address} ${allMatch ? '✓' : '✗'} ${Object.entries(fields).map(([n, f]) => `${n}:${f.ours}/${f.theirs}${f.match ? '' : '!'}`).join(' ')}`);
  }

  const ok = results.filter((r) => !('error' in r)) as { address: string; allMatch: boolean; fields: Record<string, FieldResult>; differences: Difference[] }[];
  const allDiffs = ok.flatMap((r) => r.differences);
  const reasons = allDiffs.reduce<Record<string, number>>((m, d) => ((m[d.reason] = (m[d.reason] ?? 0) + 1), m), {});
  const fieldNames = ['posted', 'funded', 'claimsSubmitted', 'claimsWon', 'fundedEthWei'];
  const perField = Object.fromEntries(fieldNames.map((f) => [f, { matched: ok.filter((r) => r.fields[f].match).length, compared: ok.length }]));
  const compared = ok.length * fieldNames.length;
  const matched = ok.reduce((s, r) => s + Object.values(r.fields).filter((f) => f.match).length, 0);
  // The same comparison, leaving out items poidh.xyz cannot show (the interim contract): a field counts as matched
  // when every difference in it is an interim item.
  const coveredOk = (r: (typeof ok)[number], f: string) =>
    r.fields[f].match ||
    (f !== 'fundedEthWei' && r.differences.filter((d) => d.field === f).every((d) => d.reason === 'interim_contract_not_on_poidh_xyz'));
  const matchedCovered = ok.reduce((s, r) => s + fieldNames.filter((f) => coveredOk(r, f)).length, 0);
  const out = {
    generatedAt: new Date().toISOString(),
    source: 'https://poidh.xyz/account/{address}/data',
    scope: 'v3, v2 and interim contracts on Ethereum, Arbitrum and Base; items created 2026-01-01..2026-12-31 UTC and no later than each chain\'s snapshot block',
    snapshotCutoff: Object.fromEntries(Object.entries(cutoff).map(([c, ts]) => [c, new Date(ts * 1000).toISOString()])),
    wallets: results.length,
    walletsFetched: ok.length,
    walletsFullyMatched: ok.filter((r) => r.allMatch).length,
    fieldsCompared: compared,
    fieldsMatched: matched,
    matchRate: compared ? matched / compared : null,
    /** match rate on what poidh.xyz can show, i.e. ignoring interim-contract items */
    fieldsMatchedExcludingInterim: matchedCovered,
    matchRateExcludingInterim: compared ? matchedCovered / compared : null,
    walletsFullyMatchedExcludingInterim: ok.filter((r) => fieldNames.every((f) => coveredOk(r, f))).length,
    perField,
    differences: allDiffs.length,
    differenceReasons: reasons,
    reasonGlossary: {
      joined_then_withdrew: 'The wallet joined an open bounty and later withdrew. poidh.xyz stops listing it as funded; our rule counts the BountyJoined event (and nets the ETH out).',
      on_bounty_page_missing_from_account_data: 'poidh.xyz shows the item on its bounty page, but the account /data endpoint leaves it out.',
      not_listed_on_poidh_xyz: 'The event is onchain (see tx) but poidh.xyz does not list it, e.g. a hidden/moderated claim or an indexer gap.',
      interim_contract_not_on_poidh_xyz: 'Activity on the short-lived interim contract (Jan 14-21, 2026). It is onchain and we count it, but poidh.xyz has no pages or account data for that contract.',
      not_found_onchain: 'poidh.xyz lists it but our snapshot has no matching onchain event. This would be a bug on our side.',
    },
    chainsCovered: Object.keys(CHAINS).filter((c) => c in cutoff),
    results,
  };
  writeFileSync(`${DATA}/${PICK.length ? 'spotcheck' : 'reconcile'}.json`, JSON.stringify(out, null, 1) + '\n');
  console.log(`\nmatch rate ${(100 * (out.matchRate ?? 0)).toFixed(1)}% (${matched}/${compared} fields), ${out.walletsFullyMatched}/${ok.length} wallets fully matched`);
  console.log(`excluding interim items: ${(100 * (out.matchRateExcludingInterim ?? 0)).toFixed(1)}% (${matchedCovered}/${compared}), ${out.walletsFullyMatchedExcludingInterim}/${ok.length} wallets`);
  console.log(JSON.stringify(perField));
  console.log('differences by reason', JSON.stringify(reasons));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
