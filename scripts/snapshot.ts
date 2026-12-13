/**
 * poidh Wrapped 2026 snapshot.
 *
 *   npm run snapshot                 # fetch new logs on every chain, then rebuild derived data
 *   npm run snapshot -- --chain base # one chain
 *   npm run snapshot -- --derive-only
 *
 * Sources (all free):
 *   - Base:              Tenderly public gateway, 1,000-block eth_getLogs windows, one request at a time.
 *   - Mainnet, Arbitrum: Etherscan V2 getLogs when ETHERSCAN_API_KEY is set, else keyless RPC.
 *   - Arbitrum cross-check: arb1.arbitrum.io must return the same set of logs as Etherscan.
 *
 * Safe to rerun: each data/{chain}.events.json records the last block scanned; reruns start after it.
 * Fails (exit 1) if BountyCreated / ClaimCreated counts differ from bountyCounter() / claimCounter().
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { decodeEventLog, encodeFunctionData, toEventSelector } from 'viem';
import { POIDH_INTERIM_EVENTS_ABI, POIDH_V2_EVENTS_ABI, POIDH_V3_ABI } from '../lib/abi';
import { CHAIN_KEYS, CHAINS, YEAR_END, YEAR_START, type ChainKey } from '../lib/chains';
import type { Args, ChainEventsFile, LegacyEvent, PoidhEvent, V3EventName } from '../lib/types';
import { Etherscan, Rpc, type RawLog } from './lib/sources';

const DATA = 'data';
const KEY = process.env.ETHERSCAN_API_KEY?.trim() || '';
const argv = process.argv.slice(2);
const onlyChain = argv.includes('--chain') ? (argv[argv.indexOf('--chain') + 1] as ChainKey) : undefined;
const deriveOnly = argv.includes('--derive-only');
const fetchOnly = argv.includes('--fetch-only');
/** save progress every N windows so an interrupted run loses little */
const SAVE_EVERY = 250;

type ChainFile = ChainEventsFile & { legacyEvents: LegacyEvent[]; postYear: { bountyCreated: number; claimCreated: number } };

export function writeJsonAtomic(path: string, value: unknown) {
  const tmp = `${path}.tmp`;
  writeFileSync(tmp, JSON.stringify(value, null, 1) + '\n');
  renameSync(tmp, path);
}

/* ---------------------------------------------------------------- decoding */

const V3_EVENT_NAMES = new Set(POIDH_V3_ABI.filter((x) => x.type === 'event').map((x) => x.name));

function normalize(args: Record<string, unknown>): Args {
  const out: Args = {};
  for (const [k, v] of Object.entries(args)) {
    if (typeof v === 'bigint') out[k] = v.toString();
    else if (typeof v === 'string' && /^0x[0-9a-fA-F]{40}$/.test(v)) out[k] = v.toLowerCase();
    else if (typeof v === 'boolean' || typeof v === 'string') out[k] = v;
    else out[k] = String(v);
  }
  return out;
}

function decodeV3(chain: ChainKey, l: RawLog): PoidhEvent | null {
  try {
    const d = decodeEventLog({ abi: POIDH_V3_ABI, topics: l.topics as [`0x${string}`, ...`0x${string}`[]], data: l.data });
    if (!V3_EVENT_NAMES.has(d.eventName)) return null;
    return { chain, name: d.eventName as V3EventName, block: l.blockNumber, logIndex: l.logIndex, tx: l.txHash, ts: l.ts!, args: normalize(d.args as Record<string, unknown>) };
  } catch {
    console.warn(`  ! undecodable v3 log ${l.txHash}:${l.logIndex} topic0=${l.topics[0]}`);
    return null;
  }
}

function decodeLegacy(chain: ChainKey, label: string, l: RawLog): LegacyEvent {
  const abi = label === 'v2' ? POIDH_V2_EVENTS_ABI : POIDH_INTERIM_EVENTS_ABI;
  let name = `unknown(${l.topics[0]?.slice(0, 10)})`;
  let args: Args = {};
  try {
    const d = decodeEventLog({ abi, topics: l.topics as [`0x${string}`, ...`0x${string}`[]], data: l.data });
    name = d.eventName;
    args = normalize(d.args as Record<string, unknown>);
  } catch {
    /* keep the raw topic */
  }
  return { chain, contract: l.address, label, name, block: l.blockNumber, logIndex: l.logIndex, tx: l.txHash, ts: l.ts!, args };
}

/* ---------------------------------------------------------------- fetching */

