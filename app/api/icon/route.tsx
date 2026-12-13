import { ImageResponse } from 'next/og';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

export const runtime = 'nodejs';

/** App icon (1024, opaque, for the Farcaster manifest) and splash (200). A pixel "pw" mark, not poidh's logo. */
export async function GET(req: Request) {
  const size = new URL(req.url).searchParams.get('size') === '200' ? 200 : 1024;
  const font = await readFile(path.join(process.cwd(), 'assets', 'fonts', 'PixeloidSans-Regular.ttf'));
  const s = size / 1024;
  return new ImageResponse(
    (
      <div style={{ width: size, height: size, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #2a81d5 0%, #70aae2 100%)', fontFamily: 'Pixeloid' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', lineHeight: 1, gap: 110 * s }}>
          <span style={{ color: 'white', fontSize: 420 * s }}>pw</span>
          <span style={{ color: '#f15e5f', fontSize: 210 * s, textShadow: `${10 * s}px ${10 * s}px 0 white` }}>2026</span>
        </div>
      </div>
    ),
    { width: size, height: size, fonts: [{ name: 'Pixeloid', data: font, weight: 400, style: 'normal' }], headers: { 'cache-control': 'public, max-age=86400, immutable' } },
  );
}
