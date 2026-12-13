// One-off check: can ETHERSCAN_API_KEY read poidh logs on each chain?
// Also finishes the pre-v3 2026 activity check on Base. Never prints the key.
import { writeFileSync, mkdirSync } from 'node:fs';

const KEY = process.env.ETHERSCAN_API_KEY;
const T2026 = 1767225600;
const FIRST_2026 = { 1: 24136053, 42161: 416593974, 8453: 52376595 };
const V3 = { 1: '0xE731dFadBFf20542E10D09D26Fc71445C70d4232', 42161: '0x5555Fa783936C260f77385b4E153B9725feF1719', 8453: '0x5555Fa783936C260f77385b4E153B9725feF1719' };
const PRE_V3 = {
  'base v2 0xb502': [8453, '0xb502c5856F7244DccDd0264A541Cc25675353D39'],
  'base interim 0xF387': [8453, '0xF3872201171A0fF0a6e789627583E8036C41Baec'],
  'arbitrum v2 0x0Aa50': [42161, '0x0Aa50ce0d724cc28f8F7aF4630c32377B4d5c27d'],
  'arbitrum interim 0xF387': [42161, '0xF3872201171A0fF0a6e789627583E8036C41Baec'],
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getLogs(chainid, address, fromBlock, page = 1, offset = 1000) {
  const u = new URL('https://api.etherscan.io/v2/api');
  Object.entries({ chainid, module: 'logs', action: 'getLogs', address, fromBlock, toBlock: 'latest', page, offset, apikey: KEY }).forEach(([k, v]) => u.searchParams.set(k, String(v)));
  const r = await fetch(u);
  const j = await r.json();
  await sleep(700);
  return { http: r.status, status: j.status, message: j.message, result: j.result };
}
const iso = (hex) => new Date(parseInt(hex, 16) * 1000).toISOString();

const out = { ranAt: new Date().toISOString(), keyPresent: Boolean(KEY), v3: {}, preV3: {} };
if (KEY) {
  for (const [chainid, addr] of Object.entries(V3)) {
    const r = await getLogs(chainid, addr, FIRST_2026[chainid], 1, 5);
    out.v3[chainid] = Array.isArray(r.result)
      ? { ok: true, status: r.status, message: r.message, firstLogs: r.result.map((l) => ({ at: iso(l.timeStamp), block: parseInt(l.blockNumber, 16), topic0: l.topics[0], tx: l.transactionHash })) }
      : { ok: false, http: r.http, status: r.status, message: r.message, error: String(r.result).slice(0, 300) };
  }
  for (const [label, [chainid, addr]] of Object.entries(PRE_V3)) {
    const all = [];
    let err = null;
    for (let page = 1; page <= 10; page++) {
      const r = await getLogs(chainid, addr, FIRST_2026[chainid], page, 1000);
      if (!Array.isArray(r.result)) { err = { http: r.http, status: r.status, message: r.message, error: String(r.result).slice(0, 300) }; break; }
      all.push(...r.result);
      if (r.result.length < 1000) break;
    }
    const in2026 = all.filter((l) => parseInt(l.timeStamp, 16) >= T2026);
    out.preV3[label] = err && !all.length && !/No records/i.test(err.message + err.error)
      ? { ok: false, ...err }
      : { ok: true, logsIn2026: in2026.length, byTopic0: in2026.reduce((m, l) => ((m[l.topics[0].slice(0, 10)] = (m[l.topics[0].slice(0, 10)] || 0) + 1), m), {}), logs: in2026.map((l) => ({ at: iso(l.timeStamp), topic0: l.topics[0].slice(0, 10), tx: l.transactionHash })) };
  }
}
// Blockscout (free, keyless, Etherscan-compatible) for Base
async function bsLogs(address, fromBlock, page) {
  const u = new URL('https://base.blockscout.com/api');
  Object.entries({ module: 'logs', action: 'getLogs', address, fromBlock, toBlock: 'latest', page, offset: 1000 }).forEach(([k, v]) => u.searchParams.set(k, String(v)));
  const r = await fetch(u); const t = await r.text(); await sleep(300);
  try { const j = JSON.parse(t); return { http: r.status, status: j.status, message: j.message, result: j.result }; } catch { return { http: r.status, result: t.slice(0, 200) }; }
}
out.blockscoutBase = {};
for (const [label, addr] of [['v3', V3[8453]], ['v2 0xb502', PRE_V3['base v2 0xb502'][1]], ['interim 0xF387', PRE_V3['base interim 0xF387'][1]]]) {
  const all = []; let err = null;
  for (let page = 1; page <= 30; page++) {
    const r = await bsLogs(addr, FIRST_2026[8453], page);
    if (!Array.isArray(r.result)) { err = r; break; }
    all.push(...r.result); if (r.result.length < 1000) break;
  }
  const in2026 = all.filter((l) => parseInt(l.timeStamp, 16) >= T2026);
  out.blockscoutBase[label] = { logsFetched: all.length, logsIn2026: in2026.length, err: err && String(err.message || '') + ' ' + String(err.result).slice(0, 200),
    first: in2026[0] && { at: iso(in2026[0].timeStamp), block: parseInt(in2026[0].blockNumber, 16) },
    byTopic0: in2026.reduce((m, l) => ((m[l.topics[0].slice(0, 10)] = (m[l.topics[0].slice(0, 10)] || 0) + 1), m), {}),
    sample: in2026.slice(0, 3).map((l) => ({ at: iso(l.timeStamp), tx: l.transactionHash })) };
}
mkdirSync('data/probe', { recursive: true });
writeFileSync('data/probe/etherscan-probe.json', JSON.stringify(out, null, 2) + '\n');
console.log(JSON.stringify(out, null, 2));
