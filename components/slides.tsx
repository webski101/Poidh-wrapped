/* The nine wrap slides. Server components; only the receipts drawers and share buttons are client islands. */
import { bountyUrl, CHAINS, isOnPoidh, txUrl, type ChainKey } from '@/lib/chains';
import type { WrapSummary } from '@/lib/data';
import { date, duration, eth, MONTHS, pct } from '@/lib/format';
import { ARCHETYPES } from '@/lib/wrap';
import { Receipts } from './Receipts';

type P = { w: WrapSummary; name: string };

const Kicker = ({ children }: { children: React.ReactNode }) => <p className="text-sm font-bold tracking-widest text-white/90">{children}</p>;
const Big = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => <div className={`pixel pop text-5xl leading-none sm:text-6xl ${className}`}>{children}</div>;

function Stat({ value, label, children }: { value: React.ReactNode; label: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-white/12 p-4">
      <Big className="text-4xl sm:text-5xl">{value}</Big>
      <div className="text-sm text-white/95">{label}</div>
      {children && <div className="mt-1">{children}</div>}
    </div>
  );
}

function ChainChip({ chain }: { chain: ChainKey }) {
  const color = chain === 'base' ? 'bg-[#0052ff]' : chain === 'arbitrum' ? 'bg-[#213147]' : 'bg-[#4c66d6]';
  return <span className={`rounded-full border-2 border-white px-3 py-1 text-sm font-bold ${color}`}>{CHAINS[chain].name.toLowerCase()}</span>;
}

export function IntroSlide({ w, name }: P) {
  return (
    <div className="flex flex-1 flex-col justify-between gap-6">
      <Kicker>poidh wrapped 2026</Kicker>
      <div className="flex flex-col gap-4">
        <p className="text-2xl">gm,</p>
        <h1 className="pixel keep-case break-words text-4xl leading-tight sm:text-5xl">{name}</h1>
        <p className="text-lg">this is your 2026 on poidh. {w.eventCount.toLocaleString()} onchain moves, and every single one has a receipt.</p>
        <div className="flex flex-wrap gap-2">
          {w.chains.map((c) => (
            <ChainChip key={c} chain={c} />
          ))}
        </div>
      </div>
      <p className="text-sm text-white/85">tap or swipe →</p>
    </div>
  );
}

export function PostedSlide({ w }: P) {
  const none = w.posted.count === 0 && w.funded.count === 0;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Kicker>you put eth on the line</Kicker>
      {none ? (
        <p className="text-xl">you didn’t post or fund a bounty in 2026. pure hunter energy 📸</p>
      ) : (
        <>
          <Stat value={w.posted.count} label={`bounties posted · ${eth(w.posted.wei)} Ξ`}>
            <Receipts address={w.address} stat="posted" title="bounties posted" count={w.posted.count} />
          </Stat>
          <Stat value={w.funded.count} label={`bounties funded (not your own) · ${eth(w.funded.wei)} Ξ`}>
            <Receipts address={w.address} stat="funded" title="bounties funded" count={w.funded.count} />
          </Stat>
        </>
      )}
      <div className="rounded-2xl border-2 border-white bg-poidh-red-deep p-4">
        <div className="text-sm font-bold">net eth you put in</div>
        <Big>{eth(w.netContributed.wei)} Ξ</Big>
        <p className="mt-2 text-xs text-white/95">
          joined {eth(w.netContributed.joinedWei)} + own bounties {eth(w.netContributed.ownBountyWei)} − withdrawn {eth(w.netContributed.withdrawnWei)} − refunds {eth(w.netContributed.refundedWei)} − cancelled{' '}
          {eth(w.netContributed.issuerRefundWei)}
        </p>
        <div className="mt-2">
          <Receipts address={w.address} stat="net" title="net eth put in" />
        </div>
      </div>
    </div>
  );
}

export function ClaimsSlide({ w }: P) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Kicker>pics or it didn’t happen</Kicker>
      {w.claims.submitted === 0 ? (
        <p className="text-xl">no claims this year. you were the one handing out the eth 💸</p>
      ) : (
        <>
          <Stat value={w.claims.submitted} label="claims submitted">
            <Receipts address={w.address} stat="claims" title="claims submitted" count={w.claims.submitted} />
          </Stat>
          <Stat value={w.claims.won} label="claims won">
            <Receipts address={w.address} stat="won" title="claims won" count={w.claims.won} />
          </Stat>
          <div className="rounded-2xl border-2 border-white bg-white p-4 text-poidh-blue-deep">
            <div className="text-sm font-bold">win rate</div>
            <Big>{pct(w.claims.winRate)}</Big>
          </div>
        </>
      )}
    </div>
  );
}

