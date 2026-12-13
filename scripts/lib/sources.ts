/* Log sources: keyless JSON-RPC (Tenderly gateway / arb1) and Etherscan V2 (free key, mainnet + Arbitrum). */
import { fetchJson, PermanentError, throttle, withRetry } from './net';

export interface RawLog {
  address: string;
  topics: `0x${string}`[];
  data: `0x${string}`;
  blockNumber: number;
  logIndex: number;
  txHash: string;
  /** unix seconds, when the source provides it */
  ts?: number;
}

const hex = (n: number) => '0x' + n.toString(16);
const num = (h: string) => (h === '0x' ? 0 : parseInt(h, 16));

/* ---------------------------------------------------------------- JSON-RPC */

export class Rpc {
  private q: ReturnType<typeof throttle>;
  constructor(public urls: string[], gapMs = 100) {
    this.q = throttle(gapMs);
  }

  /** Call with retries; on repeated failure fall through to the next URL. */
  async call<T>(method: string, params: unknown[], opts: { urlIndex?: number; onlyPrimary?: boolean } = {}): Promise<T> {
    const urls = opts.onlyPrimary ? [this.urls[opts.urlIndex ?? 0]] : this.urls.slice(opts.urlIndex ?? 0);
    let lastErr: unknown;
    for (const url of urls) {
      try {
        return await withRetry(`${method} @ ${new URL(url).host}`, () =>
          this.q(async () => {
            const j = (await fetchJson(url, {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
            })) as { result?: T; error?: { code: number; message: string } };
            if (j.error) {
              const msg = `${j.error.code}: ${j.error.message}`;
              // Range / result-size errors are deterministic: let the caller split the window.
              if (/range|too many|more than|limit exceeded|10000 results|response size/i.test(j.error.message) && !/request limit reached|rate/i.test(j.error.message))
                throw new PermanentError(msg);
              throw new Error(msg);
            }
            return j.result as T;
          }),
        6);
      } catch (e) {
        if (e instanceof PermanentError) throw e;
        lastErr = e;
      }
    }
    throw lastErr;
  }

  async blockNumber() {
    return num(await this.call<string>('eth_blockNumber', []));
  }

  private tsCache = new Map<number, number>();
  async blockTs(n: number) {
    const hit = this.tsCache.get(n);
    if (hit !== undefined) return hit;
    const b = await this.call<{ timestamp: string }>('eth_getBlockByNumber', [hex(n), false]);
    const ts = num(b.timestamp);
    this.tsCache.set(n, ts);
    return ts;
  }

  async ethCall(to: string, data: string, block: number) {
    return this.call<string>('eth_call', [{ to, data }, hex(block)]);
  }

  /** eth_getLogs on the primary URL; splits the window in half if the node rejects its size. */
  async getLogs(addresses: string[], from: number, to: number, withTs = true): Promise<RawLog[]> {
    try {
      const logs = await this.call<
        { address: string; topics: `0x${string}`[]; data: `0x${string}`; blockNumber: string; logIndex: string; transactionHash: string; blockTimestamp?: string; removed?: boolean }[]
      >('eth_getLogs', [{ address: addresses, fromBlock: hex(from), toBlock: hex(to) }], { onlyPrimary: true });
      const out: RawLog[] = [];
      for (const l of logs) {
        if (l.removed) continue;
        const bn = num(l.blockNumber);
        out.push({
          address: l.address.toLowerCase(),
          topics: l.topics,
          data: l.data,
          blockNumber: bn,
          logIndex: num(l.logIndex),
          txHash: l.transactionHash.toLowerCase(),
          // Some nodes (arb1) send blockTimestamp "0x0": treat 0 as missing.
          ts: l.blockTimestamp && num(l.blockTimestamp) > 0 ? num(l.blockTimestamp) : withTs ? await this.blockTs(bn) : undefined,
        });
      }
      return out;
    } catch (e) {
      if (e instanceof PermanentError && to > from) {
        const mid = Math.floor((from + to) / 2);
        return [...(await this.getLogs(addresses, from, mid, withTs)), ...(await this.getLogs(addresses, mid + 1, to, withTs))];
      }
      throw e;
    }
  }
}

/* ---------------------------------------------------------------- Etherscan V2 */

export class Etherscan {
  // Free tier allows a few calls per second; stay well under it.
  private q = throttle(400);
  constructor(private apiKey: string, private chainId: number) {}

  private async request(params: Record<string, string | number>) {
    const u = new URL('https://api.etherscan.io/v2/api');
    u.searchParams.set('chainid', String(this.chainId));
    for (const [k, v] of Object.entries(params)) u.searchParams.set(k, String(v));
    u.searchParams.set('apikey', this.apiKey);
    return withRetry(`etherscan ${params.module}.${params.action} chain ${this.chainId}`, () =>
      this.q(async () => {
        const j = (await fetchJson(u.toString())) as { status: string; message: string; result: unknown };
        if (j.status === '1') return j.result;
        const detail = typeof j.result === 'string' ? j.result : j.message;
        if (/no records found/i.test(j.message) || (Array.isArray(j.result) && j.result.length === 0)) return [];
        if (/not supported for this chain|invalid api key|missing/i.test(detail)) throw new PermanentError(`Etherscan: ${detail}`);
        throw new Error(`Etherscan: ${j.message} ${detail}`);
      }),
    );
  }

  /**
   * All logs of one address in [from, to]. Etherscan returns at most 1000 rows per call, ordered by block,
   * so after a full page we continue from the last block seen (re-reading it) and de-duplicate.
   */
  async getLogs(address: string, from: number, to: number): Promise<RawLog[]> {
    const seen = new Map<string, RawLog>();
    let cursor = from;
    for (;;) {
      const rows = (await this.request({ module: 'logs', action: 'getLogs', address, fromBlock: cursor, toBlock: to, page: 1, offset: 1000 })) as {
        address: string; topics: `0x${string}`[]; data: `0x${string}`; blockNumber: string; logIndex: string; transactionHash: string; timeStamp: string;
      }[];
      for (const l of rows) {
        const r: RawLog = {
          address: l.address.toLowerCase(),
          topics: l.topics.filter(Boolean) as `0x${string}`[],
          data: l.data,
          blockNumber: num(l.blockNumber),
          logIndex: num(l.logIndex),
          txHash: l.transactionHash.toLowerCase(),
          ts: num(l.timeStamp),
        };
        seen.set(`${r.txHash}:${r.logIndex}`, r);
      }
      if (rows.length < 1000) break;
      const lastBlock = num(rows[rows.length - 1].blockNumber);
      if (lastBlock === cursor) throw new Error(`more than 1000 logs in block ${cursor}; cannot page`);
      cursor = lastBlock;
    }
    return [...seen.values()].sort((a, b) => a.blockNumber - b.blockNumber || a.logIndex - b.logIndex);
  }
}
