import type { Metadata } from 'next';
import Link from 'next/link';
import { Page } from '@/components/ui';
import { getNames, getWrap, summarize, type WrapSummary } from '@/lib/data';
import { resolveInput } from '@/lib/ens';
import { eth, pct, shortAddr } from '@/lib/format';
import { ARCHETYPES } from '@/lib/wrap';

type Props = { params: Promise<{ pair?: string[] }> };

async function side(raw: string) {
  const r = await resolveInput(decodeURIComponent(raw));
  const stored = r.address ? getWrap(r.address) : null;
  const name = r.ensName ?? (r.address ? (getNames()[r.address] ?? shortAddr(r.address)) : r.input);
  return { r, name, w: stored ? summarize(stored) : null };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { pair = [] } = await params;
  if (pair.length < 2) return { title: 'compare wraps', description: 'put two poidh wallets head to head for 2026.' };
  const [a, b] = await Promise.all([side(pair[0]), side(pair[1])]);
  return { title: `${a.name} vs ${b.name}`, description: `${a.name} vs ${b.name}: poidh 2026 head to head, with onchain receipts.` };
}

type Row = { label: string; get: (w: WrapSummary) => bigint | number; show: (w: WrapSummary) => string };
const ROWS: Row[] = [
  { label: 'bounties posted', get: (w) => w.posted.count, show: (w) => String(w.posted.count) },
  { label: 'bounties funded', get: (w) => w.funded.count, show: (w) => String(w.funded.count) },
  { label: 'net eth put in', get: (w) => BigInt(w.netContributed.wei), show: (w) => `${eth(w.netContributed.wei)} Ξ` },
  { label: 'claims submitted', get: (w) => w.claims.submitted, show: (w) => String(w.claims.submitted) },
  { label: 'claims won', get: (w) => w.claims.won, show: (w) => String(w.claims.won) },
  { label: 'win rate', get: (w) => Math.round((w.claims.winRate ?? 0) * 1000), show: (w) => pct(w.claims.winRate) },
  { label: 'eth earned', get: (w) => BigInt(w.earned.wei), show: (w) => `${eth(w.earned.wei)} Ξ` },
  { label: 'votes cast', get: (w) => w.votes.count, show: (w) => String(w.votes.count) },
];

export default async function Vs({ params }: Props) {
  const { pair = [] } = await params;
  if (pair.length < 2) return <VsForm a={pair[0] ? decodeURIComponent(pair[0]) : ''} />;
  const [A, B] = await Promise.all([side(pair[0]), side(pair[1])]);
  const missing = [A, B].filter((s) => !s.w);
  if (missing.length) {
    return (
      <Page title="can’t compare yet" kicker="vs">
        {missing.map((s) => (
          <p key={s.r.input} className="text-lg">
            <span className="keep-case font-bold">{s.name}</span>: {s.r.address ? 'no poidh activity in 2026 yet.' : (s.r.error ?? 'not an address or ens name')}
          </p>
        ))}
        <VsInputs a={pair[0] ? decodeURIComponent(pair[0]) : ''} b={pair[1] ? decodeURIComponent(pair[1]) : ''} />
      </Page>
    );
  }
  const a = A.w!, b = B.w!;
  let scoreA = 0, scoreB = 0;
  const rows = ROWS.map((row) => {
    const va = row.get(a), vb = row.get(b);
    const win = va > vb ? 'a' : vb > va ? 'b' : null;
    if (win === 'a') scoreA++;
    if (win === 'b') scoreB++;
    return { ...row, win };
  });
  const verdict = scoreA === scoreB ? 'dead even. rematch in 2027.' : `${scoreA > scoreB ? A.name : B.name} takes it, ${Math.max(scoreA, scoreB)}–${Math.min(scoreA, scoreB)}.`;
  const cell = (on: boolean) => `px-3 py-2 text-right ${on ? 'bg-poidh-red-deep font-bold' : ''}`;
  return (
    <Page title={`${A.name} vs ${B.name}`} kicker="poidh 2026, head to head">
      <p className="pixel text-2xl">{verdict}</p>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b-2 border-white/60">
              <th className="px-3 py-2 text-left"><span className="sr-only">stat</span></th>
              <th className="px-3 py-2 text-right"><Link className="keep-case underline" href={`/w/${A.r.ensName ?? A.r.address}`}>{A.name}</Link></th>
              <th className="px-3 py-2 text-right"><Link className="keep-case underline" href={`/w/${B.r.ensName ?? B.r.address}`}>{B.name}</Link></th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-white/20">
              <td className="px-3 py-2">archetype</td>
              <td className="px-3 py-2 text-right">{ARCHETYPES[a.archetype.key].emoji} {ARCHETYPES[a.archetype.key].name.toLowerCase()}</td>
              <td className="px-3 py-2 text-right">{ARCHETYPES[b.archetype.key].emoji} {ARCHETYPES[b.archetype.key].name.toLowerCase()}</td>
            </tr>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-white/20 last:border-0">
                <td className="px-3 py-2">{r.label}</td>
                <td className={cell(r.win === 'a')}>{r.show(a)}</td>
                <td className={cell(r.win === 'b')}>{r.show(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-white/85">each wallet’s full wrap has the tx receipts behind every number.</p>
      <VsInputs a="" b="" label="try another pair" />
    </Page>
  );
}

function VsInputs({ a, b, label = 'compare' }: { a: string; b: string; label?: string }) {
  const input = 'keep-case min-w-0 flex-1 rounded-full border-2 border-white bg-white px-5 py-3 text-base text-poidh-ink placeholder:text-poidh-ink/50';
  return (
    <form action="/go" method="get" className="flex flex-col gap-2">
      <label className="sr-only" htmlFor="vs-a">first wallet</label>
      <input id="vs-a" name="q" required defaultValue={a} placeholder="0x… or name.eth" autoComplete="off" autoCapitalize="off" spellCheck={false} className={input} />
      <label className="sr-only" htmlFor="vs-b">second wallet</label>
      <input id="vs-b" name="b" required defaultValue={b} placeholder="vs 0x… or name.eth" autoComplete="off" autoCapitalize="off" spellCheck={false} className={input} />
      <button className="btn btn-red" type="submit">{label} →</button>
    </form>
  );
}

function VsForm({ a }: { a: string }) {
  return (
    <Page title="you vs a friend" kicker="vs">
      <p className="text-lg">two wallets, eight stats, one winner. paste addresses or ens names.</p>
      <VsInputs a={a} b="" />
    </Page>
  );
}