export function EarnedSlide({ w }: P) {
  const b = w.standouts.biggestWin;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Kicker>you got paid</Kicker>
      <div>
        <Big>{eth(w.earned.wei)} Ξ</Big>
        <p className="mt-2 text-sm">earned after poidh’s 2.5% fee ({eth(w.earned.feeWei)} Ξ in fees)</p>
        <div className="mt-2">
          <Receipts address={w.address} stat="earned" title="eth earned" count={w.claims.won} />
        </div>
      </div>
      {b ? (
        <figure className="flex flex-col gap-2 rounded-2xl bg-white/12 p-3">
          <figcaption className="text-sm font-bold">biggest win · {eth(b.payout)} Ξ</figcaption>
          {b.media?.type === 'image' && b.media.url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={b.media.url} alt={`proof for “${b.title}”`} loading="lazy" referrerPolicy="no-referrer" className="max-h-64 w-full rounded-xl border-2 border-white object-cover" />
          ) : b.media?.type === 'video' && b.media.url ? (
            <video src={b.media.url} className="max-h-64 w-full rounded-xl border-2 border-white" muted playsInline controls preload="none" />
          ) : null}
          <div className="text-base">“{b.title}”</div>
          <div className="flex flex-wrap gap-3 text-xs">
            <a className="underline" href={bountyUrl(b.chain, b.bountyId)} target="_blank" rel="noreferrer">
              {isOnPoidh(b.chain, b.bountyId) ? 'see the bounty on poidh ↗' : 'see the bounty contract ↗'}
            </a>
            <a className="underline" href={txUrl(b.chain, b.tx)} target="_blank" rel="noreferrer">
              {CHAINS[b.chain].explorerName.toLowerCase()} tx ↗
            </a>
          </div>
        </figure>
      ) : (
        <p className="text-lg">no wins yet this year. the next bounty has your name on it.</p>
      )}
    </div>
  );
}

function Moment({ emoji, title, children, chain, bountyId, tx }: { emoji: string; title: string; children: React.ReactNode; chain: ChainKey; bountyId: number; tx: string }) {
  return (
    <li className="flex gap-3 rounded-2xl bg-white/12 p-3">
      <span className="text-2xl" aria-hidden>
        {emoji}
      </span>
      <div className="flex min-w-0 flex-col gap-1">
        <div className="text-xs font-bold tracking-wider text-white/90">{title}</div>
        <div className="text-base">{children}</div>
        <div className="flex gap-3 text-xs">
          <a className="underline" href={bountyUrl(chain, bountyId)} target="_blank" rel="noreferrer">
            bounty ↗
          </a>
          <a className="underline" href={txUrl(chain, tx)} target="_blank" rel="noreferrer">
            tx ↗
          </a>
        </div>
      </div>
    </li>
  );
}

export function MomentsSlide({ w }: P) {
  const s = w.standouts;
  const any = s.fastestWin || s.decidingVote || s.mostContested || s.firstClaim;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Kicker>standout moments</Kicker>
      {!any && <p className="text-lg">your standout moments are still loading… in 2027. go claim something.</p>}
      <ul className="flex flex-col gap-3">
        {s.fastestWin && (
          <Moment emoji="⚡" title="fastest claim → accept" chain={s.fastestWin.chain} bountyId={s.fastestWin.bountyId} tx={s.fastestWin.tx2 ?? s.fastestWin.tx}>
            <span className="pixel text-2xl">{duration(s.fastestWin.seconds)}</span> from claim to payout on “{s.fastestWin.title}”
          </Moment>
        )}
        {s.decidingVote && (
          <Moment emoji="⚖️" title="the vote that decided it" chain={s.decidingVote.chain} bountyId={s.decidingVote.bountyId} tx={s.decidingVote.tx}>
            your {s.decidingVote.support ? 'yes' : 'no'} ({eth(s.decidingVote.weight)} Ξ of weight) swung “{s.decidingVote.title}”: final {eth(s.decidingVote.yes)} yes vs {eth(s.decidingVote.no)} no
          </Moment>
        )}
        {s.mostContested && (
          <Moment emoji="🥊" title="most contested bounty you were in" chain={s.mostContested.chain} bountyId={s.mostContested.bountyId} tx={s.mostContested.tx}>
            <span className="pixel text-2xl">{s.mostContested.claims}</span> claims on “{s.mostContested.title}” (you {s.mostContested.role} it)
          </Moment>
        )}
        {s.firstClaim && (
          <Moment emoji="🥇" title="first claim of the year" chain={s.firstClaim.chain} bountyId={s.firstClaim.bountyId} tx={s.firstClaim.tx}>
            “{s.firstClaim.title}” on {date(s.firstClaim.ts)}
          </Moment>
        )}
      </ul>
    </div>
  );
}

