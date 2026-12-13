import type { Metadata } from 'next';
import Link from 'next/link';
import { Links, Page, Who } from '@/components/ui';
import { CHAINS, type ChainKey } from '@/lib/chains';
import { getGlobal, getNames, type Totals } from '@/lib/data';
import { duration, eth, MONTHS } from '@/lib/format';
import { embedMeta } from '@/lib/farcaster';
import { SITE_URL } from '@/lib/site';
import { ARCHETYPES, type ArchetypeKey } from '@/lib/wrap';

export const metadata: Metadata = {
  title: 'poidh’s 2026 recap',
  description: 'every bounty, claim, payout and vote on poidh in 2026 across ethereum, arbitrum and base.',
  openGraph: { images: [{ url: '/api/og/all?format=x', width: 1200, height: 675 }] },
  twitter: { card: 'summary_large_image', images: ['/api/og/all?format=x'] },
  other: embedMeta(`${SITE_URL}/api/og/all?format=fc`),
};

const ROWS: [keyof Totals, string, boolean][] = [
  ['bountiesPosted', 'bounties posted', false],
  ['ethPostedWei', 'eth posted by creators', true],
  ['joins', 'contributions to open bounties', false],
  ['ethJoinedWei', 'eth contributed', true],
  ['claimsSubmitted', 'claims submitted', false],
  ['claimsAccepted', 'claims accepted', false],
  ['ethPaidOutWei', 'eth paid to hunters (after fee)', true],
  ['feesWei', 'protocol fees', true],
  ['bountiesCancelled', 'bounties cancelled', false],
  ['votingRounds', 'voting rounds', false],
  ['votesCast', 'votes cast', false],
  ['wallets', 'wallets', false],
];

const MONTH_EVENTS = ['BountyCreated', 'BountyJoined', 'ClaimCreated', 'ClaimAccepted', 'VoteCast'];

