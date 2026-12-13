# Pre-v3 poidh contracts: 2026 activity check

Checked on 2026-12-13. The window is 2026-01-01 00:00 UTC to now. The first 2026 block on each chain was found by binary search on block timestamps:

| Chain    | First 2026 block |
| -------- | ---------------: |
| Mainnet  |       24,136,053 |
| Base     |       52,376,595 |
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
- **Base `0xb502…`**: `bountyCounter` was 990 and `claimCounter` was 5320 both at the first 2026 block and now, so **no bounties or claims were created in 2026**. Other event types (accepts, cancels, withdrawals) could not be log-scanned yet, because Base's public RPC refuses `eth_getLogs`. The Etherscan snapshot in step 2 will confirm this.

### Interim contract `0xF387…`

- **Arbitrum**: 23 logs, all between 2026-01-16 and 2026-01-21. Real users, all with small amounts:
  - 3 bounties: "nairolf tries poidh" (0.00155 Ξ), "upload a pic that makes you smile 😁" (0.001 Ξ), "Selfcare Sunday ☀️" (0.00133 Ξ)
  - 14 claims
  - 3 `ClaimAccepted`, with 0.00378 Ξ paid out after fees
  - 3 `Withdrawal`
- **Base**: `bountyCounter` was 8 and `claimCounter` was 122 both at the first 2026 block and now, so no new bounties or claims in 2026. Other event types will be confirmed in step 2.

### When v3 started

The first v3 event on Arbitrum is a `BountyCreated` at 2026-01-20 19:37 UTC. Base and mainnet start dates will be confirmed in the step 2 snapshot.
