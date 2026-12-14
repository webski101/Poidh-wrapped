import type { Metadata } from 'next';
import { Page } from '@/components/ui';
import { addressUrl, BOUNTY_URL, CHAIN_KEYS, CHAINS, txUrl, type ChainKey } from '@/lib/chains';
import type { Fit } from '@/lib/checks';
import { getGlobal, getLegacy, getReconcile } from '@/lib/data';
import { dateTime, shortAddr } from '@/lib/format';
import { ARCHETYPES } from '@/lib/wrap';

export const metadata: Metadata = { title: 'method: how we count', description: 'exactly how poidh wrapped 2026 counts every number, where the data comes from, and how we checked it.' };

const H2 = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <h2 id={id} className="pixel scroll-mt-4 text-2xl">
    {children}
  </h2>
);
const Sec = ({ children }: { children: React.ReactNode }) => <section className="card flex flex-col gap-3 text-sm leading-relaxed">{children}</section>;
const fit = (f: Fit | undefined) => (f ? `${f.ok} / ${f.of}` : '—');
const pctStr = (x: number | null | undefined) => (x === null || x === undefined ? '—' : `${(100 * x).toFixed(1)}%`);

/** The counting rules, word for word. */
const RULES: [string, string][] = [
  ['Posted', 'BountyCreated where issuer = wallet'],
  ['Funded', 'BountyJoined where participant = wallet (exclude bounties they created themselves)'],
  ['ETH contributed (net)', 'joined amount + own bounty amounts − WithdrawFromOpenBounty − RefundClaimed − issuerRefund'],
  ['Claims submitted', 'ClaimCreated where issuer = wallet'],
  ['Claims won', 'ClaimAccepted where claimIssuer = wallet'],
  ['ETH earned', 'sum of ClaimAccepted.payout (after the fee). Show the fee separately'],
  ['Votes', 'VoteCast where voter = wallet, with weight and whether the vote matched the final result'],
];

const CHECK_LABELS: [keyof import('@/lib/checks').RuleChecks, string][] = [
  ['creatorNeverJoinsOwnBounty', 'creating a bounty emits no BountyJoined, and no creator joins their own bounty'],
  ['joinBalanceModel', 'pot after a join = pot before + amount (pot starts at BountyCreated.amount; withdrawals lower it)'],
  ['payoutPlusFeeIsPot', 'ClaimAccepted: payout + fee = bountyAmount = the whole pot'],
  ['feeIs2_5Percent', 'fee = 2.5% of the pot'],
  ['issuerRefundIsOwnStake', 'BountyCancelled.issuerRefund = the creator’s own stake (contributors get theirs via RefundClaimed)'],
  ['voteRule', 'VotingResolved: yes = issuer’s weight + Σ YES weights, no = Σ NO weights, passed = yes > no'],
];

