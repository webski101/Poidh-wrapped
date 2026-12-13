import { NextResponse, type NextRequest } from 'next/server';
import { bountyUrl, CHAINS, frontendBountyId, txUrl } from '@/lib/chains';
import { getWrap, RECEIPT_KEYS, receiptsFor, type ReceiptKey } from '@/lib/data';

/** Receipts for one stat of one wallet, with explorer + poidh.xyz links (frontend bounty ids). */
export async function GET(req: NextRequest, ctx: { params: Promise<{ address: string }> }) {
  const { address } = await ctx.params;
  const key = req.nextUrl.searchParams.get('stat') as ReceiptKey;
  if (!RECEIPT_KEYS.includes(key)) return NextResponse.json({ error: 'unknown stat' }, { status: 400 });
  const w = getWrap(address);
  if (!w) return NextResponse.json({ receipts: [] });
  const receipts = receiptsFor(w, key).map((r) => ({
    ...r,
    chainName: CHAINS[r.chain].name,
    explorer: CHAINS[r.chain].explorerName,
    txUrl: txUrl(r.chain, r.tx),
    bountyUrl: r.bountyId !== undefined ? bountyUrl(r.chain, r.bountyId) : undefined,
    frontendBountyId: r.bountyId !== undefined ? frontendBountyId(r.chain, r.bountyId) : undefined,
  }));
  return NextResponse.json({ receipts }, { headers: { 'cache-control': 'public, max-age=300, s-maxage=3600' } });
}
