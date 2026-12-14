/* Share-card rendering for next/og (Satori: flexbox only, inline styles). Sized for X (1200×675) and Farcaster (1200×800, 3:2). */
import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import type { WrapSummary } from './data';
import { eth, MONTHS } from './format';
import { SITE_URL } from './site';
import { ARCHETYPES } from './wrap';

export type Format = 'x' | 'fc';
export const SIZES: Record<Format, { width: number; height: number }> = { x: { width: 1200, height: 675 }, fc: { width: 1200, height: 800 } };
export const parseFormat = (s: string | null): Format => (s === 'fc' ? 'fc' : 'x');

const BLUE = '#2a81d5';
const SKY = '#70aae2';
const RED = '#f15e5f';
const BLUE_DEEP = '#1d69b5';
const HOST = SITE_URL.replace(/^https?:\/\//, '');

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: 'normal' }[]> | null = null;
function loadFonts() {
  const dir = path.join(process.cwd(), 'assets', 'fonts');
  fonts ??= Promise.all([
    readFile(path.join(dir, 'GeistMono-Regular.ttf')).then((data) => ({ name: 'Geist Mono', data, weight: 400 as const, style: 'normal' as const })),
    readFile(path.join(dir, 'GeistMono-Bold.ttf')).then((data) => ({ name: 'Geist Mono', data, weight: 700 as const, style: 'normal' as const })),
    readFile(path.join(dir, 'PixeloidSans-Regular.ttf')).then((data) => ({ name: 'Pixeloid', data, weight: 400 as const, style: 'normal' as const })),
  ]);
  return fonts;
}

