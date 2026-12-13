/** Farcaster Mini App embed + manifest. Field limits follow @farcaster/miniapp-core's schemas (checked in tests/farcaster.test.ts). */
import { SITE_URL } from './site';

export const APP_NAME = 'poidh wrapped 2026';
export const BUTTON_TITLE = 'See your poidh Wrapped';
export const SPLASH_BG = '#2a81d5';
export const iconUrl = () => `${SITE_URL}/api/icon?size=1024`;
export const splashUrl = () => `${SITE_URL}/api/icon?size=200`;

/** fc:miniapp embed JSON for a page. `imageUrl` must be 3:2 (our 1200×800 card). The button opens the app at `url`. */
export function miniAppEmbed(imageUrl: string, url = SITE_URL, type: 'launch_miniapp' | 'launch_frame' = 'launch_miniapp') {
  return {
    version: '1',
    imageUrl,
    button: { title: BUTTON_TITLE, action: { type, name: APP_NAME, url, splashImageUrl: splashUrl(), splashBackgroundColor: SPLASH_BG } },
  };
}

/** `other` metadata: fc:miniapp plus fc:frame (launch_frame) for clients still on the older tag. */
export const embedMeta = (imageUrl: string, url = SITE_URL) => ({
  'fc:miniapp': JSON.stringify(miniAppEmbed(imageUrl, url)),
  'fc:frame': JSON.stringify(miniAppEmbed(imageUrl, url, 'launch_frame')),
});

/**
 * /.well-known/farcaster.json. The accountAssociation proves domain ownership; it is signed once for the deployed
 * domain (Farcaster developer tools → manifest) and supplied through the FARCASTER_ASSOCIATION_* env vars, which are public values.
 */
export function manifest() {
  return {
    accountAssociation: {
      header: process.env.FARCASTER_ASSOCIATION_HEADER ?? '',
      payload: process.env.FARCASTER_ASSOCIATION_PAYLOAD ?? '',
      signature: process.env.FARCASTER_ASSOCIATION_SIGNATURE ?? '',
    },
    miniapp: {
      version: '1',
      name: APP_NAME,
      iconUrl: iconUrl(),
      homeUrl: SITE_URL,
      splashImageUrl: splashUrl(),
      splashBackgroundColor: SPLASH_BG,
      subtitle: 'your 2026 on poidh',
      description: 'Your 2026 year in review on poidh: bounties posted and funded, claims won, ETH earned and standout moments. Every number links to its onchain receipts.',
      primaryCategory: 'social',
      tags: ['poidh', 'bounties', 'wrapped', 'onchain'],
      heroImageUrl: `${SITE_URL}/api/og/all?format=fc`,
      tagline: 'pics or it didn’t happen, 2026',
      ogTitle: APP_NAME,
      ogDescription: 'Your 2026 on poidh, with onchain receipts for every number.',
      ogImageUrl: `${SITE_URL}/api/og/all?format=x`,
    },
  };
}
