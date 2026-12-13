import { NextResponse, type NextRequest } from 'next/server';

/** Search box target: works without JavaScript. /go?q=vitalik.eth → /w/vitalik.eth */
export function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  const b = (req.nextUrl.searchParams.get('b') ?? '').trim();
  if (!q) return NextResponse.redirect(new URL('/', req.url));
  const target = b ? `/vs/${encodeURIComponent(q)}/${encodeURIComponent(b)}` : `/w/${encodeURIComponent(q)}`;
  return NextResponse.redirect(new URL(target, req.url));
}