export function HeatmapSlide({ w }: P) {
  const max = Math.max(1, ...w.months.map((m) => m.total));
  const best = w.months.reduce((b, m, k) => (m.total > w.months[b].total ? k : b), 0);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Kicker>your year, month by month</Kicker>
      <div className="grid grid-cols-4 gap-2" role="img" aria-label={`activity by month: ${w.months.map((m, k) => `${MONTHS[k]} ${m.total}`).join(', ')}`}>
        {w.months.map((m, k) => {
          const a = m.total / max;
          return (
            <div
              key={k}
              className="flex aspect-square flex-col items-center justify-center rounded-xl border-2 border-white"
              style={{ background: m.total ? `rgb(241 94 95 / ${0.25 + 0.75 * a})` : 'rgb(255 255 255 / 0.08)' }}
              title={`${MONTHS[k]}: ${m.posted} posted, ${m.funded} funded, ${m.claims} claims, ${m.wins} wins, ${m.votes} votes`}
            >
              <span className="text-xs font-bold">{MONTHS[k]}</span>
              <span className="pixel text-2xl">{m.total}</span>
            </div>
          );
        })}
      </div>
      {w.months[best].total > 0 && (
        <p className="text-lg">
          busiest month: <span className="pixel">{MONTHS[best]}</span> with {w.months[best].total} moves
        </p>
      )}
      <p className="text-xs text-white/85">counts posts, funds, claims, wins and votes by their block timestamp (utc).</p>
    </div>
  );
}

const METRIC_LABEL: Record<string, string> = { earned: 'earners', posted: 'posters', claims: 'claimers', funded: 'funders', votes: 'jurors' };

export function RankSlide({ w }: P) {
  const rows = Object.entries(w.percentiles).filter(([, v]) => v !== null) as [string, number][];
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Kicker>how you stack up</Kicker>
      <p className="text-sm">against all {w.population.toLocaleString()} wallets active on poidh in 2026</p>
      {rows.length === 0 && <p className="text-lg">no ranks yet. every legend starts somewhere.</p>}
      <ul className="flex flex-col gap-3">
        {rows
          .sort((a, b) => a[1] - b[1])
          .map(([m, v]) => (
            <li key={m} className="flex items-baseline justify-between rounded-2xl bg-white/12 px-4 py-3">
              <span className="text-lg">of {METRIC_LABEL[m]}</span>
              <span className="pixel text-3xl">top {v}%</span>
            </li>
          ))}
      </ul>
    </div>
  );
}

export function ArchetypeSlide({ w }: P) {
  const a = ARCHETYPES[w.archetype.key];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <Kicker>your poidh archetype</Kicker>
      <div className="pop text-8xl" aria-hidden>
        {a.emoji}
      </div>
      <h2 className="pixel text-4xl sm:text-5xl">{a.name.toLowerCase()}</h2>
      <p className="text-lg">{a.tagline}</p>
      <p className="text-xs text-white/85">why: {w.archetype.reason}</p>
    </div>
  );
}

export function shareText(w: WrapSummary, name: string) {
  const a = ARCHETYPES[w.archetype.key];
  const bits = [
    w.posted.count && `posted ${w.posted.count}`,
    w.claims.submitted && `${w.claims.submitted} claims`,
    w.claims.won && `won ${w.claims.won}`,
    w.earned.wei !== '0' && `earned ${eth(w.earned.wei)} Ξ`,
  ].filter(Boolean);
  return `my poidh wrapped 2026: ${a.emoji} ${a.name.toLowerCase()}${bits.length ? ` · ${bits.join(' · ')}` : ''}. every number has an onchain receipt. what’s yours?`;
}

export function ShareSlide({ w, name, url }: P & { url: string }) {
  const text = shareText(w, name);
  const x = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  const fc = `https://farcaster.xyz/~/compose?text=${encodeURIComponent(text)}&embeds[]=${encodeURIComponent(url)}`;
  const png = (f: 'x' | 'fc') => `/api/og/${w.address}?format=${f}&download=1`;
  return (
    <div className="flex flex-1 flex-col gap-4">
      <Kicker>share your wrap</Kicker>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/og/${w.address}?format=x`} width={1200} height={675} alt={`poidh wrapped 2026 card for ${name}`} className="w-full rounded-xl border-2 border-white" />
      <div className="grid grid-cols-2 gap-2">
        <a className="btn btn-white" href={x} target="_blank" rel="noreferrer">
          share on x
        </a>
        <a className="btn btn-red" href={fc} target="_blank" rel="noreferrer">
          cast on farcaster
        </a>
        <a className="btn btn-ghost" href={png('x')} download={`poidh-wrapped-2026-${w.address.slice(0, 8)}-x.png`}>
          ↓ png 1200×675
        </a>
        <a className="btn btn-ghost" href={png('fc')} download={`poidh-wrapped-2026-${w.address.slice(0, 8)}-fc.png`}>
          ↓ png 1200×800
        </a>
      </div>
      <div className="flex flex-wrap gap-3 text-sm">
        <a className="underline" href="/">
          wrap another wallet
        </a>
        <a className="underline" href={`/vs/${w.address}`}>
          compare with a friend
        </a>
        <a className="underline" href="/method">
          how we count
        </a>
      </div>
    </div>
  );
}