function load(chain: ChainKey, source: string): ChainFile {
  const path = `${DATA}/${chain}.events.json`;
  if (existsSync(path)) return JSON.parse(readFileSync(path, 'utf8'));
  const c = CHAINS[chain];
  return {
    chain, chainId: c.id, contract: c.core.toLowerCase(), source, fromBlock: c.first2026Block, lastBlock: c.first2026Block - 1, lastBlockTs: 0,
    complete: false, updatedAt: new Date().toISOString(), events: [], legacyEvents: [], postYear: { bountyCreated: 0, claimCreated: 0 },
  };
}

function save(f: ChainFile) {
  f.events.sort((a, b) => a.block - b.block || a.logIndex - b.logIndex);
  f.legacyEvents.sort((a, b) => a.block - b.block || a.logIndex - b.logIndex);
  f.updatedAt = new Date().toISOString();
  writeJsonAtomic(`${DATA}/${f.chain}.events.json`, f);
}

const BOUNTY_CREATED = toEventSelector(POIDH_V3_ABI.find((x) => x.type === 'event' && x.name === 'BountyCreated')!);
const CLAIM_CREATED = toEventSelector(POIDH_V3_ABI.find((x) => x.type === 'event' && x.name === 'ClaimCreated')!);

/** Add a batch of raw logs to the chain file. Logs after 2026 only bump the post-year counters. */
function ingest(f: ChainFile, logs: RawLog[], seen: Set<string>) {
  const c = CHAINS[f.chain];
  const core = c.core.toLowerCase();
  for (const l of logs) {
    const k = `${l.txHash}:${l.logIndex}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (l.address === core) {
      if (l.ts! > YEAR_END) {
        if (l.topics[0] === BOUNTY_CREATED) f.postYear.bountyCreated++;
        if (l.topics[0] === CLAIM_CREATED) f.postYear.claimCreated++;
        continue;
      }
      if (l.ts! < YEAR_START) continue;
      const e = decodeV3(f.chain, l);
      if (e) f.events.push(e);
    } else {
      const leg = c.legacy.find((x) => x.address.toLowerCase() === l.address);
      if (leg && l.ts! >= YEAR_START && l.ts! <= YEAR_END) f.legacyEvents.push(decodeLegacy(f.chain, leg.label, l));
    }
  }
}

async function counter(rpc: Rpc, address: string, fn: 'bountyCounter' | 'claimCounter', block: number) {
  const data = encodeFunctionData({ abi: POIDH_V3_ABI, functionName: fn });
  return parseInt(await rpc.ethCall(address, data, block), 16);
}

async function snapshotChain(chain: ChainKey) {
  const c = CHAINS[chain];
  const rpc = new Rpc(c.rpcs);
  const useEtherscan = Boolean(KEY) && chain !== 'base';
  const source = useEtherscan ? 'etherscan-v2' : `rpc:${new URL(c.rpcs[0]).host}`;
  const f = load(chain, source);
  f.source = source;
  const keys = new Set(f.events.map((e) => `${e.tx}:${e.logIndex}`).concat(f.legacyEvents.map((e) => `${e.tx}:${e.logIndex}`)));

  console.log(`\n[${chain}] source=${source} lastBlock=${f.lastBlock} events=${f.events.length} complete=${f.complete}`);
  if (f.complete) {
    console.log(`[${chain}] already past 2026-12-31; nothing to fetch`);
    return f;
  }
  const head = await rpc.blockNumber();
  const toBlock = head - c.confirmations;
  const startBlock = f.lastBlock + 1;
  if (toBlock < startBlock) {
    console.log(`[${chain}] up to date (head ${head})`);
    return f;
  }
  console.log(`[${chain}] scanning ${startBlock} → ${toBlock} (${(toBlock - startBlock + 1).toLocaleString()} blocks)`);
  const t0 = Date.now();
  const addresses = [c.core, ...c.legacy.map((l) => l.address)].map((a) => a.toLowerCase());

  if (useEtherscan) {
    const es = new Etherscan(KEY, c.id);
    // Chunk so progress is saved regularly; Etherscan pages within each chunk.
    const CHUNK = chain === 'arbitrum' ? 10_000_000 : 500_000;
    const core = c.core.toLowerCase();
    const primaryKeys = new Set<string>();
    for (let from = startBlock; from <= toBlock; from += CHUNK) {
      const to = Math.min(toBlock, from + CHUNK - 1);
      const logs: RawLog[] = [];
      for (const a of addresses) logs.push(...(await es.getLogs(a, from, to)));
      for (const l of logs) if (l.address === core) primaryKeys.add(`${l.txHash}:${l.logIndex}`);
      ingest(f, logs, keys);
      f.lastBlock = to;
      save(f);
      console.log(`[${chain}]   ${to} · ${f.events.length} events · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
    }
    if (chain === 'arbitrum') {
      // Independent second source: arb1 must return exactly the same raw v3 logs (tx hash + log index) for this range.
      const secondaryKeys = new Set<string>();
      for (let from = startBlock; from <= toBlock; from += c.rpcMaxSpan)
        for (const l of await rpc.getLogs([core], from, Math.min(toBlock, from + c.rpcMaxSpan - 1), false)) secondaryKeys.add(`${l.txHash}:${l.logIndex}`);
      const onlyPrimary = [...primaryKeys].filter((k) => !secondaryKeys.has(k));
      const onlySecondary = [...secondaryKeys].filter((k) => !primaryKeys.has(k));
      const same = onlyPrimary.length === 0 && onlySecondary.length === 0;
      const prev = f.crossCheck;
      f.crossCheck = {
        source: 'rpc:arb1.arbitrum.io',
        fromBlock: prev?.fromBlock ?? startBlock,
        toBlock,
        primary: (prev?.primary ?? 0) + primaryKeys.size,
        secondary: (prev?.secondary ?? 0) + secondaryKeys.size,
        ok: (prev?.ok ?? true) && same,
      };
      console.log(`[${chain}] cross-check vs arb1 (blocks ${startBlock}..${toBlock}): etherscan ${primaryKeys.size} logs, arb1 ${secondaryKeys.size} logs → ${same ? 'identical' : `MISMATCH ${onlyPrimary.slice(0, 3)} ${onlySecondary.slice(0, 3)}`}`);
    }
  } else {
    let windows = 0;
    for (let from = startBlock; from <= toBlock; from += c.rpcMaxSpan) {
      const to = Math.min(toBlock, from + c.rpcMaxSpan - 1);
      ingest(f, await rpc.getLogs(addresses, from, to), keys);
      f.lastBlock = to;
      if (++windows % SAVE_EVERY === 0 || to === toBlock) {
        save(f);
        const pct = (((to - startBlock + 1) / (toBlock - startBlock + 1)) * 100).toFixed(1);
        console.log(`[${chain}]   ${to} (${pct}%) · ${f.events.length} events · ${((Date.now() - t0) / 1000).toFixed(0)}s`);
      }
    }
  }

  f.lastBlock = toBlock;
  f.lastBlockTs = await rpc.blockTs(toBlock);
  f.complete = f.lastBlockTs > YEAR_END;

  // Completeness: every bounty and claim the contract has ever created must be in our log set.
  const bountyCounter = await counter(rpc, c.core, 'bountyCounter', toBlock);
  const claimCounter = await counter(rpc, c.core, 'claimCounter', toBlock);
  // Bounty ids are 0..bountyCounter-1; claim ids are 1..claimCounter-1 (claim id 0 is reserved for "no claim").
  const check = (name: 'BountyCreated' | 'ClaimCreated', firstId: number, nextId: number, postYear: number) => {
    const ids = f.events.filter((e) => e.name === name).map((e) => Number(e.args.id));
    const have = new Set(ids);
    const inYearExpected = nextId - firstId - postYear;
    const missing: number[] = [];
    for (let id = firstId; id < firstId + inYearExpected; id++) if (!have.has(id)) missing.push(id);
    return { events: ids.length + postYear, missing, ok: missing.length === 0 && have.size === ids.length && ids.length === inYearExpected };
  };
  const b = check('BountyCreated', 0, bountyCounter, f.postYear.bountyCreated);
  const cl = check('ClaimCreated', 1, claimCounter, f.postYear.claimCreated);
  f.completeness = {
    atBlock: toBlock, bountyCounter, bountyCreatedEvents: b.events, bountyIdsMissing: b.missing.slice(0, 50),
    claimCounter, claimCreatedEvents: cl.events, claimIdsMissing: cl.missing.slice(0, 50), ok: b.ok && cl.ok,
  };
  save(f);
  console.log(
    `[${chain}] done in ${((Date.now() - t0) / 1000).toFixed(0)}s · completeness: bounties ${b.events} events vs ids 0..${bountyCounter - 1}, ` +
      `claims ${cl.events} events vs ids 1..${claimCounter - 1} → ${f.completeness.ok ? 'OK' : `MISMATCH (missing bounty ids ${b.missing.slice(0, 5)}, claim ids ${cl.missing.slice(0, 5)})`}`,
  );
  return f;
}

async function main() {
  mkdirSync(`${DATA}/wallets`, { recursive: true });
  let failed = false;
  if (!deriveOnly) {
    for (const chain of CHAIN_KEYS) {
      if (onlyChain && chain !== onlyChain) continue;
      const f = await snapshotChain(chain);
      if (f.completeness && !f.completeness.ok) failed = true;
      if (f.crossCheck && !f.crossCheck.ok) failed = true;
    }
  }
  if (failed) {
    console.error('\nSnapshot FAILED its completeness or cross-check. Derived data was not rebuilt.');
    process.exit(1);
  }
  if (!fetchOnly) {
    const { derive } = await import('./lib/derive');
    await derive(DATA);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
