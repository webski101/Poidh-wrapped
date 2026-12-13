import Link from 'next/link';
import { bountyUrl, CHAINS, txUrl, type ChainKey } from '@/lib/chains';
import { shortAddr } from '@/lib/format';

export function Page({ children, title, kicker }: { children: React.ReactNode; title: string; kicker?: string }) {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-6 px-5 pb-10 pt-6">
      <nav className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        <Link href="/" className="pixel text-lg">
          poidh wrapped <span className="text-poidh-red">2026</span>
        </Link>
        <span className="flex-1" />
        <Link href="/all" className="underline">recap</Link>
        <Link href="/leaderboard" className="underline">leaderboard</Link>
        <Link href="/vs" className="underline">vs</Link>
        <Link href="/method" className="underline">method</Link>
      </nav>
      <header className="flex flex-col gap-2">
        {kicker && <p className="text-sm font-bold tracking-widest text-white/90">{kicker}</p>}
        <h1 className="pixel text-4xl leading-tight sm:text-5xl">{title}</h1>
      </header>
      {children}
    </main>
  );
}

/** A wallet: its ENS name (if any) or short address, linking to its wrap. */
export function Who({ address, names }: { address: string; names: Record<string, string> }) {
  const n = names[address.toLowerCase()];
  return (
    <Link href={`/w/${n ?? address}`} className={`underline ${n ? 'keep-case' : ''}`}>
      {n ?? shortAddr(address)}
    </Link>
  );
}

export function Links({ chain, bountyId, tx }: { chain: ChainKey; bountyId?: number; tx?: string }) {
  return (
    <span className="inline-flex gap-3 text-xs">
      {bountyId !== undefined && (
        <a className="underline" href={bountyUrl(chain, bountyId)} target="_blank" rel="noreferrer">
          bounty ↗
        </a>
      )}
      {tx && (
        <a className="underline" href={txUrl(chain, tx)} target="_blank" rel="noreferrer">
          {CHAINS[chain].explorerName.toLowerCase()} ↗
        </a>
      )}
    </span>
  );
}