export default function All() {
  const g = getGlobal();
  const names = getNames();
  const h = g.highlights ?? {};
  const chains = Object.keys(g.byChain) as ChainKey[];
  const fmt = (k: keyof Totals, isEth: boolean, t: Totals) => (isEth ? `${eth(String(t[k]))} Ξ` : Number(t[k]).toLocaleString('en-US'));
  const monthTotals = MONTHS.map((_, i) => {
    const m = g.months[`2026-${String(i + 1).padStart(2, '0')}`] ?? {};
    return MONTH_EVENTS.reduce((s, k) => s + (m[k] ?? 0), 0);
  });
  const maxMonth = Math.max(1, ...monthTotals);
  const totalArch = Object.values(g.archetypes).reduce((a, b) => a + b, 0) || 1;
  const updated = new Date(g.generatedAt).toISOString().slice(0, 10);

  return (
    <Page title="poidh’s 2026" kicker={`the whole year, onchain · data as of ${updated}`}>
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          [g.totals.bountiesPosted.toLocaleString('en-US'), 'bounties'],
          [g.totals.claimsSubmitted.toLocaleString('en-US'), 'claims'],
          [`${eth(g.totals.ethPaidOutWei, { decimals: 2 })} Ξ`, 'paid to hunters'],
          [g.totals.wallets.toLocaleString('en-US'), 'wallets'],
        ].map(([v, l]) => (
          <div key={l} className="card">
            <div className="pixel text-3xl">{v}</div>
            <div className="text-sm">{l}</div>
          </div>
        ))}
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="pixel text-2xl">moments of the year</h2>
        <ul className="flex flex-col gap-3">
          {h.biggestPayout && (
            <li className="flex gap-3">
              {h.biggestPayout.media?.type === 'image' && h.biggestPayout.media.url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={h.biggestPayout.media.url} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-20 w-20 shrink-0 rounded-lg border-2 border-white object-cover" />
              )}
              <div>
                <b>💰 biggest payout:</b> {eth(h.biggestPayout.payout)} Ξ to <Who address={h.biggestPayout.who!} names={names} /> for “{h.biggestPayout.title}” <Links chain={h.biggestPayout.chain} bountyId={h.biggestPayout.bountyId} tx={h.biggestPayout.tx} />
              </div>
            </li>
          )}
          {h.biggestBounty && (
            <li>
              <b>🏦 biggest bounty posted:</b> {eth(h.biggestBounty.amount)} Ξ by <Who address={h.biggestBounty.who!} names={names} />, “{h.biggestBounty.title}” <Links chain={h.biggestBounty.chain} bountyId={h.biggestBounty.bountyId} tx={h.biggestBounty.tx} />
            </li>
          )}
          {h.mostContested && (
            <li>
              <b>🥊 most contested:</b> {h.mostContested.claims} claims on “{h.mostContested.title}” <Links chain={h.mostContested.chain} bountyId={h.mostContested.bountyId} tx={h.mostContested.tx} />
            </li>
          )}
          {h.mostCrowdfunded && (
            <li>
              <b>🤝 most crowdfunded:</b> {h.mostCrowdfunded.contributors} contributors chipped in on “{h.mostCrowdfunded.title}” <Links chain={h.mostCrowdfunded.chain} bountyId={h.mostCrowdfunded.bountyId} tx={h.mostCrowdfunded.tx} />
            </li>
          )}
          {h.fastestWin && (
            <li>
              <b>⚡ fastest win:</b> {duration(h.fastestWin.seconds)} from claim to payout, by <Who address={h.fastestWin.who!} names={names} /> on “{h.fastestWin.title}” <Links chain={h.fastestWin.chain} bountyId={h.fastestWin.bountyId} tx={h.fastestWin.tx} />
            </li>
          )}
          {h.closestVote && (
            <li>
              <b>⚖️ closest vote:</b> {eth(h.closestVote.yes)} Ξ yes vs {eth(h.closestVote.no)} Ξ no on “{h.closestVote.title}” ({h.closestVote.passed ? 'passed' : 'rejected'}) <Links chain={h.closestVote.chain} bountyId={h.closestVote.bountyId} tx={h.closestVote.tx} />
            </li>
          )}
          {h.busiestDay && (
            <li>
              <b>📅 busiest day:</b> {new Date(h.busiestDay.date).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' }).toLowerCase()}, with {h.busiestDay.events} onchain events
            </li>
          )}
        </ul>
      </section>

      <section className="card flex flex-col gap-3">
        <h2 className="pixel text-2xl">month by month</h2>
        <div className="flex h-40 items-end gap-1.5" role="img" aria-label={`posts, joins, claims, wins and votes per month: ${monthTotals.map((n, i) => `${MONTHS[i]} ${n}`).join(', ')}`}>
          {monthTotals.map((n, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <span className="text-[10px]">{n}</span>
              <div className="w-full rounded-t border-2 border-white bg-poidh-red" style={{ height: `${Math.max(2, (100 * n) / maxMonth)}px` }} />
              <span className="text-[10px]">{MONTHS[i]}</span>
            </div>
          ))}
        </div>
        <p className="text-xs text-white/85">posts, contributions, claims, wins and votes per utc month.</p>
      </section>

      <section className="card overflow-x-auto">
        <h2 className="pixel mb-3 text-2xl">by chain</h2>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-white/60">
              <th className="py-2 pr-2"><span className="sr-only">stat</span></th>
              <th className="py-2 pr-2 text-right">all</th>
              {chains.map((c) => (
                <th key={c} className="py-2 pr-2 text-right">{CHAINS[c].name.toLowerCase()}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([k, label, isEth]) => (
              <tr key={k} className="border-b border-white/20 last:border-0">
                <td className="py-1.5 pr-2">{label}</td>
                <td className="py-1.5 pr-2 text-right font-bold">{fmt(k, isEth, g.totals)}</td>
                {chains.map((c) => (
                  <td key={c} className="py-1.5 pr-2 text-right">{fmt(k, isEth, g.byChain[c])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-white/85">a wallet active on several chains counts once in “all”.</p>
      </section>

      <section className="card flex flex-col gap-2">
        <h2 className="pixel text-2xl">archetypes</h2>
        {(Object.keys(ARCHETYPES) as ArchetypeKey[]).map((k) => {
          const n = g.archetypes[k] ?? 0;
          return (
            <div key={k} className="flex items-center gap-3">
              <span className="w-48 shrink-0">
                {ARCHETYPES[k].emoji} {ARCHETYPES[k].name.toLowerCase()}
              </span>
              <div className="h-4 rounded bg-white" style={{ width: `${(70 * n) / totalArch}%` }} />
              <span className="text-sm">{n}</span>
            </div>
          );
        })}
      </section>

      <section className="flex flex-wrap gap-2">
        <Link href="/" className="btn btn-red">see your own wrap →</Link>
        <a className="btn btn-white" href={`https://x.com/intent/post?text=${encodeURIComponent('poidh’s 2026, onchain. every number has a receipt.')}&url=${encodeURIComponent(`${SITE_URL}/all`)}`} target="_blank" rel="noreferrer">share on x</a>
        <a className="btn btn-ghost" href={`https://farcaster.xyz/~/compose?text=${encodeURIComponent('poidh’s 2026, onchain. every number has a receipt.')}&embeds[]=${encodeURIComponent(`${SITE_URL}/all`)}`} target="_blank" rel="noreferrer">cast on farcaster</a>
      </section>
    </Page>
  );
}
