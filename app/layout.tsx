import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { MiniAppReady } from '@/components/MiniApp';
import { BOUNTY_URL } from '@/lib/chains';
import { embedMeta } from '@/lib/farcaster';
import { SITE_URL } from '@/lib/site';
import './globals.css';

const geistMono = localFont({
  src: [
    { path: '../public/fonts/GeistMono-Regular.woff2', weight: '400', style: 'normal' },
    { path: '../public/fonts/GeistMono-Bold.woff2', weight: '700', style: 'normal' },
    { path: '../public/fonts/GeistMono-Black.woff2', weight: '900', style: 'normal' },
  ],
  variable: '--font-geist-mono',
  display: 'swap',
});

const pixeloid = localFont({
  src: '../public/fonts/PixeloidSans-Regular.ttf',
  variable: '--font-pixeloid',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'poidh wrapped 2026', template: '%s · poidh wrapped 2026' },
  description: 'your 2026 on poidh (pics or it didn’t happen): bounties, claims, wins and votes, every number from the chain with receipts.',
  openGraph: { siteName: 'poidh wrapped 2026', type: 'website', images: [{ url: '/api/og/all?format=x', width: 1200, height: 675 }] },
  twitter: { card: 'summary_large_image', images: ['/api/og/all?format=x'] },
  other: embedMeta(`${SITE_URL}/api/og/all?format=fc`),
};

export const viewport: Viewport = {
  themeColor: '#2a81d5',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistMono.variable} ${pixeloid.variable}`}>
      <body className="min-h-dvh antialiased">
        <MiniAppReady />
        {children}
        <footer className="mx-auto max-w-3xl px-5 pb-8 pt-4 text-center text-xs text-white/80">
          community-built for{' '}
          <a className="underline" href={BOUNTY_URL}>
            poidh bounty #1592
          </a>{' '}
          · not affiliated with poidh ·{' '}
          <a className="underline" href="/method">
            how we count
          </a>{' '}
          ·{' '}
          <a className="underline" href="https://github.com/webski101/Poidh-wrapped">
            open source (mit)
          </a>
        </footer>
      </body>
    </html>
  );
}
