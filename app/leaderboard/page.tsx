import type { Metadata } from 'next';
import Link from 'next/link';
import { Page, Who } from '@/components/ui';
import { getGlobal, getNames } from '@/lib/data';
import { eth } from '@/lib/format';

export const metadata: Metadata = { title: 'leaderboard', description: 'top poidh wallets of 2026 by eth earned, bounties posted, claims, funding and votes.' };

const BOARDS = {
  earners: { label: 'earners', value: 'eth earned (after fee)', count: 'claims won', isEth: true },
  posters: { label: 'posters', value: 'bounties posted', count: 'posted', isEth: false },
  claimers: { label: 'claimers', value: 'claims submitted', count: 'won', isEth: false },
  funders: { label: 'funders', value: 'eth into others’ bounties', count: 'bounties funded', isEth: true },
  patrons: { label: 'patrons', value: 'net eth put in', count: 'posted + funded', isEth: true },
  jurors: { label: 'jurors', value: 'votes cast', count: 'deciding votes', isEth: false },
} as const;
type Board = keyof typeof BOARDS;

export default async function Leaderboard({ searchParams }: { searchParams: Promise<{ board?: string }> }) {
  const { board: raw } = await searchParams;
  const board: Board = raw && raw in BOARDS ? (raw as Board) : 'earners';
  const g = getGlobal();
  const names = getNames();
  const b = BOARDS[board];
  const rows = g.leaderboard[board];
  return (
    <Page title="leaderboard" kicker="top 50 · 2026 · ethereum + arbitrum + base">
      <div className="flex flex-wrap gap-2" role="tablist">
        {(Object.keys(BOARDS) as Board[]).map((k) => (
          <Link key={k} href={`/leaderboard?board=${k}`} role="tab" aria-selected={k === board} className={`btn ${k === board ? 'btn-white' : 'btn-ghost'} !px-4 !py-1.5 text-sm`}>
            {BOARDS[k].label}
          </Link>
        ))}
      </div>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-white/60">
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">wallet</th>
              <th className="px-3 py-2 text-right">{b.value}</th>
              <th className="px-3 py-2 text-right">{b.count}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.address} className="border-b border-white/20 last:border-0">
                <td className="px-3 py-2 pixel">{i + 1}</td>
                <td className="px-3 py-2">
                  <Who address={r.address} names={names} />
                </td>
                <td className="px-3 py-2 text-right font-bold">{b.isEth ? `${eth(r.value)} Ξ` : r.value}</td>
                <td className="px-3 py-2 text-right">{r.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <p className="p-4">nobody yet.</p>}
      </div>
      <p className="text-xs text-white/85">
        ties keep snapshot order. every row opens that wallet’s wrap, where each number has its tx receipts. <Link className="underline" href="/method">how we count</Link>
      </p>
    </Page>
  );
}
