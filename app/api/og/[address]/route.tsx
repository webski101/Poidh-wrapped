import { getGlobal, getNames, getWrap, summarize } from '@/lib/data';
import { resolveInput } from '@/lib/ens';
import { shortAddr } from '@/lib/format';
import { Frame, GlobalCard, inlineImage, parseFormat, render, WalletCard } from '@/lib/og';

export const runtime = 'nodejs';

/** Share card: /api/og/{address|ens}?format=x (1200×675) | fc (1200×800) [&download=1] */
export async function GET(req: Request, { params }: { params: Promise<{ address: string }> }) {
  const { address: raw } = await params;
  const q = new URL(req.url).searchParams;
  const format = parseFormat(q.get('format'));
  if (raw === 'all') {
    const g = getGlobal();
    return render(<GlobalCard t={g.totals} wallets={g.totals.wallets} format={format} />, format, q.has('download') ? { download: `poidh-wrapped-2026-recap-${format}.png` } : {});
  }
  const r = await resolveInput(decodeURIComponent(raw));
  const stored = r.address ? getWrap(r.address) : null;
  const name = r.ensName ?? (r.address ? (getNames()[r.address] ?? shortAddr(r.address)) : 'poidh');
  const download = q.has('download') ? `poidh-wrapped-2026-${(r.ensName ?? r.address ?? 'wallet').replace(/[^a-z0-9.-]/gi, '')}-${format === 'x' ? '1200x675' : '1200x800'}.png` : undefined;

  if (!stored) {
    return render(
      <Frame format={format}>
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'center', gap: 20 }}>
          <span style={{ fontSize: 60, fontWeight: 700 }}>{name}</span>
          <span style={{ fontSize: 40 }}>no poidh activity in 2026… yet</span>
        </div>
      </Frame>,
      format,
      { download },
    );
  }
  const w = summarize(stored);
  const media = stored.standouts.biggestWin?.media;
  const proof = media?.type === 'image' ? await inlineImage(media.url) : null;
  return render(<WalletCard w={w} name={name} format={format} proof={proof} />, format, { download });
}
