# Curator Passport frontend integration handoff

## Scope and design lock

The frontend is complete for the approved fixture experience. Integrate data and transactions through the ports below. Keep `styles/globals.css`, page DOM structure, geometric illustrations, original SVG charts, card designs, spacing and responsive breakpoints unchanged. Do not rebuild the existing contracts, reader, transforms, loader or test/deployment scripts.

No backend integration has been performed. The shipped `live.ts` adapter throws `IntegrationRequiredError`. Changing `NEXT_PUBLIC_DATA_MODE` to `live` cannot activate fixtures as a fallback.

## Source inspected through GitHub

Repository: https://github.com/Debagithub567/Curator_Passport (default branch).

| Source | GitHub blob SHA | What was verified |
| --- | --- | --- |
| `data/reader.ts` | `c01353e5559089e6f141ea340e480f16b35ae84a` | `PassportDataLayer` reads, refresh, evidence and wallet association |
| `data/models.ts` | `9dd23ed20a0f6f71e86b9c2d2d1bdb979cfc074b` | bigint event, position, profile, metric and receipt structures |
| `data/node.ts` | `16d805ac5c15bb47b3eb3f29489f6115cb467071` | `loadDeployment` and `createLocalDataLayer`; server-only filesystem and ABI integrity checks |
| `package.json` | `6603a2864e6a4436dcc69b8f8c2282be5480546e` | Existing Viem version and independent L3 test commands |

`lib/types/l3-contract.ts` is a type-only snapshot of the inspected models. No existing implementation was copied. Reconcile these types with the repository's current revision during integration. Generated deployment files were not assumed to exist remotely. Contract write signatures have deliberately not been inferred.

Approved visual source: private prototype source commit `d2712d30e362614cf7c0b4dc49bfca1405eb1b53`, including the footer notice removal.

## Architecture and component consumers

App Router pages are thin entry points. `app/layout.tsx` supplies `PassportProvider` once, preserving fixture state across internal navigation. `lib/state/passport-provider.tsx` owns session state, filters, comparison selection, semantic actions, refresh and transaction progress. Presentation functions are reusable React components; there is no HTML injection, external preview iframe or second routing implementation.

| Presentation | Inputs from provider | Interaction boundary |
| --- | --- | --- |
| LandingPage | curator/position previews, wallet, FAQ fixtures | route navigation; Hook steps and FAQs |
| DiscoverPage / CuratorCard | curator views and protocol summary | filter/sort; compare selection |
| CuratorProfilePage / FeePanel | ID-resolved curator, wallet history, positions and activities | tabs; evidence and enrollment links |
| ComparePage / ActivityChart | selected curator IDs and metrics | replace IDs; enrollment preference |
| PositionsPage / PositionCard | wallet state and owned supported positions | separate enrollment and NFT permission dialogs |
| ActivityPage / ActivityTable | activity views and classification summary | filters; event/receipt drawer |
| AppShell / DataState / StateInspector | network, refresh and error state | navigation, retry and explicit review states |
| Dialogs / ModalFrame | selected record, action and transaction stage | review, confirmation, cancellation and focus management |

The provider delegates approved `data-action`, `data-nav`, `data-copy`, `data-input` and `data-change` attributes through React handlers. They are semantic UI actions, not contract function names. Components remain declarative React elements. Replace the provider/adapter implementation, not each button's appearance.

## Public interfaces and precision

- `lib/types/index.ts`: `CuratorView`, `PositionView`, `ActivityView`, `ProtocolSummary`, `ViewSnapshot`, `AppState`, dialog and write intent types.
- `lib/types/l3-contract.ts`: verified existing L3 result shapes.
- `lib/adapters/contracts.ts`: `PassportReaderPort`, `ReadAdapter`, `WalletAdapter`, `TransactionAdapter` and `AdapterBundle`.
- `lib/adapters/index.ts`: explicit mode selection and construction.
- `lib/adapters/fixture.ts`: in-memory reads and illustrative state transitions.
- `lib/adapters/live.ts`: intentional unimplemented live boundary.
- `lib/formatters/index.ts`: address truncation, UTC dates, exact bigint/base-unit formatting.

All token IDs, enrollment versions, block numbers, liquidity values and displayed decimal quantities are strings or bigint. Only UI counts, timestamps used for date labels, tick indices and chain IDs use numbers. Never cast blockchain integers to `Number` to produce amounts, token IDs or versions. Token currency and decimals must come from deployment metadata. Do not aggregate different token units into a monetary amount.

## Existing seven reads: exact mapping

The seven page-facing methods below are present on the inspected `PassportDataLayer`. Additional methods are shown separately to avoid describing a guessed API.

