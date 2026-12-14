# poidh Wrapped 2026

Your 2026 on [poidh](https://poidh.xyz) (pics or it didn't happen): bounties posted and funded, claims submitted and won, ETH contributed and earned, standout moments, ranks and an archetype. Every number comes from the chain, and every number opens its receipts.

**Live: https://poidh-wrapped.vercel.app** · [how we count](https://poidh-wrapped.vercel.app/method) · built for [poidh bounty #1592](https://poidh.xyz/base/bounty/1592) · MIT

Free, read-only, no wallet connection. Paste an address or ENS name.

| | | |
|---|---|---|
| ![home](docs/screenshots/home.png) | ![intro](docs/screenshots/slide-intro.png) | ![posted and funded](docs/screenshots/slide-posted.png) |
| ![earned with proof](docs/screenshots/slide-earned.png) | ![standout moments](docs/screenshots/slide-moments.png) | ![month heatmap](docs/screenshots/slide-months.png) |

Share cards, made on the server with `next/og`:

![X card, 1200×675](docs/screenshots/card-x.png)
![Farcaster card, 1200×800](docs/screenshots/card-fc.png)

## What's in it

- **`/w/[addressOrEns]`**: nine swipeable slides.
  1. Intro: name or ENS, and the chains you were active on.
  2. Posted and funded, plus net ETH put in.
  3. Claims submitted, won, and win rate.
  4. ETH earned after fees, plus your biggest win with its proof image.
  5. Standout moments: fastest claim-to-accept, the vote you cast that decided a bounty, the most contested bounty you were in, your first claim of the year.
  6. Month-by-month heatmap.
  7. Rank percentiles against every 2026 wallet.
  8. Archetype.
  9. Share.

  A ♪ button in the slide footer (or the M key) turns on an optional soundtrack: an original chiptune loop with slide blips and a fanfare for the archetype reveal. It's synthesised live with the Web Audio API, so there are no audio files. It's off by default, and your choice is remembered.

  Every stat has a 🧾 receipts drawer listing its transactions on Etherscan, Arbiscan or Basescan, with links to the bounty on poidh.xyz.
- **Sharing**:
  - `/api/og/[address]?format=x` gives a 1200×675 card; `?format=fc` gives 1200×800 (3:2). Add `&download=1` for a PNG download.
  - Every page carries `fc:miniapp` and `fc:frame` embeds with a "See your poidh Wrapped" button.
  - Share on X, Cast on Farcaster, Download PNG in both sizes.
  - Farcaster manifest at `/.well-known/farcaster.json`.
- **`/all`**: the whole year. Totals by chain, moments of the year, a month chart, and archetype counts.
- **`/leaderboard`**: top 50 earners, posters, claimers, funders, patrons and jurors.
- **`/vs/[a]/[b]`**: two wallets, head to head.
- **`/method`**: the counting rules, word for word, plus contract-behaviour checks, data sources, completeness, the reconcile against poidh.xyz, and the older contracts' 2026 activity.

## Method summary

Full details are on [/method](https://poidh-wrapped.vercel.app/method).

- **Scope**: logs from the poidh **v3** contracts on Ethereum (`0xE731…4232`), Arbitrum and Base (`0x5555…1719`), with block time between 2026-01-01 00:00:00 and 2026-12-31 23:59:59 UTC. Degen chain is not included.
  - The pre-v3 contracts still used in 2026 (**v2**, and the **interim** contract the frontend used Jan 14–20) are **counted too**, with the same rules: 190 events, 15 bounties, 140 claims, 8 wins. How their ids and v2's missing fields are handled is on /method and in [`lib/legacy.ts`](lib/legacy.ts); the original findings are in [docs/v2-findings.md](docs/v2-findings.md).
- **Only events.** No `getBounties` / `getClaimsByBountyId` / `getBountiesByUser` / `getClaimsByUser`, no poidh API, no indexer. Every number has a tx behind it.
- **Counting rules**:
  - Posted = BountyCreated where issuer = wallet
  - Funded = BountyJoined where participant = wallet (exclude bounties they created themselves)
  - ETH contributed (net) = joined amount + own bounty amounts − WithdrawFromOpenBounty − RefundClaimed − issuerRefund
  - Claims submitted = ClaimCreated where issuer = wallet
  - Claims won = ClaimAccepted where claimIssuer = wallet
  - ETH earned = sum of ClaimAccepted.payout (after the fee). Show the fee separately
  - Votes = VoteCast where voter = wallet, with weight and whether the vote matched the final result
- **Checked against the contract, every snapshot.** We don't assume the contract's behaviour; each snapshot re-checks it on every relevant event. As of the latest snapshot, every check passes on all three chains:
  - Creators never emit BountyJoined on their own bounty (677/677 joins).
  - Pot bookkeeping is consistent (677/677).
  - payout + fee = pot, and the fee is 2.5% (524/524).
  - issuerRefund = the creator's own stake (202/202).
  - Vote rule: `yes = issuer weight + Σ YES`, `no = Σ NO`, `passed = yes > no` (265/265).
  - These run on v3 and interim events. v2 is left out because two of its values (payout, cancel refund) are filled in by us, so checking them would prove nothing.
- **Completeness.** A snapshot fails, and the site keeps the previous data, unless every bounty id below `bountyCounter()` and every claim id below `claimCounter()` has its creation event. On Arbitrum, the Etherscan log set is also compared log for log with the chain's own RPC.
- **Ranks**: top X% = ⌈100 × (wallets strictly ahead + 1) ÷ all 2026 wallets⌉.
- **Archetypes**, checked in order:
  1. Degen-of-all-trades: active in ≥3 of 4 roles (post, fund, claim, vote).
  2. Juror: ≥3 votes, with votes ≥ posts + funds and votes ≥ claims.
  3. Hunter: claims > posts + funds.
  4. Patron: everyone else.
- **ENS**: viem against public Ethereum RPCs, forward and reverse. No third-party ENS API.

## Checked against poidh.xyz

`npm run reconcile` compares our numbers for the 50 most active wallets with `https://poidh.xyz/account/{address}/data` (v3 and v2, 2026, same block cutoff; interim items are labelled, since poidh.xyz has no data for that contract). Results go in `data/reconcile.json`, and /method shows them.

Latest result: **90.0% of fields identical** on everything poidh.xyz can show (225/250), and 29 of 50 wallets match on every field. Counting the interim-contract items too, which we include but poidh.xyz has no data for, it is 85.2% (213/250). Each difference is classified and linked to its tx:

- **joined then withdrew (13)**: the wallet joined an open bounty and later withdrew. poidh.xyz stops listing it as funded; our rule counts the BountyJoined, and the withdrawal comes off net ETH.
- **on the bounty page, missing from account data (25)**: poidh.xyz shows the item on the bounty page, but the account `/data` endpoint leaves it out.
- **not listed on poidh.xyz (33)**: the item is onchain but poidh.xyz doesn't show it, for example a hidden or moderated claim, or one of the four Base v2 bounties (986–989) whose numbers poidh.xyz gives to v3.
- **interim contract (32)**: activity on the contract poidh used Jan 14–20, 2026. It is onchain and counted, but poidh.xyz has no pages or account data for it.
- **listed on poidh.xyz, missing onchain (0)**: nothing poidh.xyz lists is missing from our data.

poidh.xyz labels the first v3 bounty on Arbitrum and Base (pages 180 and 986) as "v2", so the comparison reads each item's era from its page number, not that label.

### Spot-check: 5 wallets

These are the leaders of different boards, checked with `RECONCILE_ADDRESSES=… npm run reconcile` (written to `data/spotcheck.json`, 2026-12-14). "A vs B" means ours vs poidh.xyz.

| wallet | why picked | posted | funded | claims submitted | claims won | ETH contributed | result |
|---|---|---|---|---|---|---|---|
| [0xc5f2…6218](https://poidh-wrapped.vercel.app/w/0xc5f2d0a16146725ce62f8f67d7036650e7bf6218) | top earner | 0 | 0 | 1 | 1 | 0.0000 | ✅ exact |
| [serox.eth](https://poidh-wrapped.vercel.app/w/0xc0163e58648b247c143023cfb26c2baa42c9d9a9) | top funder | 0 | 3 | 0 | 0 | 1.5270 | ✅ exact |
| [0x1717…0bff](https://poidh-wrapped.vercel.app/w/0x171718d134ea16d5be3906fc5422fa1450fc0bff) | top claimer | 7 | 0 | 122 vs 119 | 4 | 0.0000 | 3 differences, explained |
| [0x10fc…96a8](https://poidh-wrapped.vercel.app/w/0x10fc964ef70c8467cd8c53e9ed9347422adf96a8) | top poster | 212 vs 205 | 143 vs 137 | 54 vs 51 | 3 | 0.3352 vs 0.3351 | 16 differences, explained |
| [0x4200…a5b4](https://poidh-wrapped.vercel.app/w/0x4200ac338555e25b20c8fe82ac02a5c8d4e5a5b4) | 2nd-busiest patron | 112 | 200 vs 194 | 2 | 0 | 1.4905 | 6 differences, explained |

Claims won match for all five. Every difference is an item we have onchain that poidh.xyz doesn't list (chain:id; interim ids are + 100000, v2 ids + 200000). The one ETH gap, 0.0001 Ξ for 0x10fc, is a join on an interim bounty:

<details><summary>all 25 differences with receipts</summary>

- 0x1717…0bff · claims · base:2189 · on the bounty page, missing from account data · [tx](https://basescan.org/tx/0x3b25803228a7864d4475a3a7919d822b7acf719712c1efd9e31823ff24333601)
- 0x1717…0bff · claims · base:2299 · not listed on poidh.xyz · [tx](https://basescan.org/tx/0x47a1a4c446a2dea45fc5b047db4841bede1076525834990aa3ba4d256543c838)
- 0x1717…0bff · claims · base:100086 · interim contract, not on poidh.xyz · [tx](https://basescan.org/tx/0xf3e180e8437fbc59a71ce6e8db28be6c15001c65bd426d0da761b74444d567a5)
- 0x10fc…96a8 · posted · arbitrum:100000 · interim contract, not on poidh.xyz · [tx](https://arbiscan.io/tx/0x520bc9d2d9d4eab4aa0b8215eb622ea0f48718ceee4d3ba44adb948ad13e98c7)
- 0x10fc…96a8 · posted · arbitrum:100001 · interim contract, not on poidh.xyz · [tx](https://arbiscan.io/tx/0x012299bf5bcd0d9056e474ffe29791eb41e050473892287039c06db6ad25bb33)
- 0x10fc…96a8 · posted · base:100002 · interim contract, not on poidh.xyz · [tx](https://basescan.org/tx/0xd00fb06b0dc75a7efb7d2bc83a9a32150ae6bc31fb0ee648a56fd64623ab1c0b)
- 0x10fc…96a8 · posted · base:100004 · interim contract, not on poidh.xyz · [tx](https://basescan.org/tx/0xacaaecff465121d7c3178434e5499e8644060efe81e0cba1711e9e04426b67c9)
- 0x10fc…96a8 · posted · base:100006 · interim contract, not on poidh.xyz · [tx](https://basescan.org/tx/0x131f59382f291cb2aa0939031c481d141b221db4c06a21065bf0498969539257)
- 0x10fc…96a8 · posted · base:200987 · not listed on poidh.xyz · [tx](https://basescan.org/tx/0x26dff0cb74146e464a91342aa809bb444ae3e7d77ea9dddc4688af0a72177b2e)
- 0x10fc…96a8 · posted · base:200988 · not listed on poidh.xyz · [tx](https://basescan.org/tx/0xdeed8cd1832eba577276d84b15397954807ff8da4fd32fc1a8cbcaa5fb373888)
- 0x10fc…96a8 · funded · arbitrum:144 · joined then withdrew · [tx](https://arbiscan.io/tx/0xcd8bac9626c74245ae1761cfc6f058ee43345754b0a14893c4a987053b240354)
- 0x10fc…96a8 · funded · base:34 · joined then withdrew · [tx](https://basescan.org/tx/0xde0d711d9aecf7211a7f6627089c613e5a918c9b0e287915748bdfff617af150)
- 0x10fc…96a8 · funded · base:110 · joined then withdrew · [tx](https://basescan.org/tx/0x5fb1634e40ddee4f49f5cebd7a0478e7a97d5c9a00589128b1f9e9c59be0dd1d)
- 0x10fc…96a8 · funded · base:386 · joined then withdrew · [tx](https://basescan.org/tx/0xa698a2a78164612e13d9445ddbda7c5a27cb4c8d794277d5ce3e7aab065c951a)
- 0x10fc…96a8 · funded · base:541 · joined then withdrew · [tx](https://basescan.org/tx/0x2a9f27c060480e35cbee2930abf40b627886f1702faee675c00f73f01d08392b)
- 0x10fc…96a8 · funded · base:100001 · interim contract, not on poidh.xyz · [tx](https://basescan.org/tx/0xf05e3ad7122f919489b693dd7d3101fb8b982409231f31f7a88104df91e97fdb)
- 0x10fc…96a8 · claims · arbitrum:500 · not listed on poidh.xyz · [tx](https://arbiscan.io/tx/0x0e3cf43487d4b0a5bf4d84e9e3493f79f158499b2ffd03bdf4f6402ca8f196ce)
- 0x10fc…96a8 · claims · base:2126 · not listed on poidh.xyz · [tx](https://basescan.org/tx/0x8d3fa6e58e4c750a868983443b48d059cb0aa9c414cf14d0c7e7dac97bf34f14)
- 0x10fc…96a8 · claims · base:100001 · interim contract, not on poidh.xyz · [tx](https://basescan.org/tx/0xf8ecb90b2b4f67c47dc11a4e78a6d05ec29ac7abc03f3568df8526bd8fc9b851)
- 0x4200…a5b4 · funded · arbitrum:107 · joined then withdrew · [tx](https://arbiscan.io/tx/0x56f1dd02b697033ed7209350b7841f4bc7395383e40b4bc56ad80beb863d9298)
- 0x4200…a5b4 · funded · base:159 · joined then withdrew · [tx](https://basescan.org/tx/0x791403de9bb856954ce99d1cbd71bf67b4e4f87c0e0c63d9b16fb74d09a94b16)
- 0x4200…a5b4 · funded · base:237 · joined then withdrew · [tx](https://basescan.org/tx/0xb869953bb8ca22c03356407ccfdaaa6b18584805f9c5d6c9acbb1cc552b37e17)
- 0x4200…a5b4 · funded · base:386 · joined then withdrew · [tx](https://basescan.org/tx/0xec9efc926ade58b6076d7e1df29afdf4f5b8545b57e8d01ae1bed998880696e3)
- 0x4200…a5b4 · funded · base:466 · joined then withdrew · [tx](https://basescan.org/tx/0x0e283024361d6381264e994864af24b352f37900b428db70b27ac825566a74f8)
- 0x4200…a5b4 · funded · base:468 · joined then withdrew · [tx](https://basescan.org/tx/0xb28d68825a424b37b8c1b18547957000fe27ca40a5936d786cbcda6550fdecae)

</details>

## Running the snapshot

Everything here runs on free services.

```bash
npm ci
npm run snapshot                     # all chains: fetch, check completeness, derive data/
npm run snapshot -- --chain base     # one chain
npm run snapshot -- --derive-only    # rebuild data/wallets, global.json from the saved events
npm run reconcile                    # top 50 wallets vs poidh.xyz → data/reconcile.json
RECONCILE_ADDRESSES=0xa,0xb npm run reconcile   # spot-check → data/spotcheck.json
npm test                             # vitest: every counting rule, archetypes, ranks, highlights, Farcaster schemas
```

- **Ethereum and Arbitrum** use the Etherscan v2 API when `ETHERSCAN_API_KEY` is set (a free key works). Without it, they fall back to public RPCs.
- **Base** uses Tenderly's free public gateway in 1,000-block windows, one request at a time with backoff. Etherscan's free tier doesn't cover Base.
- The snapshot is **resumable**: it saves progress to `data/{chain}.events.json` and continues from the last block.
- Outputs:
  - `data/wallets/{address}.json`: one wrap per wallet.
  - `data/global.json`: totals, leaderboards, ranks, highlights, rule checks.
  - `data/legacy.json`: older contracts.
  - `data/names.json`: ENS.
  - `data/media.json`: resolved proof images.
- `.github/workflows/snapshot.yml` runs every 6 hours (00:17, 06:17, 12:17 and 18:17 UTC) until every chain is indexed past 2026-12-31, then stops. Free: the repo is public, and a run takes about 5 minutes. It commits `data/`, and each commit redeploys the site.

## Developing

```bash
npm ci && npm run dev     # http://localhost:3000
```

Built with Next.js (App Router) + TypeScript, viem, Tailwind v4 and `next/og`, and deployed on Vercel's free tier. Fonts are GeistMono and PixeloidSans, both open-licensed.

**Farcaster manifest.** `/.well-known/farcaster.json` reads its domain signature from three public env vars:

- `FARCASTER_ASSOCIATION_HEADER`
- `FARCASTER_ASSOCIATION_PAYLOAD`
- `FARCASTER_ASSOCIATION_SIGNATURE`

Sign the domain once with Farcaster's manifest tool and set those three vars in Vercel. Embeds work without it; the manifest is what lists the mini app.

Community-built, not affiliated with poidh. MIT licensed.
