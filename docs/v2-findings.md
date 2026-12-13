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
- **Base `0xb502…`**: *pending the full-year Tenderly log scan.*

  > **Correction.** The first version of this document said Base v2 had "no bounties or claims created in 2026". That came from comparing counters at block 52,376,595, which I had taken to be the first 2026 block. That block is actually from 2026-10-09: my first binary search assumed 2-second Base blocks and stopped at its lower bound. So that comparison only covered Oct 9 onward. The correct first 2026 block is 40,218,127, and the full-year log scan replaces the earlier claim.

### Interim contract `0xF387…`

- **Arbitrum**: 23 logs, all between 2026-01-16 and 2026-01-21. Real users, all with small amounts:
  - 3 bounties: "nairolf tries poidh" (0.00155 Ξ), "upload a pic that makes you smile 😁" (0.001 Ξ), "Selfcare Sunday ☀️" (0.00133 Ξ)
  - 14 claims
  - 3 `ClaimAccepted`, with 0.00378 Ξ paid out after fees
  - 3 `Withdrawal`
- **Base**: *pending the full-year Tenderly log scan (see the correction above).*

### When v3 started

- **Arbitrum:** the first v3 event is a `BountyCreated` at 2026-01-20 19:37 UTC.
- **Mainnet:** the first v3 event is a `BountyCreated` at 2026-05-14 05:16 UTC.
- **Base:** pending the full-year scan.