| Existing L3 method | Frontend adapter method | Main consumers / mapping work |
| --- | --- | --- |
| `getProtocolSummary()` | same name | Discover and Activity metrics; map `classifications` directly, preserve chain and as-of context |
| `getCurators()` | same name | discovery and selectors; `presentation.name/description`, registry verification and metrics |
| `getCuratorProfile(curatorId: Hash)` | `getCuratorProfile(id: string)` | dynamic passport; resolve route slug to persistent ID or use the Hash as the route ID |
| `compareCurators(curatorIds: readonly Hash[])` | `compareCurators(ids: readonly string[])` | side-by-side verification and metrics; maintain stable ID mapping |
| `getOwnedPositions(owner: Address)` | same name | My Positions; exclude unsupported/closed records from manageable rows, retain lifecycle evidence |
| `getActivityRecords(filters?: ActivityFilters)` | `getActivityRecords()` | activity table and profile records; a future adapter may add typed pushdown filtering |
| `getTransactionEvidence(hash: Hash)` | same name | receipt and decoded event inspection; validate canonical evidence through the existing reader |

Additional verified L3 operations:

| Method / data | Connection |
| --- | --- |
| `refresh(): Promise<Snapshot>` | use the existing chain reconstruction once, then project it into `ViewSnapshot`; do not add a second scanner or indexer |
| `getWalletAssociation(wallet: Address)` | wallet-to-identity association where needed |
| `CuratorProfile.walletHistory` | read-only requested/cancelled/authorized/revoked history; preserve actual event IDs and receipts |
| `LiquidityPosition.enrollment.valid/invalidReason/history` | owner mismatch, inactive, burned, unverified and unsupported-pool states; never treat them as live valid enrollments |
| `approvedAddress`, `approvedForAll`, `curatorOperators` | effective NFT permission state, including operator-wide approval |

`ReadAdapter.refresh()` is the provider's current snapshot entry point. Implement its projection using the existing `refresh()` result. The individual typed methods remain explicit integration surfaces. No separate HTTP endpoints are pre-created or assumed.

### Server-only deployment loading

`data/node.ts` imports Node filesystem and crypto modules. Do not import it into any `use client` component. During integration create an appropriate Next.js server boundary (route handler or server action) that invokes the existing `createLocalDataLayer({manifestPath,rpcUrl,logBatchSize})`. Reuse that reader; do not copy it into `frontend/`.

When running commands from `frontend/`, the example manifest path is `../deployments/local/manifest.json`. It is server-only. The loader already validates ABI hashes, addresses, pool and receipt anchors. Do not bypass its checks or copy server paths into public responses. Serialize bigint as exact decimal strings at the server/client boundary and validate response shapes. Generated contracts and ABI locations must come from that manifest, never fixed addresses in React.

## Projection checklist

- Map `curatorId` to a stable route identity. The seed uses `atlas` and `meridian`; those labels are not contract IDs.
- Map `registeredAt` and event timestamps from seconds to UTC presentation dates. Keep raw timestamps available for evidence.
- Derive active and revoked wallet rows from `wallets` and `walletHistory`; do not infer current authorization from activity alone.
- Map `metrics.totalAttributedOperations`, addition/removal counts, distinct historical positions and currently valid enrollment counts directly.
- Populate `CuratorView.historicalPositions` with projected historical records; do not include stale/burned records in valid counts.
- Map `recordedTokens` separately by token. `callerDelta`, `accruedFees` and `principalDelta` are different fields; do not call accrued fees total earnings.
- Classifications: `attributionType` 0 = CURATOR, 1 = LP, 2 = UNATTRIBUTABLE. `activityType` 0/1 must follow the repository's tested transforms, not a UI guess.
- Map all 15 fields: curatorId, positionKey, tokenId, operator, activityType, liquidityDelta, tickLower, tickUpper, enrollmentVersion, poolId, amount0, amount1, feesAccrued0, feesAccrued1, attributionType.
- Keep receipt hash/block/log/timestamp/status/Hook address separate from event contents. Do not fabricate authentication telemetry.
- Use actual `metrics.cumulativeHistory` for chart series. The approved chart renderer is SVG; no Recharts replacement is needed.
- Populate `ActivityView.token0Symbol/token1Symbol` and curator fee token labels from actual token metadata before enabling live mode.
- No APY, PnL, drawdown, returns, score or monetary AUM is supported by the exported interface.

## Wallet integration

`WalletAdapter` is structurally compatible with a Wagmi implementation. Wagmi providers/connectors are intentionally not installed or configured in this handoff. Add the desired connector and provider during integration, then implement `connect`, `disconnect` and `switchChain` using the chosen Wagmi version. Return the actual connected address and chain ID, not Alice's seed account. Sync account/chain changes into provider state and clear owner-dependent records on disconnect or account change.

The current wallet modal contains Alice's illustrative account, exactly as approved. Replace that modal's account source and handlers with actual connector choices at integration time, keeping its styling and modal frame. Unsupported networks must surface the incorrect-network state and disable writes. `networkConfig` contains no addresses or secret transport settings. For a public testnet add its chain definition, manifest and explorer configuration; no page redesign is required.

## Write integration and transaction lifecycle

`PermissionRequest` expresses frontend intent, not Solidity signatures:

| Intent | Required integration work |
| --- | --- |
| `enroll` | verify ownership, supported pool and verified curator; use verified registry ABI and position-manager context |
| `unenroll` | registry action only; leave NFT approval unchanged |
| `approve` | position-specific management approval to an active authorized wallet, separate from enrollment |
| `remove-approval` | inspect applicable token-specific and operator-wide NFT permissions; remove the applicable permission without silently changing enrollment |

