'use client';

import { useEffect, useState } from 'react';

type R = {
  chain: string; chainName: string; explorer: string; tx: string; txUrl: string; ts: number; label: string;
  amount?: string; bountyUrl?: string; frontendBountyId?: number; claimId?: number;
  support?: boolean; weight?: string; outcome?: string; decisive?: boolean;
};

const fmtEth = (wei?: string) => {
  if (!wei) return '';
  const n = Number(BigInt(wei)) / 1e18;
  return `${n.toLocaleString('en-US', { maximumFractionDigits: n >= 1 ? 3 : 5 })} Ξ`;
};
const fmtDate = (ts: number) => new Date(ts * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).toLowerCase();

/** "receipts" button + bottom-sheet drawer listing every tx behind one stat. */
export function Receipts({ address, stat, title, count }: { address: string; stat: string; title: string; count?: number }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<R[] | null>(null);

  useEffect(() => {
    if (!open || rows) return;
    fetch(`/api/receipts/${address}?stat=${stat}`)
      .then((r) => r.json())
      .then((j) => setRows(j.receipts ?? []))
      .catch(() => setRows([]));
  }, [open, rows, address, stat]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  if (count === 0) return null;
  return (
    <>
      <button
        type="button"
        data-no-advance
        onClick={(e) => {
          e.stopPropagation();
          setOpen(true);
        }}
        className="inline-flex items-center gap-1 rounded-full border border-white/80 bg-white/15 px-3 py-1 text-xs font-bold hover:bg-white/25"
      >
        🧾 receipts{count !== undefined ? ` (${count})` : ''}
      </button>
      {open && (
        <div data-no-advance className="fixed inset-0 z-50 flex items-end justify-center bg-poidh-ink/60" onClick={() => setOpen(false)} role="dialog" aria-modal="true" aria-label={`receipts: ${title}`}>
          <div className="max-h-[80dvh] w-full max-w-lg overflow-hidden rounded-t-3xl border-2 border-white bg-poidh-blue shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-white/40 px-5 py-3">
              <h3 className="text-sm font-bold">🧾 {title}</h3>
              <button type="button" onClick={() => setOpen(false)} className="rounded-full px-2 text-lg" aria-label="close receipts">
                ✕
              </button>
            </div>
            <ul className="max-h-[68dvh] divide-y divide-white/20 overflow-y-auto px-5 py-2 text-sm">
              {!rows && <li className="py-3 text-white/80">loading receipts…</li>}
              {rows?.length === 0 && <li className="py-3 text-white/80">no receipts.</li>}
              {rows?.map((r) => (
                <li key={`${r.tx}-${r.label}`} className="flex flex-col gap-1 py-3">
                  <div className="flex justify-between gap-3">
                    <span className="font-bold">{r.label}</span>
                    {r.amount && <span className="shrink-0 tabular-nums">{fmtEth(r.amount)}</span>}
                  </div>
                  {r.weight && (
                    <div className="text-xs text-white/85">
                      voted {r.support ? 'yes' : 'no'} · weight {fmtEth(r.weight)} · {r.outcome === 'pending' ? 'vote not resolved yet' : r.outcome === 'matched' ? 'matched the result' : 'did not match the result'}
                      {r.decisive ? ' · decided it ⚖️' : ''}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-x-3 text-xs text-white/85">
                    <span>{fmtDate(r.ts)}</span>
                    <span>{r.chainName}</span>
                    <a className="keep-case underline" href={r.txUrl} target="_blank" rel="noreferrer">
                      {r.explorer}: {r.tx.slice(0, 10)}…
                    </a>
                    {r.bountyUrl && (
                      <a className="underline" href={r.bountyUrl} target="_blank" rel="noreferrer">
                        poidh bounty #{r.frontendBountyId}
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </>
  );
}
