# poidh Wrapped 2026: build plan

This app is for [poidh bounty #1592](https://poidh.xyz/base/bounty/1592). It is MIT licensed and read-only. Every number comes from v3 contract events.

## Data pipeline

### `scripts/snapshot.ts`

1. **Sources.** Logs come from Etherscan V2 `module=logs&action=getLogs` with `chainid` set to 1, 42161 or 8453, and the core contract as `address`.
   - Ranges are fetched in block windows. A window that returns 1000 rows is split in half and fetched again.
   - Failed calls retry with exponential backoff and respect the rate limit.
   - The Arbitrum public RPC (`arb1.arbitrum.io`) serves as a fallback and as an independent second source for Arbitrum.
2. **Decoding.** Logs are decoded with viem against the exact v3 ABI from `poidh-app/src/constant/abi/abi.ts`, which matches the brief. Each record keeps:
   - `chain`, `txHash`, `blockNumber`, `logIndex`, `timestamp`
   - the decoded args, with bigints stored as strings
   - `frontendBountyId`, computed as contract ID + 0, 180 or 986
3. **Window.** Only events with a block timestamp in `[1767225600, 1798761599]` are kept, which is 2026-01-01 00:00:00 to 2026-12-31 23:59:59 UTC.
4. **Resume.** `data/{chain}.events.json` stores `lastBlock`. A rerun fetches from `lastBlock + 1`, dedupes on `(txHash, logIndex)`, and writes atomically through a temp file and rename.
5. **Outputs.**
   - `data/{chain}.events.json`: raw decoded events
   - `data/wallets/{address}.json`: precomputed wrap stats plus every receipt
   - `data/global.json`: totals, leaderboard, percentile tables, and a month heatmap for `/all`
6. **Proof images.** Each won claim's `imageUri` is resolved at snapshot time: `ipfs://` goes to the gateway, and JSON metadata is replaced by its `.image`. The result is cached in `data/media.json`, so the app and OG images never block on IPFS.
7. **GitHub Action.** `.github/workflows/snapshot.yml` runs every 6 hours (at :17 past 00, 06, 12 and 18 UTC) and can also be started manually. It runs the snapshot with the `ETHERSCAN_API_KEY` secret and commits `data/`, which makes Vercel redeploy. It runs one final time after 2027-01-01 00:00 UTC and then becomes a no-op.

### `scripts/reconcile.ts`

1. Takes the 50 most active wallets by 2026 event count.
2. Fetches `https://poidh.xyz/account/{address}/data`.
3. Filters that data to `protocolVersion: v3`, ETH chains, and 2026 timestamps.
4. Compares posted, funded, claims submitted, claims won, and contribution amounts.
5. Writes `data/reconcile.json` with per-field matches and each difference explained. `/method` shows the match rate.

## Counting rules

The rules in the brief appear on `/method` word for word. The interpretations I'll apply and also state there:

- **Funded.** `BountyJoined` on a bounty whose issuer is the wallet is excluded from the Funded count. The ETH still counts toward net ETH put in, because it is the wallet's own money.
- **Net ETH.** Totals are summed per chain in wei, then shown in ETH. A wallet can go negative if a refund arrived for a bounty funded before the window. v3 started 2026-01-20, so this should not happen, and I will verify it.
- **Votes matched.** A vote matches when `VoteCast.support` equals `VotingResolved.passed` for the same `(chain, bountyId, round)`. Votes in rounds that have not resolved yet are shown as "pending".
- **Deciding vote.** In a resolved round, your vote was on the winning side, and removing your weight would flip the outcome under the contract's pass rule. I'll confirm that rule from the contract or from logs before relying on it.
- **Fastest claim-to-accept.** For claims the wallet won: `ClaimAccepted.timestamp − ClaimCreated.createdAt`.
- **Most contested bounty.** The bounty the wallet posted, funded or claimed on that has the most `ClaimCreated` events.
- **First claim of the year.** The wallet's earliest `ClaimCreated`.
- **Percentiles.** Computed against every wallet with at least one 2026 event on any chain. "Top X%" means the share of wallets with a strictly higher value, plus yours. A zero value shows no badge.
- **Archetype.** Checked in this order:
  1. **Degen-of-all-trades**: active in at least 3 of these 4 roles: posted, funded, claimed, voted.
  2. **Juror**: at least 3 votes, and votes at least as many as both posts+funds and claims.
  3. **Hunter**: claims submitted greater than posts+funds.
  4. **Patron**: everyone else with activity.
- **Withdrawal and WithdrawalTo.** These are cash-outs from `pendingWithdrawals`. They appear in receipts as "cashed out" but are never counted as earned, which avoids double counting.

## App

- **Stack.** Next.js App Router, TypeScript, Tailwind and viem, deployed on Vercel. The app needs no wallet connection and no sign-up.
- **Pages.**
  - `/`: an address or ENS input box
  - `/w/[addressOrEns]`: the wrap
  - `/vs/[a]/[b]`: compare two wallets
  - `/all`: the 2026 recap across all wallets
  - `/leaderboard`
  - `/method`
- **ENS.** viem `getEnsAddress` and `getEnsName` through the mainnet public RPC.
- **Wrap slides.** Nine swipeable slides with keyboard and tap support:
  1. Intro
  2. Posted and funded
  3. Claims
  4. Earned
  5. Standout moments
  6. Heatmap
  7. Percentiles
  8. Archetype
  9. Share
- **Receipts drawer.** Every stat opens a drawer with its tx hashes, linked to etherscan, arbiscan or basescan. Bounty links use frontend IDs.
- **OG images.** `/api/og/[address]?format=x` renders 1200×675 and `?format=fc` renders 1200×800, using next/og with bundled fonts. Big numbers and high contrast keep them readable as thumbnails.
- **Farcaster.** `fc:miniapp` meta on `/w/[address]`, and a manifest at `/.well-known/farcaster.json`.
- **Share buttons.**
  - Share on X: intent link to the `/w` URL
  - Cast on Farcaster: compose link with the `/w` embed
  - Download PNG in both sizes
- **Design.** poidh's look, from the `poidh-app` Tailwind config, fonts and colors.

## Quality

- **Unit tests.** vitest with fixture events for every counting rule.
- **Spot check.** Five real wallets checked against their poidh.xyz profiles, with results in the README.
- **Lighthouse.** Mobile score of at least 90, measured locally with the preinstalled Chromium.