`TransactionAdapter.request()` should simulate using the actual ABI, request wallet confirmation, then return `{kind:'chain',hash}` after submission. `waitForReceipt()` should await a canonical receipt and return success/reverted plus its genuine hash. No contract calls or signatures are supplied in this export.

The provider starts in `await`, changes to `pending` after `request` resolves, waits for the receipt, refreshes state, then shows success. Wallet rejection code 4001 maps to `rejected`; reverts/other failures map to failure with a visible message. Wire replacement, cancellation, timeout and chain-reset cases for the chosen wallet/client during integration. Abort only cancels local waiting; it cannot undo an already submitted live transaction. A live adapter must refresh later even if a pending drawer is closed.

Fixture confirmation returns `{kind:'illustrative',hash:null}`. Only successful completion applies fixture changes. Reject/revert/cancel do not mutate state. The explicit preview revert control is for fixture review; remove it from actual live transaction controls.

NFT approval may permit transfers as well as management. Keep the approved disclosure clear. Registry revocation, enrollment removal and NFT permission removal are independent. For operator-wide approvals, present the broader scope before sending any revocation; do not show a token-only removal as sufficient.

## Refresh and errors

`ReadAdapter.refresh()` returns a fresh `ViewSnapshot`; the provider replaces displayed data on success. On failure it surfaces a refresh error rather than replacing unavailable live data with fixtures. Existing L3 `refresh()` invalidates its snapshot before reconstruction and checks deployment anchors/reorgs; preserve this behavior. Decide explicitly whether to show a labelled last-known frontend snapshot or clear it after failed live refresh.

The exported reusable state treatment covers loading, disconnected, incorrect network, missing manifest, unavailable RPC, empty data, no owned positions, no enrolled positions and refresh failure. The state inspector is a review control; remove or gate it in the integrated product. In live mode use actual errors rather than manually selected states. Bind the retry button to an actual refresh/retry implementation when integrating; fixture retries only restore the default view.

## Configuration

| Variable | Visibility | Default / role |
| --- | --- | --- |
| `NEXT_PUBLIC_DATA_MODE` | public, build-time | `fixtures`; `live` fails closed until integrated |
| `NEXT_PUBLIC_CHAIN_ID` | public | `31337` |
| `NEXT_PUBLIC_NETWORK_NAME` | public | `Local Ethereum` |
| `NEXT_PUBLIC_RPC_URL` | public | `http://127.0.0.1:8545`; use only non-secret endpoints here |
| `CURATOR_MANIFEST_PATH` | server-only | `../deployments/local/manifest.json` from frontend cwd |
| `CURATOR_RPC_URL` | server-only | existing loader RPC override |

The local HTTP endpoint refers to the machine running the browser/server; an Anvil process must exist there during integration. Public environment variables require rebuilds after change. Never put keys or credentialed RPC URLs in `NEXT_PUBLIC_*` variables. No `.env.local` or credentials are included.

## Recommended integration sequence

1. Extract `frontend/` into the existing repository; run its isolated install, typecheck and build.
2. Confirm local deployment artifacts and existing L3 integration tests still pass without changing contracts.
3. Implement the server-only bridge using `createLocalDataLayer` and exact bigint serialization.
4. Implement `ReadAdapter` projections; check discovery, both passports, comparison and classification counts against the existing live suite.
5. Replace the fixture-only wallet account source with a Wagmi connector; wire chain/account change handling.
6. Implement verified write intents independently: enrollment, unenrollment, NFT approval and applicable approval removal.
7. Wire receipt lifecycle, actual errors and refresh. Verify cancelling an observation does not imply cancelling a chain transaction.
8. Replace illustrative historical rows, chart timestamps, token labels and receipt copy with real projected data. Hide fixture state controls in live mode.
9. Run the repository's existing L3 tests and end-to-end flows: owner exit, transferred/burned NFTs, wallet rotation, revoked wallets, incorrect chain, stale manifest, rejected/reverted writes and permission independence.
10. Polish only genuine integration defects, preserving the approved layout, then record the demo.

## Remaining limitations

- The existing L3 layer and contracts are not connected. No Anvil calls, real wallet sessions, contract simulations or signatures occur.
- Fixture identities/amounts/metadata are illustrative. There are no fabricated transaction hashes or real receipts. Empty hash searches return no fixture records.
- State is in memory. Page reload resets the fixture session.
- The approved tiny sparkline is a fixed preview visualization. The SVG cumulative chart derives dates and counts from the supplied activity views. Historical sample rows are centralized in the fixture module; some landing mini-interface content remains illustrative.
- SSR initially renders the loading state; page content appears after the selected adapter supplies its snapshot. Live cache/persistence policies are intentionally unspecified.
- No external explorer is configured for Anvil. Future explorer links must come from the selected network configuration.
- App responsiveness retains the approved CSS and media queries. See `VERIFICATION.md` for the checks actually executed.
