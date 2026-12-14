import Link from 'next/link';
import { SearchForm } from '@/components/SearchForm';
import { BOUNTY_URL } from '@/lib/chains';
import { getGlobal } from '@/lib/data';
import { eth } from '@/lib/format';

export default function Home() {
  const g = getGlobal();
  const t = g.totals;
  const stats = [
    { label: 'bounties posted', value: t.bountiesPosted.toLocaleString() },
    { label: 'claims submitted', value: t.claimsSubmitted.toLocaleString() },
    { label: 'eth paid to hunters', value: `${eth(t.ethPaidOutWei)} Ξ` },
    { label: 'wallets', value: t.wallets.toLocaleString() },
  ];
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-8 px-5 pb-10 pt-10 sm:pt-16">
      <header className="flex flex-col gap-3">
        <p className="text-sm font-bold tracking-widest text-white/90">pics or it didn’t happen</p>
        <h1 className="pixel text-5xl leading-[0.95] sm:text-7xl">
          poidh
          <br />
          wrapped <span className="text-poidh-red [text-shadow:3px_3px_0_white]">2026</span>
        </h1>
        <p className="max-w-xl text-lg text-white/95">
          your year of bounties, claims, wins and votes on ethereum, arbitrum and base. every number comes from the chain, and every number has receipts.
        </p>
      </header>

      <section className="card flex flex-col gap-3 p-4 sm:p-5">
        <SearchForm />
        <p className="text-xs text-white/85">no wallet connection, no sign-up. paste any address or ens name.</p>
      </section>

      <section aria-label="poidh 2026 so far" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="card p-3">
            <div className="pixel text-2xl sm:text-3xl">{s.value}</div>
            <div className="text-xs text-white/90">{s.label}</div>
          </div>
        ))}
      </section>

      <nav className="flex flex-wrap gap-3">
        <Link href="/all" className="btn btn-white">
          poidh 2026 recap
        </Link>
        <Link href="/leaderboard" className="btn btn-ghost">
          leaderboard
        </Link>
        <Link href="/vs" className="btn btn-ghost">
          compare two wallets
        </Link>
        <Link href="/method" className="btn btn-ghost">
          how we count
        </Link>
        <a href={BOUNTY_URL} className="btn btn-ghost">
          bounty #1592 ↗
        </a>
      </nav>
      <p className="text-xs text-white/80">data through {new Date(g.generatedAt).toUTCString().toLowerCase()}. refreshed every 6 hours until jan 1.</p>
    </main>
  );
}
