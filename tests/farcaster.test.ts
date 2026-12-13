import { describe, expect, it } from 'vitest';
import { domainManifestSchema, safeParseMiniAppEmbed } from '@farcaster/miniapp-core';

// SITE_URL is read at import time; the schema rejects localhost, so use a deployed-style origin.
process.env.NEXT_PUBLIC_SITE_URL = 'https://poidh-wrapped.vercel.app';
const { manifest, miniAppEmbed } = await import('../lib/farcaster');

describe('farcaster mini app', () => {
  it('embed passes the official schema (launch_miniapp and the legacy launch_frame)', () => {
    for (const type of ['launch_miniapp', 'launch_frame'] as const) {
      const r = safeParseMiniAppEmbed(miniAppEmbed('https://poidh-wrapped.vercel.app/api/og/0xabc?format=fc', 'https://poidh-wrapped.vercel.app', type));
      expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
    }
  });
  it('manifest passes the official schema once the domain association is filled in', () => {
    process.env.FARCASTER_ASSOCIATION_HEADER = 'eyJmaWQiOjF9';
    process.env.FARCASTER_ASSOCIATION_PAYLOAD = 'eyJkb21haW4iOiJleGFtcGxlLmNvbSJ9';
    process.env.FARCASTER_ASSOCIATION_SIGNATURE = 'MHgxMjM0';
    const r = domainManifestSchema.safeParse(manifest());
    expect(r.success, JSON.stringify(r.error?.issues)).toBe(true);
  });
});
