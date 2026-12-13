import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Wallet wraps are plain JSON committed by the daily snapshot; server routes read them from disk.
  outputFileTracingIncludes: {
    '/w/[id]': ['./data/wallets/**', './data/global.json', './data/names.json'],
    '/w/[id]/**': ['./data/wallets/**', './data/global.json', './data/names.json'],
    '/vs/[[...pair]]': ['./data/wallets/**', './data/global.json', './data/names.json'],
    '/api/**': ['./data/wallets/**', './data/global.json', './data/names.json', './assets/fonts/**'],
    '/all': ['./data/global.json', './data/names.json'],
    '/leaderboard': ['./data/global.json', './data/names.json'],
    '/method': ['./data/global.json', './data/names.json', './data/reconcile.json', './data/legacy.json'],
  },
  outputFileTracingExcludes: {
    '/**': ['./data/*.events.json', './data/probe/**'],
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
  turbopack: {
    rules: {
      '*.css': { loaders: ['@tailwindcss/turbopack'] },
    },
  },
  // Always put metadata in <head>: Farcaster's and other link unfurlers aren't all in Next's default bot list,
  // and a wrap page waits for the same data its metadata needs anyway.
  htmlLimitedBots: /.*/,
  poweredByHeader: false,
};

export default nextConfig;
