> L8 update: [PUBLIC_DEPLOYMENT.md](../PUBLIC_DEPLOYMENT.md) supersedes local-only

Public Sepolia deployment is complete. The production reader is configured with
`CURATOR_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com`, which passed scoped
history and fixed-block state reconstruction. The configured Chainstack plan
rejected historical logs; its authenticated endpoint remains private for local
signed deployment-runner use. See [PUBLIC_DEPLOYMENT.md](../PUBLIC_DEPLOYMENT.md)
for current settings and [public evidence](../deployments/sepolia/README.md).
The local Anvil integration below remains available independently.
> configuration and wallet-selection details below. The reader now scopes shared
> PositionManager logs to project NFT IDs; the API coalesces concurrent reads,
> selects the network explicitly and sanitizes RPC errors.

# L6 integration architecture

The six approved routes now use live registry state and Hook evidence. L6 keeps
the original CSS, shell, cards, illustrations, fonts and responsive breakpoints;
only the requested white announcement strip was removed. Earlier fixture-export
instructions are superseded by this document and README.md.

## Server boundary

`app/api/passport/route.ts` is a dynamic Node route. Every normal GET reloads the
current deployment manifest through the existing root `createLocalDataLayer`,
checks the exact ABI hashes and reconstructs a fresh chain snapshot. No database,
competing indexer or duplicate metrics engine is introduced. `?receipt=0x…` uses
the same reader's actual transaction evidence method.

`lib/server/project.ts` converts the root models to the existing frontend view
contracts. Curator metrics are taken directly from L3; only CURATOR events map to
a curator. Wide integers remain decimal strings. Token display uses Viem's exact
`formatUnits`; raw caller deltas/fees remain separately available in the drawer.
All API responses pass through root `toJson`, including protocol `asOfBlock`.
Responses have `Cache-Control: no-store`. RPC/manifest/ABI failures return 503 and
an actionable error; the application never falls back to fixtures.

Node filesystem imports exist only behind this server route. Public write
configuration exposes addresses and the compiled Passport/PositionManager ABIs,
not private keys, role secrets or the server RPC override. Wallet-side RPC comes
from the explicitly public local endpoint configuration. Source types re-export
the actual root models rather than retaining a divergent model snapshot.

Webpack's extension alias resolves the root L3 source's NodeNext `.js` imports to
TypeScript. Both `dev` and `build` use webpack; the existing root package and
contract compilation settings are preserved. The frontend's same-major `ws`
override resolves the audited transitive advisory without changing Viem.

## Browser reads and state

`lib/adapters/index.ts` always creates the live adapter. Fixture and unconfigured
adapters are used only by isolated tests. No mode toggle is exposed.

`lib/state/passport-provider.tsx` retains the existing semantic interaction ports.
It refreshes after confirmed writes, on manual request, and every 15 seconds when
the tab is visible and no transaction is active. Polling is a convenience, not an
indexing service. Failure replaces the live view with an error/retry treatment,
never a fabricated zero or fixture dataset. A confirmed transaction whose refresh
fails stays confirmed with an explicit refresh warning.

My Positions filters supported, live NFTs by the actually connected account.
Profiles retain invalid/closed/burned history separately. Registry verification
is on-chain; display names/descriptions remain unverified presentation metadata.
Charts and sparklines count actual curator records. Token units are separate;
financial returns, monetary AUM and comprehensive lifetime earnings are unavailable.

## Wallet and write boundary

`lib/adapters/wallet.ts` uses an injected EIP-1193 provider and Viem, without Wagmi.
It supports connect, app-session disconnect, account/network listeners, local
chain switching/adding, missing-provider feedback and rejected requests.

Before a write, the adapter reloads deployment configuration, checks chain and
receipt anchor, reads actual NFT ownership, and validates the relevant current
curator/enrollment/approval state. It simulates with the exact compiled ABI,
rechecks account/network, requests the wallet transaction, then awaits a receipt.
The contract remains the final authority against races after simulation.

Supported intents:

| Intent | Actual call | Independent state |
|---|---|---|
| Enrollment | `enrollPosition(positionManager, tokenId, curatorId)` | Does not grant NFT approval |
| Unenrollment | `unenrollPosition(positionManager, tokenId)` | Does not remove NFT approval |
| Position-specific approval | PositionManager `approve(wallet, tokenId)` | Requires separate review/confirmation |
| Position-specific removal | PositionManager `approve(address(0), tokenId)` | Broad operators may remain authorized |
| Broad revocation | PositionManager `setApprovalForAll(operator, false)` | Explicit all-NFT scope checkbox; no silent broad revocation |

The UI guards duplicate submissions and distinguishes waiting for wallet, pending,
confirmed, rejected and failed receipts. Hashes and actionable errors are visible.
A replacement with changed intent/cancellation is not reported as success; a
repriced transaction uses its replacement receipt. Closing a dialog cannot cancel
an already submitted transaction; receipt observation and refresh continue.

## Curator-side demonstration

The existing local runner accepts optional `--token-id` on `add`/`remove`. It uses
the current selected curator's management address, validates the NFT's current
on-chain enrollment/owner, and forwards the actual enrollment version as strict
intent. Canonical NFT permissions and Hook authorization still execute on-chain.
It never grants approval or enrolls the target on behalf of the frontend.

```sh
python3 scripts/local_demo.py add --curator atlas --token-id 3
python3 scripts/local_demo.py remove --curator atlas --token-id 3
```

No curator administration UI is added. Existing no-override commands and full
recreation remain compatible. After rotation, separately approve the new manager
for any additional NFTs; the rotation command updates the seeded main NFT only.

## Verification boundary

Automated Chromium QA uses an injected **test provider**, forwards real wallet
requests to unlocked Anvil accounts, and verifies actual receipts and decoded
logs. It covers the complete UI flow and transaction failures. It does not claim
to test a browser extension's human confirmation popup. See VERIFICATION.md and
the README's exact manual extension checklist and recording sequence.