/** Inline a proof image as a data URL so a slow gateway can't break the card; skip it if it's not a small jpeg/png/gif. */
export async function inlineImage(url: string | null | undefined, timeoutMs = 3500): Promise<string | null> {
  if (!url) return null;
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const type = r.headers.get('content-type')?.split(';')[0] ?? '';
    if (!r.ok || !/^image\/(jpeg|png|gif)$/.test(type)) return null;
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 4_500_000) return null;
    return `data:${type};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export async function render(node: React.ReactElement, format: Format, opts: { download?: string } = {}) {
  const headers: Record<string, string> = { 'cache-control': 'public, max-age=600, s-maxage=3600, stale-while-revalidate=86400' };
  if (opts.download) headers['content-disposition'] = `attachment; filename="${opts.download}"`;
  return new ImageResponse(node, { ...SIZES[format], fonts: await loadFonts(), headers });
}

/** Font size that keeps `text` inside `width` px in the pixel font (≈0.62em per glyph). */
const fit = (text: string, width: number, max: number) => Math.max(28, Math.min(max, Math.floor(width / (text.length * 0.62))));

export function Frame({ children, format }: { children: React.ReactNode; format: Format }) {
  return (
    <div
      style={{
        ...SIZES[format],
        display: 'flex',
        flexDirection: 'column',
        padding: '44px 56px 36px',
        backgroundImage: `linear-gradient(135deg, ${BLUE} 0%, ${SKY} 100%)`,
        color: 'white',
        fontFamily: 'Geist Mono',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, fontFamily: 'Pixeloid', fontSize: 40 }}>
          <span>poidh wrapped</span>
          <span style={{ color: RED, textShadow: '3px 3px 0 white' }}>2026</span>
        </div>
        {/* which bounty this was built for, on every card */}
        <span style={{ display: 'flex', whiteSpace: 'nowrap', fontSize: 22, fontWeight: 700, padding: '6px 16px', borderRadius: 999, background: 'white', color: BLUE_DEEP }}>
          poidh bounty #1592
        </span>
      </div>
      {children}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 24, opacity: 0.95, marginTop: 'auto' }}>
        <span>{HOST}</span>
        <span>every number has an onchain receipt</span>
      </div>
    </div>
  );
}

function Tile({ value, label, width }: { value: string; label: string; width: number }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', width, padding: '14px 20px', borderRadius: 22, border: '3px solid white', background: 'rgba(255,255,255,0.14)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-end', height: 92 }}>
        <span style={{ fontFamily: 'Pixeloid', fontSize: fit(value, width - 40, 84), lineHeight: 1 }}>{value}</span>
      </div>
      <span style={{ fontSize: 26, marginTop: 4 }}>{label}</span>
    </div>
  );
}

const METRIC_LABEL: Record<string, string> = { earned: 'earners', posted: 'posters', claims: 'claimers', funded: 'funders', votes: 'jurors' };

/** The four headline numbers for a wallet: non-zero stats first, in a fixed priority order. */
export function headline(w: WrapSummary): { value: string; label: string }[] {
  const all = [
    { v: w.earned.wei !== '0', value: `${eth(w.earned.wei)} Ξ`, label: 'earned' },
    { v: w.claims.won > 0, value: String(w.claims.won), label: w.claims.won === 1 ? 'claim won' : 'claims won' },
    { v: w.claims.submitted > 0, value: String(w.claims.submitted), label: 'claims submitted' },
    { v: w.posted.count > 0, value: String(w.posted.count), label: 'bounties posted' },
    { v: w.funded.count > 0, value: String(w.funded.count), label: 'bounties funded' },
    { v: BigInt(w.netContributed.wei) > 0n, value: `${eth(w.netContributed.wei)} Ξ`, label: 'net eth put in' },
    { v: w.votes.count > 0, value: String(w.votes.count), label: w.votes.count === 1 ? 'vote cast' : 'votes cast' },
  ];
  const picked = all.filter((s) => s.v).slice(0, 4);
  for (const s of all) if (picked.length < 4 && !picked.includes(s)) picked.push({ ...s, value: s.value.startsWith('0') ? '0' : s.value });
  return picked.map(({ value, label }) => ({ value, label }));
}

export function bestRank(w: WrapSummary): string | null {
  const best = Object.entries(w.percentiles)
    .filter(([, v]) => v !== null)
    .sort((a, b) => (a[1] as number) - (b[1] as number))[0];
  return best ? `top ${best[1]}% of ${METRIC_LABEL[best[0]]}` : null;
}

export function WalletCard({ w, name, format, proof }: { w: WrapSummary; name: string; format: Format; proof: string | null }) {
  const a = ARCHETYPES[w.archetype.key];
  const tiles = headline(w);
  const rank = bestRank(w);
  const left = proof ? 720 : 1088;
  const tileW = Math.floor((left - 16) / 2);
  const max = Math.max(1, ...w.months.map((m) => m.total));
  return (
    <Frame format={format}>
      <div style={{ display: 'flex', flex: 1, gap: 32, marginTop: 18 }}>
        <div style={{ display: 'flex', flexDirection: 'column', width: left, gap: 16 }}>
          <div style={{ display: 'flex', fontSize: fit(name, left, 60), fontWeight: 700, lineHeight: 1.1 }}>{name}</div>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, background: 'white', color: BLUE, borderRadius: 999, padding: '6px 22px', fontSize: 30, fontWeight: 700, flexShrink: 0, whiteSpace: 'nowrap' }}>
              <span>{a.name.toLowerCase()}</span>
            </div>
            {rank && <div style={{ display: 'flex', alignItems: 'center', background: RED, border: '3px solid white', borderRadius: 999, padding: '4px 20px', fontSize: 28, fontWeight: 700, flexShrink: 0, whiteSpace: 'nowrap' }}>{rank}</div>}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, marginTop: 6 }}>
            {tiles.map((t) => (
              <Tile key={t.label} value={t.value} label={t.label} width={tileW} />
            ))}
          </div>
          {format === 'fc' && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: 74, marginTop: 4 }}>
              {w.months.map((m, k) => (
                <div key={k} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1, gap: 4 }}>
                  <div style={{ display: 'flex', width: '100%', height: Math.max(4, Math.round((46 * m.total) / max)), background: m.total ? RED : 'rgba(255,255,255,0.35)', borderRadius: 4, border: m.total ? '2px solid white' : 'none' }} />
                  <span style={{ fontSize: 16 }}>{MONTHS[k]}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        {proof && w.standouts.biggestWin && (
          <div style={{ display: 'flex', flexDirection: 'column', width: 330, padding: 14, paddingBottom: 10, background: 'white', color: '#0d1b2e', borderRadius: 10, transform: 'rotate(3deg)', alignSelf: 'center', boxShadow: '8px 8px 0 rgba(13,27,46,0.35)' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={proof} width={302} height={format === 'fc' ? 340 : 280} style={{ objectFit: 'cover', borderRadius: 4 }} alt="" />
            <span style={{ fontSize: 20, fontWeight: 700, marginTop: 8, whiteSpace: 'nowrap' }}>biggest win · {eth(w.standouts.biggestWin.payout)} Ξ</span>
            <span style={{ fontSize: 18, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis' }}>“{w.standouts.biggestWin.title.trim().toLowerCase()}”</span>
          </div>
        )}
      </div>
    </Frame>
  );
}

export function GlobalCard({ t, format, wallets }: { t: import('./data').Totals; format: Format; wallets: number }) {
  const tiles = [
    { value: t.bountiesPosted.toLocaleString('en-US'), label: 'bounties posted' },
    { value: t.claimsSubmitted.toLocaleString('en-US'), label: 'claims submitted' },
    { value: `${eth(t.ethPaidOutWei, { decimals: 2 })} Ξ`, label: 'paid to hunters' },
    { value: wallets.toLocaleString('en-US'), label: 'wallets' },
  ];
  return (
    <Frame format={format}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 22, marginTop: 18 }}>
        <div style={{ display: 'flex', fontSize: 52, fontWeight: 700 }}>poidh’s 2026, onchain</div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
          {tiles.map((x) => (
            <Tile key={x.label} value={x.value} label={x.label} width={536} />
          ))}
        </div>
        <div style={{ display: 'flex', fontSize: 28, marginTop: 6 }}>ethereum · arbitrum · base · see yours with any address or ens</div>
      </div>
    </Frame>
  );
}