export default function Method() {
  const g = getGlobal();
  const rec = getReconcile();
  const legacy = getLegacy();
  const chains = CHAIN_KEYS.filter((c) => g.chains[c]);
  const diffs = rec?.results.flatMap((r) => (r.differences ?? []).map((d) => ({ ...d, address: r.address }))) ?? [];

  return (
    <Page title="how we count" kicker="method">
      <nav className="card flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="contents">
        {[
          ['scope', 'what’s in'],
          ['rules', 'counting rules'],
          ['contract', 'contract behaviour'],
          ['standouts', 'standouts'],
          ['ranks', 'ranks & archetypes'],
          ['sources', 'data & completeness'],
          ['reconcile', 'vs poidh.xyz'],
          ['legacy', 'older contracts (v2, interim)'],
        ].map(([id, l]) => (
          <a key={id} href={`#${id}`} className="underline">
            {l}
          </a>
        ))}
      </nav>

      <Sec>
        <H2 id="scope">what’s in</H2>
        <p>
          every event emitted in 2026 (block time from <b>2026-01-01 00:00:00</b> to <b>2026-12-31 23:59:59 utc</b>) by the poidh contracts on ethereum, arbitrum and base: <b>v3</b>, plus the older <b>v2</b> and{' '}
          <b>interim</b> contracts that were still used in 2026 (see <a className="underline" href="#legacy">older contracts</a>). degen chain is not included. nothing comes from poidh’s api or a third-party indexer: we read the contract logs directly and decode them with poidh’s published abi.
        </p>
        <ul className="flex flex-col gap-1">
          {CHAIN_KEYS.map((c) => (
            <li key={c}>
              <b>{CHAINS[c].name.toLowerCase()}</b>:{' '}
              <a className="keep-case break-all underline" href={addressUrl(c, CHAINS[c].core)} target="_blank" rel="noreferrer">
                {CHAINS[c].core}
              </a>
              , first 2026 block {CHAINS[c].first2026Block.toLocaleString('en-US')}
              {g.chains[c]?.firstEvent && (
                <>
                  , first v3 event{' '}
                  <a className="underline" href={txUrl(c, g.chains[c].firstEvent!.tx)} target="_blank" rel="noreferrer">
                    {dateTime(Date.parse(g.chains[c].firstEvent!.time) / 1000)}
                  </a>
                </>
              )}
            </li>
          ))}
        </ul>
        <p>
          the first block of 2026 on each chain was found by binary search over block timestamps and verified (that block is in 2026, the one before it is in 2025). poidh.xyz bounty links use its frontend
          ids: contract id + {CHAIN_KEYS.map((c) => `${CHAINS[c].offset} on ${CHAINS[c].name.toLowerCase()}`).join(', ')}.
        </p>
        <p>
          we never call the contract’s list helpers (<code>getBounties</code>, <code>getClaimsByBountyId</code>, <code>getBountiesByUser</code>, <code>getClaimsByUser</code>). every number is built from
          event logs, so every number has a transaction behind it.
        </p>
      </Sec>

      <Sec>
        <H2 id="rules">counting rules</H2>
        <p>these are the rules, word for word. every stat on a wrap opens a receipts drawer with the transactions it was counted from.</p>
        <ul className="keep-case flex flex-col gap-2 font-mono">
          {RULES.map(([k, v]) => (
            <li key={k}>
              <b>{k}</b> = {v}
            </li>
          ))}
          <li>Every stat shows a &quot;receipts&quot; drawer listing its tx hashes, linked to etherscan / arbiscan / basescan</li>
        </ul>
        <p>notes:</p>
        <ul className="list-disc pl-5">
          <li>“funded” counts distinct bounties; a wallet that joined, withdrew and re-joined counts once. joining and then withdrawing still counts as funded, and the withdrawal comes off net eth.</li>
          <li>“own bounty amounts” is BountyCreated.amount for bounties the wallet posted. creating an open bounty emits no BountyJoined, so the creator’s stake is never counted twice.</li>
          <li>win rate = claims won ÷ claims submitted.</li>
          <li>
            a vote “matched” if its side (yes/no) equals the final VotingResolved.passed. votes in rounds that haven’t resolved yet are shown as pending. a vote is <b>deciding</b> if it was on the
            winning side and the result would have flipped without its weight.
          </li>
          <li>all eth figures come from event amounts in wei and are shown rounded; receipts carry exact amounts.</li>
        </ul>
      </Sec>

      <Sec>
        <H2 id="contract">contract behaviour, checked on every snapshot</H2>
        <p>the rules above rely on how the v3 contract behaves. instead of assuming, the snapshot re-checks each of these against every relevant event (fit / checked):</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b-2 border-white/60">
                <th className="py-1 pr-2">check</th>
                {chains.map((c) => (
                  <th key={c} className="py-1 pr-2 text-right">
                    {CHAINS[c].name.toLowerCase()}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CHECK_LABELS.map(([k, label]) => (
                <tr key={k} className="border-b border-white/20 last:border-0">
                  <td className="py-1 pr-2">{label}</td>
                  {chains.map((c) => (
                    <td key={c} className="py-1 pr-2 text-right font-bold">
                      {fit(g.ruleChecks?.[c]?.[k] as Fit)}
                    </td>
                  ))}
                </tr>
              ))}
              <tr>
                <td className="py-1 pr-2">votes that ended in an exact tie</td>
                {chains.map((c) => (
                  <td key={c} className="py-1 pr-2 text-right font-bold">
                    {g.ruleChecks?.[c]?.voteTies ?? '—'}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p>the voting window is 48 hours. the bounty creator’s yes weight is applied by the contract without a VoteCast event, so it isn’t anyone’s vote.</p>
      </Sec>

      <Sec>
        <H2 id="standouts">standout moments</H2>
        <ul className="list-disc pl-5">
          <li><b>fastest claim → accept</b>: the wallet’s won claim with the smallest ClaimAccepted time − ClaimCreated time.</li>
          <li><b>the vote that decided it</b>: a deciding vote (see above); if several, the one on the largest total vote weight.</li>
          <li><b>most contested</b>: of the bounties the wallet posted, funded or claimed on, the one with the most ClaimCreated events (ties: the earliest).</li>
          <li><b>first claim of the year</b>: the wallet’s earliest 2026 ClaimCreated.</li>
          <li><b>biggest win</b>: the largest ClaimAccepted.payout, with the claim’s proof image. <code>ipfs://</code> uris load through a public gateway; json metadata is followed to its <code>image</code> field.</li>
          <li><b>month heatmap</b>: posts, funds, claims, wins and votes grouped by utc month of the block.</li>
        </ul>
      </Sec>

      <Sec>
        <H2 id="ranks">ranks & archetypes</H2>
        <p>
          <b>top x%</b>: x = ⌈100 × (wallets with a strictly higher value + 1) ÷ all wallets active in 2026⌉, at least 1. ties share the better rank. a value of zero gets no badge. ranked on eth
          earned, bounties posted, claims submitted, eth funded into others’ bounties, and votes cast. population: {g.totals.wallets.toLocaleString('en-US')} wallets.
        </p>
        <p>archetype rules, checked in order (roles: post, fund, claim, vote):</p>
        <ol className="list-decimal pl-5">
          <li><b>{ARCHETYPES.degen.name.toLowerCase()}</b>: active in at least 3 of the 4 roles.</li>
          <li><b>{ARCHETYPES.juror.name.toLowerCase()}</b>: at least 3 votes, votes ≥ posts + funds, and votes ≥ claims.</li>
          <li><b>{ARCHETYPES.hunter.name.toLowerCase()}</b>: claims submitted &gt; posts + funds.</li>
          <li><b>{ARCHETYPES.patron.name.toLowerCase()}</b>: everyone else.</li>
        </ol>
      </Sec>

      <Sec>
        <H2 id="sources">data & completeness</H2>
        <p>
          a snapshot script fetches the logs, checks them and commits them to the repo every 6 hours (github actions, free for public repos) until january 1. last snapshot: <b>{dateTime(Date.parse(g.generatedAt) / 1000)}</b>.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="border-b-2 border-white/60">
                <th className="py-1 pr-2"><span className="sr-only">item</span></th>
                {chains.map((c) => (
                  <th key={c} className="py-1 pr-2">{CHAINS[c].name.toLowerCase()}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-white/20">
                <td className="py-1 pr-2">source</td>
                {chains.map((c) => <td key={c} className="keep-case py-1 pr-2">{g.chains[c].source}</td>)}
              </tr>
              <tr className="border-b border-white/20">
                <td className="py-1 pr-2">blocks</td>
                {chains.map((c) => <td key={c} className="py-1 pr-2">{g.chains[c].fromBlock.toLocaleString('en-US')} → {g.chains[c].lastBlock.toLocaleString('en-US')}</td>)}
              </tr>
              <tr className="border-b border-white/20">
                <td className="py-1 pr-2">events</td>
                {chains.map((c) => <td key={c} className="py-1 pr-2">{g.chains[c].events.toLocaleString('en-US')}</td>)}
              </tr>
              <tr className="border-b border-white/20">
                <td className="py-1 pr-2">bounties: events vs bountyCounter()</td>
                {chains.map((c) => {
                  const k = g.chains[c].completeness;
                  return <td key={c} className="py-1 pr-2">{k ? `${k.ok ? '✅' : '❌'} ids 0…${k.bountyCounter - 1} all present` : '—'}</td>;
                })}
              </tr>
              <tr className="border-b border-white/20">
                <td className="py-1 pr-2">claims: events vs claimCounter()</td>
                {chains.map((c) => {
                  const k = g.chains[c].completeness;
                  return <td key={c} className="py-1 pr-2">{k ? `${k.ok ? '✅' : '❌'} ids 1…${k.claimCounter - 1} all present` : '—'}</td>;
                })}
              </tr>
              <tr>
                <td className="py-1 pr-2">cross-check</td>
                {chains.map((c) => {
                  const x = g.chains[c].crossCheck;
                  return <td key={c} className="keep-case py-1 pr-2">{x ? `${x.ok ? '✅' : '❌'} ${x.primary} vs ${x.secondary} logs from ${x.source}` : '—'}</td>;
                })}
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          completeness: the snapshot fails (and the site keeps the previous data) unless every bounty id below bountyCounter() and every claim id below claimCounter() has its BountyCreated /
          ClaimCreated event. v3 bounty ids start at 0, claim ids at 1. on arbitrum, the etherscan log set is compared log-for-log with the chain’s own rpc.
        </p>
        <p>
          ens names are resolved with viem against public ethereum rpcs (forward, and reverse for display). no third-party ens api. all services used are free.
        </p>
      </Sec>

      <Sec>
        <H2 id="reconcile">checked against poidh.xyz</H2>
        {rec ? (
          <>
            <p>
              for the {rec.walletsFetched} most active wallets we compared our numbers with <code className="keep-case">{rec.source}</code> (v3 and v2, 2026, same block cutoff; poidh.xyz has no data for the interim contract): posted, funded, claims submitted,
              claims won and eth contributed.
            </p>
            <p className="pixel text-3xl">{pctStr(rec.matchRate)} match</p>
            <p>
              {rec.fieldsMatched} / {rec.fieldsCompared} fields identical · {rec.walletsFullyMatched} / {rec.walletsFetched} wallets match on every field · checked {dateTime(Date.parse(rec.generatedAt) / 1000)}
            </p>
            {rec.matchRateExcludingInterim != null && (
              <p>
                leaving out interim-contract items, which we count but poidh.xyz cannot show: <b>{pctStr(rec.matchRateExcludingInterim)}</b> ({rec.fieldsMatchedExcludingInterim} / {rec.fieldsCompared}{' '}
                fields, {rec.walletsFullyMatchedExcludingInterim} / {rec.walletsFetched} wallets).
              </p>
            )}
            <ul className="list-disc pl-5">
              {Object.entries(rec.perField).map(([f, v]) => (
                <li key={f}>
                  {f}: {v.matched} / {v.compared}
                </li>
              ))}
            </ul>
            <p>every difference, and why:</p>
            <ul className="flex flex-col gap-1">
              {Object.entries(rec.differenceReasons).map(([r, n]) => (
                <li key={r}>
                  <b>{n}× {r.replaceAll('_', ' ')}</b>: {rec.reasonGlossary[r]}
                </li>
              ))}
            </ul>
            {diffs.length > 0 && (
              <details>
                <summary className="cursor-pointer underline">all {diffs.length} differences with receipts</summary>
                <ul className="mt-2 flex flex-col gap-1 text-xs">
                  {diffs.map((d, i) => (
                    <li key={i}>
                      {shortAddr(d.address)} · {d.field} · {d.item} · {d.reason.replaceAll('_', ' ')}
                      {d.txUrl && (
                        <>
                          {' '}
                          · <a className="underline" href={d.txUrl} target="_blank" rel="noreferrer">tx ↗</a>
                        </>
                      )}
                      {d.poidhUrl && (
                        <>
                          {' '}
                          · <a className="underline" href={d.poidhUrl} target="_blank" rel="noreferrer">poidh ↗</a>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          <p>the reconcile report is generated with each snapshot and will appear here.</p>
        )}
      </Sec>

      <Sec>
        <H2 id="legacy">older contracts (counted)</H2>
        <p>
          before v3, the poidh frontend used a v2 contract and, from january 14 to 20 2026, an interim contract. their 2026 activity <b>is counted</b> in every wrap, total and leaderboard, with the same
          rules as v3. three details:
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>
            each contract numbers its own bounties and claims, so their ids are kept apart from v3 ids. v2 bounties link to their poidh.xyz page; interim bounties have no poidh.xyz page, so they link to
            the contract on the explorer.
          </li>
          <li>
            v2’s ClaimAccepted logs the fee but not the payout. v2 takes 2.5%, so payout = 39 × fee (checked onchain for the one 2026 v2 win: pot 0.001 Ξ, fee 0.000025 Ξ). v2’s BountyCancelled has
            no refund field: a v2 bounty has one funder, so the refund is the bounty amount. because these v2 values are filled in, the behaviour checks above run on v3 and interim events only.
          </li>
          <li>the interim contract’s VoteCast and VotingResolved don’t log the round; it is taken from the bounty’s latest VotingStarted.</li>
        </ul>
        {legacy ? (
          <>
            <ul className="flex flex-col gap-1">
              {legacy.contracts.map((c) => (
                <li key={c.chain + c.address + c.label}>
                  {CHAINS[c.chain as ChainKey].name.toLowerCase()} {c.label}{' '}
                  <a className="keep-case underline" href={addressUrl(c.chain as ChainKey, c.address)} target="_blank" rel="noreferrer">
                    {shortAddr(c.address)}
                  </a>
                  : <b>{c.events2026}</b> events in 2026
                </li>
              ))}
            </ul>
            {legacy.events.length > 0 && (
              <details>
                <summary className="cursor-pointer underline">all {legacy.events.length} events with tx links</summary>
                <ul className="mt-2 flex flex-col gap-1 text-xs">
                  {legacy.events.map((e) => (
                    <li key={e.tx + e.name}>
                      {dateTime(e.ts)} · {CHAINS[e.chain as ChainKey].name.toLowerCase()} {e.label} · {e.name}{' '}
                      <a className="underline" href={txUrl(e.chain as ChainKey, e.tx)} target="_blank" rel="noreferrer">tx ↗</a>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </>
        ) : (
          <p>—</p>
        )}
      </Sec>

      <p className="text-sm">
        built for{' '}
        <a className="underline" href={BOUNTY_URL}>
          poidh bounty #1592
        </a>
        . code and data are mit-licensed on{' '}
        <a className="underline" href="https://github.com/webski101/Poidh-wrapped">
          github
        </a>
        .
      </p>
    </Page>
  );
}
