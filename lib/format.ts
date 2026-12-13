import { formatEther } from 'viem';

/** "0.0123" style ETH with a sensible number of decimals for a big, readable number. */
export function eth(wei: string | bigint, opts: { decimals?: number } = {}): string {
  const v = typeof wei === 'bigint' ? wei : BigInt(wei || '0');
  const n = Number(formatEther(v < 0n ? -v : v));
  const d = opts.decimals ?? (n === 0 ? 0 : n >= 10 ? 2 : n >= 1 ? 3 : n >= 0.01 ? 4 : 5);
  const s = n.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });
  return (v < 0n ? '−' : '') + s;
}

export const shortAddr = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`;

export function duration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  if (seconds < 86400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.round((seconds % 3600) / 60);
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  const d = Math.floor(seconds / 86400);
  const h = Math.round((seconds % 86400) / 3600);
  return h ? `${d}d ${h}h` : `${d}d`;
}

export const date = (ts: number) => new Date(ts * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toLowerCase();
export const dateTime = (ts: number) =>
  new Date(ts * 1000).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }).toLowerCase() + ' utc';

export const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

export const pct = (x: number | null) => (x === null ? '—' : `${Math.round(x * 100)}%`);
