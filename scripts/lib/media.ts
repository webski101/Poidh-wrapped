/**
 * Resolve claim proof URIs the way poidh.xyz does (SKILL.md "Current frontend resolution behavior"):
 * ipfs:// → https://ipfs.io/ipfs/…; image/* or video/* is used as is; JSON with an `image` field is followed once.
 * Results are cached in data/media.json so reruns never refetch.
 */
import { existsSync, readFileSync } from 'node:fs';
import { sleep } from './net';

export interface Media {
  url: string | null;
  type: 'image' | 'video' | 'none';
  checkedAt: string;
}

const toHttp = (uri: string) => (uri.startsWith('ipfs://') ? uri.replace('ipfs://', 'https://ipfs.io/ipfs/') : uri);
const VIDEO_EXT = /\.(mp4|mov|webm|ogg)(\?|$)/i;

async function probe(url: string, depth = 0): Promise<Omit<Media, 'checkedAt'>> {
  if (!/^https?:\/\//.test(url)) return { url: null, type: 'none' };
  if (VIDEO_EXT.test(url)) return { url, type: 'video' };
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000), redirect: 'follow' });
  const ct = (res.headers.get('content-type') ?? '').toLowerCase();
  if (!res.ok) {
    await res.body?.cancel();
    throw new Error(`HTTP ${res.status}`);
  }
  if (ct.startsWith('image/')) {
    await res.body?.cancel();
    return { url, type: 'image' };
  }
  if (ct.startsWith('video/')) {
    await res.body?.cancel();
    return { url, type: 'video' };
  }
  const text = await res.text();
  try {
    const meta = JSON.parse(text) as { image?: string };
    if (meta?.image && depth === 0) return probe(toHttp(meta.image), 1);
  } catch {
    /* not JSON */
  }
  return { url: null, type: 'none' };
}

export function loadMediaCache(path: string): Record<string, Media> {
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
}

export async function resolveAll(uris: string[], cache: Record<string, Media>) {
  const todo = [...new Set(uris)].filter((u) => u && !cache[u]);
  let i = 0;
  for (const uri of todo) {
    let result: Omit<Media, 'checkedAt'> | null = null;
    for (let attempt = 0; attempt < 3 && !result; attempt++) {
      try {
        result = await probe(toHttp(uri));
      } catch {
        await sleep(1000 * (attempt + 1));
      }
    }
    // Network failures are not cached, so the next run tries again.
    if (result) cache[uri] = { ...result, checkedAt: new Date().toISOString() };
    if (++i % 25 === 0) console.log(`  media ${i}/${todo.length}`);
    await sleep(150);
  }
  return cache;
}
