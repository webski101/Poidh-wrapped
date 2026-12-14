import type { Metadata } from 'next';
import Link from 'next/link';
import { SearchForm } from '@/components/SearchForm';
import { ArchetypeSlide, ClaimsSlide, EarnedSlide, HeatmapSlide, IntroSlide, MomentsSlide, PostedSlide, RankSlide, ShareSlide } from '@/components/slides';
import { Story } from '@/components/Story';
import { getNames, getWrap, summarize } from '@/lib/data';
import { resolveInput } from '@/lib/ens';
import { shortAddr } from '@/lib/format';
import { embedMeta } from '@/lib/farcaster';
import { SITE_URL } from '@/lib/site';

type Props = { params: Promise<{ id: string }> };

export const revalidate = 3600;

async function load(id: string) {
  const r = await resolveInput(decodeURIComponent(id));
  const stored = r.address ? getWrap(r.address) : null;
  const name = r.ensName ?? (r.address ? (getNames()[r.address] ?? shortAddr(r.address)) : r.input);
  return { r, wrap: stored ? summarize(stored) : null, name };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const { r, name, wrap } = await load(id);
  const title = `${name}’s poidh wrapped 2026`;
  if (!r.address || !wrap) return { title, robots: { index: false } };
  const slug = r.ensName ?? r.address;
  const description = `${name}’s 2026 on poidh: bounties, claims, wins and eth, every number with an onchain receipt.`;
  const x = `${SITE_URL}/api/og/${slug}?format=x`;
  return {
    title,
    description,
    alternates: { canonical: `/w/${slug}` },
    openGraph: { title, description, url: `/w/${slug}`, images: [{ url: x, width: 1200, height: 675, alt: title }] },
    twitter: { card: 'summary_large_image', title, description, images: [x] },
    other: embedMeta(`${SITE_URL}/api/og/${slug}?format=fc`),
  };
}

export default async function WrapPage({ params }: Props) {
  const { id } = await params;
  const { r, wrap, name } = await load(id);

  if (!r.address || !wrap) return <Empty input={r.input} error={r.error} address={r.address} name={name} />;

  const url = `${SITE_URL}/w/${r.ensName ?? r.address}`;
  const p = { w: wrap, name };
  const slides = [
    ['hi', <IntroSlide key="intro" {...p} />],
    ['posted', <PostedSlide key="posted" {...p} />],
    ['claims', <ClaimsSlide key="claims" {...p} />],
    ['earned', <EarnedSlide key="earned" {...p} />],
    ['moments', <MomentsSlide key="moments" {...p} />],
    ['months', <HeatmapSlide key="months" {...p} />],
    ['rank', <RankSlide key="rank" {...p} />],
    ['archetype', <ArchetypeSlide key="archetype" {...p} />],
    ['share', <ShareSlide key="share" {...p} url={url} />],
  ] as const;
  return <Story slides={slides.map((s) => s[1])} labels={slides.map((s) => s[0])} />;
}

function Empty({ input, error, address, name }: { input: string; error?: string; address: string | null; name: string }) {
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-5 pb-10 pt-16">
      <p className="text-6xl" aria-hidden>
        🫥
      </p>
      {address ? (
        <>
          <h1 className="pixel text-4xl">no 2026 poidh activity… yet</h1>
          <p className="text-lg">
            we checked every poidh v3 event on ethereum, arbitrum and base for <span className="keep-case font-bold">{name}</span> and found nothing in 2026. no bounties, claims, contributions or votes.
          </p>
          <p>
            the year isn’t over.{' '}
            <a className="underline" href="https://poidh.xyz" target="_blank" rel="noreferrer">
              post a bounty or snap a claim on poidh
            </a>{' '}
            and you’ll show up after the next snapshot (every 6 hours).
          </p>
        </>
      ) : (
        <>
          <h1 className="pixel text-4xl">we couldn’t find that wallet</h1>
          <p className="text-lg">
            “<span className="keep-case">{input}</span>”: {error ?? 'not an address or ens name'}. try a 0x address or a name like <span className="keep-case">vitalik.eth</span>.
          </p>
        </>
      )}
      <SearchForm />
      <Link href="/leaderboard" className="underline">
        or browse the leaderboard →
      </Link>
    </main>
  );
}
