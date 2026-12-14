# Pre-v3 poidh contracts: 2026 activity check

Checked on 2026-12-13. The window is 2026-01-01 00:00 UTC to now. The first 2026 block on each chain was found by a full-range binary search on block timestamps, and verified by `scripts/year-blocks.ts` (block − 1 is before the boundary):

| Chain    | First 2026 block |
| -------- | ---------------: |
| Mainnet  |       24,136,053 |
| Base     |       40,218,127 |
| Arbitrum |      416,593,974 |

## Which contracts existed before v3

These addresses come from the git history of `picsoritdidnthappen/poidh-app`, file `src/utils/config.ts`:

| Contract | Arbitrum | Base | Used by poidh.xyz | ABI |
| --- | --- | --- | --- | --- |
| **v2** | `0x0Aa50ce0d724cc28f8F7aF4630c32377B4d5c27d` | `0xb502c5856F7244DccDd0264A541Cc25675353D39` | until 2026-01-14 (commit `3dc557d2`) | v2 ABI (`poidhV2Nft`, `VoteClaim`, …) |
| **interim** | `0xF3872201171A0fF0a6e789627583E8036C41Baec` | `0xF3872201171A0fF0a6e789627583E8036C41Baec` | 2026-01-14 → 2026-01-20 (commit `abadd3c7`) | v3-style events (ABI from commit `db1065b3`) |
| **v3** | `0x5555Fa783936C260f77385b4E153B9725feF1719` | `0x5555Fa783936C260f77385b4E153B9725feF1719` | from 2026-01-20 | current ABI |

Mainnet never had v2 or the interim contract.

The v2 bounty counters match the poidh.xyz frontend ID offsets:
- Arbitrum v2 `bountyCounter()` is **180**, and the Arbitrum offset is 180.
- Base v2 `bountyCounter()` is **990**, and the Base offset is 986. Four of the last v2 IDs are therefore not reachable by frontend number.

So poidh.xyz numbering covers v2 and v3 only. Interim-contract bounties have **no poidh.xyz frontend ID**, and they are absent from `poidh.xyz/account/{address}/data`, which only reports `protocolVersion` `v2` or `v3`.

## What happened in 2026

### v2

- **Arbitrum `0x0Aa50…`**: two logs in 2026, both `ClaimCreated` on v2 bounty 131 by `0x342567eB63df601f55aF5E287941F55d0A165D56` ("Wexare Agent: send 10 bribes on farcaster"):
  - [`0x386cea18…`](https://arbiscan.io/tx/0x386cea1855500a1e6c9cde98ed57639431c57cc6883fdb931245a76214bac3c6), 2026-04-21
  - [`0x2a7da55c…`](https://arbiscan.io/tx/0x2a7da55ca55d98a099cffd6daab85b7295afec68ebae532502689602414a84ce), 2026-04-21

  Neither claim was accepted, no ETH moved, and there were no other 2026 events.
- **Base `0xb502…`**: 11 logs in 2026, found by the full-year Tenderly scan (blocks 40,218,127 → 69,674,912, 1,000-block windows):
  - 4 `BountyCreated`, all 2026-04-01 → 04-03: v2 bounty ids **986, 987, 988, 989**. These are exactly the four v2 ids that collide with the Base frontend offset (986), so poidh.xyz can't link to them. 0.002, 0.0044, 0.0044 and 0.001 Ξ. 986, 987 and 988 were cancelled the same day ([`0x81573309…`](https://basescan.org/tx/0x81573309baa0f8734f9760fb84fa7c0a9e68f0fb128a896d65a449beefb17de6), [`0x6b35f417…`](https://basescan.org/tx/0x6b35f417dbe02e68fa10f50f0731dc14317b2216affc1ef73a5b48eb98a5a063), [`0x1d5ec921…`](https://basescan.org/tx/0x1d5ec921197ae93d12bbfcfae5dcdf215283ed38203019f96411b84eff700cd9)).
  - 3 `ClaimCreated` (claims 5317, 5318 on 2026-04-21; 5319 on 2026-07-22).
  - 1 `ClaimAccepted` on v2 bounty 450, in the same tx as claim 5319: [`0xa5f6a492…`](https://basescan.org/tx/0xa5f6a49223b7c46d7b383307d16cdb76cf3acaa24b92532927025b564c202a38) (2026-07-22).

  > **Correction.** The first version of this document said Base v2 had "no bounties or claims created in 2026". That came from comparing counters at block 52,376,595, which I had taken to be the first 2026 block. That block is actually from 2026-10-09: my first binary search assumed 2-second Base blocks and stopped at its lower bound. So that comparison only covered Oct 9 onward. The correct first 2026 block is 40,218,127, and the full-year log scan replaces the earlier claim.

### Interim contract `0xF387…`

- **Arbitrum**: 23 logs, all between 2026-01-16 and 2026-01-21. Real users, all with small amounts:
  - 3 bounties: "nairolf tries poidh" (0.00155 Ξ), "upload a pic that makes you smile 😁" (0.001 Ξ), "Selfcare Sunday ☀️" (0.00133 Ξ)
  - 14 claims
  - 3 `ClaimAccepted`, with 0.00378 Ξ paid out after fees
  - 3 `Withdrawal`
- **Base**: 154 logs, all between 2026-01-14 19:09 and 2026-01-21 08:37 UTC (first: [`0x961d92b8…`](https://basescan.org/tx/0x961d92b89a8a94edfac48210e01e1b5ae2609221222c226cdef777b9be954708), "First v3 bounty?"):
  - 8 bounties (several titled "test" or "V3 Staging Test", all 0.001–0.00155 Ξ), 4 cancelled
  - 121 claims, 4 `ClaimAccepted` (0.01092 Ξ paid out after fees)
  - 5 `BountyJoined`, 6 `Withdrawal`, 1 voting round with 4 votes

### When v3 started

- **Arbitrum:** the first v3 event is a `BountyCreated` at 2026-01-20 19:37 UTC.
- **Mainnet:** the first v3 event is a `BountyCreated` at 2026-05-14 05:16 UTC.
- **Base:** the first v3 event is a `BountyCreated` at 2026-01-20 17:32 UTC, block 41,070,501 ([`0x820316aa…`](https://basescan.org/tx/0x820316aaa715e7f89bcc6f2e3c03c04fd166bc63f7040b62f6b442874562ac75)).

### Decision

**Update (2026-12-14):** the v2 and interim 2026 activity above is now **counted** in every wrap, total and leaderboard, with the same rules as v3 (first version: v3 only). `lib/legacy.ts` maps the events onto the v3 shape: ids move to their own ranges (interim + 100000, v2 + 200000), v2's payout is 39 × fee and its cancel refund is the bounty amount, and interim votes take the round from the latest VotingStarted. `data/legacy.json` is regenerated on every snapshot.
