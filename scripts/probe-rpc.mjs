// One-off: which free, keyless Base RPCs serve eth_getLogs for the poidh v3 contract, and at what block span?
import { writeFileSync, mkdirSync } from 'node:fs';
const V3 = '0x5555Fa783936C260f77385b4E153B9725feF1719';
const RPCS = [
  'https://mainnet.base.org', 'https://developer-access-mainnet.base.org', 'https://base.llamarpc.com', 'https://base.drpc.org',
  'https://base.meowrpc.com', 'https://base-mainnet.public.blastapi.io', 'https://1rpc.io/base', 'https://base.gateway.tenderly.co',
  'https://base.lava.build', 'https://rpc.ankr.com/base', 'https://base-rpc.publicnode.com', 'https://base.blockpi.network/v1/rpc/public',
];
const hex = (n) => '0x' + n.toString(16);
async function rpc(url, method, params) {
  const t0 = Date.now();
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(30000) });
    const txt = await r.text();
    let j; try { j = JSON.parse(txt); } catch { return { ok: false, ms: Date.now() - t0, err: `http ${r.status}: ${txt.slice(0, 120)}` }; }
    if (j.error) return { ok: false, ms: Date.now() - t0, err: JSON.stringify(j.error).slice(0, 160) };
    return { ok: true, ms: Date.now() - t0, result: j.result };
  } catch (e) { return { ok: false, ms: Date.now() - t0, err: String(e).slice(0, 120) }; }
}
const out = { ranAt: new Date().toISOString(), rpcs: {} };
const head = parseInt((await rpc('https://base.drpc.org', 'eth_blockNumber', [])).result ?? (await rpc('https://mainnet.base.org', 'eth_blockNumber', [])).result, 16);
out.head = head;
const OLD = 54_000_000; // ~late Jan 2026, v3 era
for (const url of RPCS) {
  const res = { tests: [] };
  for (const [label, from] of [['recent', head - 100_000], ['jan2026', OLD]]) {
    for (const span of [1_000, 10_000, 50_000, 100_000]) {
      const r = await rpc(url, 'eth_getLogs', [{ address: V3, fromBlock: hex(from), toBlock: hex(from + span - 1) }]);
      res.tests.push({ label, span, ok: r.ok, ms: r.ms, logs: r.ok ? r.result.length : undefined, err: r.err });
      if (!r.ok) break;
      await new Promise((s) => setTimeout(s, 250));
    }
  }
  const okSpans = (l) => res.tests.filter((t) => t.label === l && t.ok).map((t) => t.span);
  res.maxSpanRecent = Math.max(0, ...okSpans('recent'));
  res.maxSpanJan2026 = Math.max(0, ...okSpans('jan2026'));
  out.rpcs[url] = res;
  console.log(url, 'recent', res.maxSpanRecent, 'jan2026', res.maxSpanJan2026);
}
mkdirSync('data/probe', { recursive: true });
writeFileSync('data/probe/rpc-probe.json', JSON.stringify(out, null, 2) + '\n');
