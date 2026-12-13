import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Wallet wraps are plain JSON committed by the daily snapshot; server routes read them from disk.
  outputFileTracingIncludes: {
    '/w/[id]': ['./data/wallets/**', './data/global.json'],
    '/w/[id]/**': ['./data/wallets/**', './data/global.json'],
    '/vs/[a]/[b]': ['./data/wallets/**', './data/global.json'],
    '/api/**': ['./data/wallets/**', './data/global.json', './assets/fonts/**'],
    '/all': ['./data/global.json'],
    '/leaderboard': ['./data/global.json'],
    '/method': ['./data/global.json', './data/reconcile.json', './data/legacy.json'],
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
  poweredByHeader: false,
};

export default nextConfig;
