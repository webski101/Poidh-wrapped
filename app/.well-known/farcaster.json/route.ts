import { manifest } from '@/lib/farcaster';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json(manifest(), { headers: { 'cache-control': 'public, max-age=300' } });
}
