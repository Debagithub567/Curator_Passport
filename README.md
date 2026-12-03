# Curator Passport

An identity, wallet-consent, position-enrollment and liquidity-activity layer for
Uniswap v4 curators. The smart contract prototype supports direct wallet calls to
one configured canonical PositionManager. Enrollment records attribution intent;
it does **not** grant NFT management permission or restrict strategy execution.

## L1 status

Canonical integration, wallet consent, final activity evidence and supported
position closure are covered by 94 Foundry tests. The public Ethereum Sepolia
ecosystem is deployed and initialized: two verified curator identities, three
canonical NFTs and seven genuine Hook activity events. Financial analytics remain
unavailable. No finalized smart contract code changed during deployment.

## Sepolia and hosting status

See the [public deployment record](deployments/sepolia/README.md) for all actual
addresses, curator IDs, NFT IDs, transactions, gas costs and verification evidence.
The available LP demonstration NFT is **#42895**, preserved unenrolled and
unapproved. Pool ID: `0xd89ebeba258c8a33cb5f7f4f9b75a6e1b2681218cfe913d2c4ab59da7008addf`.

[PUBLIC_DEPLOYMENT.md](PUBLIC_DEPLOYMENT.md) provides exact Vercel settings,
secure LP wallet import and the manual recording sequence. [SEPOLIA.md](SEPOLIA.md)
records infrastructure and runner recovery. The production build, asset packaging
and read-only public browser acceptance passed. Vercel publication, real wallet
extension testing, recording and submission remain the user's tasks.

The approved frontend supports local Anvil and Sepolia, explicit injected-wallet
selection and network-aware receipt links. The Node API reads only project NFT
history from the shared official PositionManager. No database, fixture fallback,
financial-metric fabrication or finalized smart-contract changes were introduced.

## Build and verify

Use Foundry v1.10.0 (also pinned in CI), with recursive Git submodules initialized:

```sh
git submodule update --init --recursive
forge fmt --check
forge build
forge build --sizes
forge test --match-contract CuratorPassportCanonicalTest -vvv
forge test -vv
```

Dependency revisions are recorded by Git submodules and `foundry.lock`; S1 and L1
do not upgrade them. Solidity is pinned to 0.8.26 and the EVM target is Cancun.
The default IR profile uses the pinned Core optimizer setting. PositionManager
uses Periphery's IR/500-runs profile. Test entrypoints use non-IR/200-runs to
avoid compiler stack errors while keeping imported Core bytecode deployable.
`test/fixtures/CanonicalArtifacts.sol` is an abstract compilation anchor, never
deployed; canonical PositionManager is deployed unchanged from its own artifact.
Size checks remain enabled; no runtime-size limit was raised.

## Contracts

- `src/CuratorPassport.sol`: registration, trusted verification, wallet requests
  and acceptance, revocation, NFT-owner enrollment and versioned unenrollment.
- `src/CuratorPassportHook.sol`: four v4 liquidity callbacks; authenticated
  classified activity events for nonzero supported additions/removals.

The Hook's low 14 address bits must equal `0x0f00`. Its PoolManager, Passport and
PositionManager dependencies are immutable. CREATE2 salt mining must use the
actual deployer, bytecode and constructor arguments.

## Wallet consent API

1. A current curator member calls `authorizeWallet(target)` to create a request.
2. The target calls `acceptWalletAuthorization(curatorId)` to join.
3. A current member can call `cancelWalletAuthorization(target)` to cancel that
   curator's pending request, or `revokeWallet(target)` to remove active membership.

`authorizeWallet` now requests consent; it no longer immediately grants access.
Requests emit `WalletAuthorizationRequested`; successful acceptance emits
`WalletAuthorized`; cancellation emits `WalletAuthorizationCancelled`.

Pending requests are keyed by target and curator. They do not reserve a target,
change its active mapping or wallet count, or block independent registration.
Acceptance checks that the requester still belongs to the intended curator and
has the same membership version. Revocation/re-acceptance cannot revive an older
request. Accepted requests are consumed. Requests have no time-based expiry;
authority transitions or explicit cancellation invalidate them.

Any current member may manage peer membership, as in the original prototype.
Revoking the final member strands the identity; no administrative recovery exists.

## Final Hook evidence and attribution

The Hook emits one `LiquidityActivity` from the after-callback for each nonzero
supported liquidity change. It replaces the old `CuratorLiquidityActivity` event.
The final ABI is:

```solidity
event LiquidityActivity(
    bytes32 indexed curatorId,
    bytes32 indexed positionKey,
    uint256 indexed tokenId,
    address operator,
    ActivityType activityType,
    int256 liquidityDelta,
    int24 tickLower,
    int24 tickUpper,
    uint64 enrollmentVersion,
    bytes32 poolId,
    int128 amount0,
    int128 amount1,
    int128 feesAccrued0,
    int128 feesAccrued1,
    AttributionType attributionType
);
```

Operation enum: `LiquidityAdded = 0`, `LiquidityRemoved = 1`.
Attribution enum: `CURATOR = 0`, `LP = 1`, `UNATTRIBUTABLE = 2`.

CURATOR requires the canonical execution context, an authorized wallet, a
registered and currently verified curator, active nonzero-version enrollment,
and matching current NFT ownership. Otherwise an authenticated owner is LP;
other valid operations are UNATTRIBUTABLE. CURATOR takes precedence when the
owner also meets its requirements. Noncurator IDs and enrollment versions are zero.

Before callbacks authenticate and validate intent; after callbacks revalidate and
emit actual execution evidence. No persistent/transient cache is used. Pinned Core
makes no external call between the two phases. Mixed-operation/position batch
tests verify independent classification; later failures roll back earlier logs.

### Optional strict curator intent

Use empty hookData for automatic classification and ordinary LP exits. To require
an exact curator enrollment, forward:

```solidity
abi.encode(bytes32 expectedCuratorId, uint64 expectedEnrollmentVersion)
```

The 64-byte payload is a request, not authority. Invalid, revoked or stale intent
reverts instead of silently downgrading. Other nonempty formats are unsupported.
Core wraps Hook errors in `CustomRevert.WrappedError`; decode its inner reason.
No EIP-712 or new manager/router path is introduced.

### Token delta meaning

Amounts are signed raw currency0/currency1 units from PositionManager's accounting
perspective: negative is owed to the pool; positive is credit from the pool.
`amount0/1` include position fees credited during the operation; `feesAccrued0/1`
report those fees separately. Widen to int256 and subtract fees to obtain principal
execution deltas. They are per-operation amounts, not guaranteed final wallet
transfers across arbitrary settlement/batch actions. Tests compare both amounts
to actual ERC20 settlement in the demonstrated direct-wallet flow.

Accrued fees can make a liquidity addition's net delta positive. Use `activityType`
and `liquidityDelta` for operation type. These amounts are not profit, APY or
investment returns. Zero-liquidity fee collections deliberately emit no activity;
this is not a complete fee-collection history. Block/transaction/time context is
obtained from successful canonical receipts and block metadata.

## Canonical integration coverage

`test/CuratorPassportCanonical.t.sol` deploys real PoolManager and PositionManager,
installs real Permit2 runtime using its official precompiled fixture, and
initializes a mined Hook pool with mock ERC20 currencies. The fixture explicitly
loads default deployable Passport and Hook artifacts from the configured `out/`
directory, rather than their test-profile copies. Alice mints an actual NFT;
Bob's identity wallet registers, receives trusted verification and requests
association of a separate management wallet, which accepts. Alice enrolls her
NFT and separately approves the management wallet.

Tests cover exact event fields, additions/removals, missing NFT approval,
noncurator/revoked-wallet classification, independent LP exits, ownership
transfer/re-enrollment, zero deltas, slippage-revert rollback, supported closure,
direct-burn limitations, actual fee-bearing settlement, explicit intent, mixed
batches, return-transfer eligibility and callback caller authentication. The
current-verification guard is additionally exercised with a mocked unverified
registry response: the prototype has no real verification-revocation API.
The five original adapter tests remain. Registry tests retain their original behavior coverage,
with successful additional-wallet associations updated to include acceptance.

The fixture is ERC20-only. Descriptor and WETH addresses are zero because neither
NFT metadata nor native wrapping is exercised. This is a test-only configuration;
L2 must use validated network dependencies. The official Permit2 helper installs
runtime with a Foundry cheatcode; it does not test Permit2 deployment.

## Supported closure sequence

For final removal attribution:

1. While the NFT exists and enrollment is valid, the authorized curator calls
   canonical `DECREASE_LIQUIDITY` for all remaining liquidity and settles/takes
   currencies. The Hook records the final removal.
2. The owner or an approved operator burns the now-empty NFT. That burn does not
   produce another liquidity activity event.

An LP can remove or burn its position even after curator-wallet revocation.
LP activity is not attributed to the revoked curator. Passport revocation does
not revoke ERC721 approval: Alice must separately remove management approval if
she wants to stop that wallet operating the NFT. Broad NFT approvals remain broad.

### Direct burn-with-liquidity limitation

Pinned PositionManager burns the NFT before invoking PoolManager removal. The
Hook's ownership lookup therefore fails. With empty hookData, exit succeeds and
one UNATTRIBUTABLE removal event reports actual execution amounts and fees, with
zero curator ID/version. The operator is observable, but neither CURATOR nor LP
ownership classification is established. Tests prove funds return and NFT burn.
Strict curator intent rejects this path; use empty data or decrease then burn.
Do not claim complete curator-attributed history. Ownership checks are preserved.

## Other limitations

- Verification is a trusted, one-way prototype flag, with no person-level
  uniqueness, verification revocation or production KYC.
- Enrollment accepts any nonzero manager exposing ownership, but this Hook only
  attributes its configured manager. L2/application code must validate eligible
  positions and the supported pool.
- Ordinary NFT transfer does not update Passport storage. Current-owner mismatch
  suppresses attribution; a new owner may explicitly re-enroll with a new version.
  Transfer away and back can make the old enrollment eligible again. This is not
  a transfer-generation tracking system.
- NFT burn does not clear enrollment storage; `active` alone is not proof of a
  live managed position. Read NFT ownership/transfers and liquidity too. After
  burn, owner-based unenrollment is unavailable; historical records remain.
- The Hook has no explicit pool allowlist. Configure and advertise only the
  demonstrated pool in L2.
- All three classes emit the final event for nonzero supported modifications.
  Fee-only zero-delta changes and empty burns emit no activity.
- After-callback events roll back if later slippage, settlement or batch actions fail.
- Router/intermediary execution, native tokens, metadata, deployed-network
  bytecode compatibility and public testnet execution are not verified by L1.

## L2: local Ethereum demo

Prerequisites: Python 3.9+ (standard library only), Git, and Foundry **v1.10.0**
with `forge`, `cast` and `anvil` on `PATH`. From a fresh clone, initialize the
pinned dependencies; deployment builds the required artifacts automatically:

```sh
git submodule update --init --recursive
python3 scripts/local_demo.py start
```

Keep that terminal open. `start` runs a Cancun Anvil node on loopback port 8545,
chain ID **31337**, with ten unlocked development accounts. In another terminal
at the repository root:

```sh
python3 scripts/local_demo.py deploy
python3 scripts/local_demo.py seed
python3 scripts/local_demo.py verify
```

`deploy` builds pinned artifacts, deploys canonical PoolManager/PositionManager,
two mintable ERC20 tokens, Passport and a CREATE2-mined Hook with permission mask
`0x0f00`, then initializes one hooked pool. The official pinned Permit2 runtime
is provisioned with `anvil_setCode`; it has no deployment transaction.
PositionManager uses zero descriptor and WETH addresses: NFT metadata and native
wrapping are outside this ERC20-only fixture. Verification compares runtime code
against compiled artifacts (masking immutable locations), checks dependency
getters, pool identity and initialization, and validates canonical receipts.

`seed` funds the roles and creates Atlas Liquidity (Bob) and Meridian Capital
(Charlie). Alice owns enrolled NFTs 1 and 2 and an unenrolled NFT 3 available
for a later live enrollment. Wallet consent, NFT approval and enrollment are
separate transactions. A separate security position is exited and burned.
Names/descriptions are unverified presentation metadata mapped to real curator
IDs. Atlas's active management address is read from `activeAtlasManager`, since
seeding includes rotation. Both curators remain ready for new activity.

A clean seed records **98 transactions: 97 successful and one expected reverted
strict-intent transaction**. It emits **14 Hook activities: 7 CURATOR, 6 LP and
1 UNATTRIBUTABLE**. Transactions use real local EVM execution and receipts.
No financial returns or historical timestamps are fabricated.

To discard local chain state and regenerate all artifacts and seed data:

```sh
python3 scripts/local_demo.py recreate
```

`recreate` performs reset, deploy and seed against the running node. `reset`
alone clears chain state and removes the manifest/evidence; follow it with
`deploy` and `seed`. After restarting Anvil, use `recreate` before consuming
artifacts. These operations are local only; the script rejects non-loopback RPC
URLs, a chain ID other than 31337, and non-Anvil nodes. Commands must run
sequentially because they update one shared manifest.

For a different loopback port, supply the same `--rpc-url` to every command,
including `start`, or set `CURATOR_RPC_URL`, for example
`http://127.0.0.1:9545`. Only the unlocked local development accounts are used;
no private keys or credentials are written to the manifest.

### Live demo commands

Run these after seeding; each operation checks its receipt and refreshes decoded
RPC evidence through the deployment verifier:

| Command (after `python3 scripts/local_demo.py`) | Purpose |
|---|---|
| `add --curator atlas` | Add liquidity with the current authorized Atlas manager and strict intent. |
| `remove --curator atlas` | Remove a small amount while keeping the main position alive. |
| `add --curator meridian` / `remove --curator meridian` | Execute the same flow as Charlie. |
| `reject` | Mine an invalid enrollment-version intent; require status 0, no logs and unchanged liquidity. |
| `rotate` | Request/accept a replacement manager, revoke the old member, separately approve the NFT, and execute new activity under the same curator ID. |
| `exit` | Create a separate position, revoke its curator manager, prove Alice receives both tokens on full LP withdrawal, then burn the empty NFT. |
| `verify` | Recheck deployment, identities, ownership, enrollment, activity classifications and receipts; regenerate decoded evidence. |

For example:

```sh
python3 scripts/local_demo.py add --curator atlas
python3 scripts/local_demo.py remove --curator atlas
python3 scripts/local_demo.py reject
python3 scripts/local_demo.py rotate
python3 scripts/local_demo.py exit
python3 scripts/local_demo.py verify
```

Repeated demonstrations add real transactions and change activity counts. The
main positions and available enrollment position remain usable. Use `recreate`
to restore the exact seeded baseline. `reject` returning exit code 0 means its
expected on-chain rejection was verified, not that the transaction succeeded.

### Deployment data and L3 handoff

Generated, Git-ignored files are recreated from source:

- `deployments/local/manifest.json`: schema version, source commit, network/RPC,
  deployment block, role addresses, contract addresses, token metadata, PoolKey
  and pool ID, actual curator IDs, position IDs, active manager, transaction
  hashes/statuses/block hashes, runtime hashes, and ABI paths/SHA-256 hashes.
- `deployments/local/abis/*.json`: exact compiled ABI arrays for Passport, Hook,
  PoolManager, PositionManager, test token and Permit2 allowance interface. Paths
  in `abiPaths` are relative to the manifest directory.
- `deployments/local/evidence.json`: all 15 decoded `LiquidityActivity` fields,
  classification counts, failed transactions, transaction/block hashes, block
  numbers, log indices and actual block timestamps. Event IDs use
  `chainId:transactionHash:logIndex`.

For TypeScript, parse token IDs, liquidity, enrollment versions and signed token
amounts/fees from their **decimal strings into `bigint`**, never `Number`.
`initialSqrtPriceX96` is also a decimal string; bounded enums, ticks, decimals,
counts and local block/time values are JSON numbers. Raw RPC event integers
must likewise remain `bigint` when decoded. Use `network.chainId` and contract
addresses from the manifest rather than hardcoding this local deployment.
`sourceCommit` records HEAD when deployment ran; commit source changes before
recreating when a reproducible committed reference is needed.

`verify` retrieves Hook logs with `eth_getLogs` from `deploymentBlock`, decodes
the event, checks position/pool keys, rejects duplicates and verifies every
recorded receipt's block hash and status. For L3, query the Passport address
with its ABI for registration, verification, wallet consent and enrollment
events; query the Hook address for activity, and PositionManager for NFT
transfers. These events are available through the same local RPC. Refresh the
manifest and evidence after any reset; old transaction hashes are not a live
deployment. A later frontend can demonstrate a new `add`/`remove` transaction
without manually constructing calldata. No L3 data layer is implemented here.

The Hook limitations documented above still apply: direct burn with liquidity
is UNATTRIBUTABLE, empty burns and fee-only zero-delta operations emit no
activity, enrollment storage can outlive an NFT, and revoking Passport
membership does not revoke NFT approval. Token deltas are execution evidence,
not profit or APY. This environment is demo-grade and uses local development
accounts; public testnet deployment and network dependency validation are
deferred to L8.

## L3: lightweight TypeScript data layer

Requires Node.js 22+ and npm in addition to the L2 prerequisites. With Anvil
running and a freshly seeded deployment:

```sh
npm ci
npm run typecheck
npm test
npm run data:summary
```

`data:summary` reads the live RPC and prints protocol counts and curator metrics
as JSON. It does not read `evidence.json`. `npm test` runs offline transformation
tests. To verify actual baseline reads, a live liquidity addition, refresh, and
reset compatibility:

```sh
npm run test:integration
```

The integration test expects the clean 98-transaction L2 seed. It executes the
existing `add` command and restores the baseline with `recreate` in `finally`.
Run it against the local demo only and sequentially with other demo commands.
Anvil stays running afterward. All contract tests remain available separately
through `forge test -vv`.

`data/node.ts` loads the manifest and verifies the SHA-256 hashes of the generated
ABI files; `data/reader.ts` has no filesystem dependency and can also receive
configuration directly. No ABI declarations or deployment addresses are copied
into the TypeScript source. `CURATOR_MANIFEST_PATH` selects a different manifest;
`CURATOR_RPC_URL` overrides its RPC endpoint. The loader defaults to paths relative
to the current working directory. A Next.js server can import the Node entrypoint;
browser consumers can import `data/index.ts` and receive configuration from the
server. No frontend or separate service is required by this layer.

```ts
import { createLocalDataLayer } from './data/node.js';
import { toJson } from './data/index.js';

const data = await createLocalDataLayer();
await data.refresh();
const protocol = await data.getProtocolSummary();
const curators = await data.getCurators();
const profile = await data.getCuratorProfile(curators[0]!.curatorId);
const comparison = await data.compareCurators(curators.map(c => c.curatorId));
const positions = await data.getOwnedPositions(data.config.roles.alice!);
const activity = await data.getActivityRecords({ attributionType: 0 });
const evidence = activity[0]
  ? await data.getTransactionEvidence(activity[0].transactionHash)
  : null;
const json = toJson({ protocol, profile, comparison, positions, activity, evidence });
```

The seven page-facing methods support discovery, passports, comparison, owned
positions and transaction evidence. `getActivityRecords` also filters by curator,
token ID, operator, pool, operation and block range; curator filters select only
CURATOR attribution. `getWalletAssociation` reads the current snapshot's mapping.
Call `refresh()` after a new demo command, then rerun the desired reads. Reads
share the last snapshot until refresh. Recreate/reload the reader with
`createLocalDataLayer()` after resetting the chain, because its deployment receipt
anchor and ABI bundle belong to the deployment that was loaded.

Refresh reconstructs state in memory from deployment-block logs in bounded
2,000-block requests (configurable from 1 to 10,000), deduplicates and sorts by
block/transaction/log, and pins state reads to the captured head. It checks log
block hashes, the final head hash and the deployment receipt anchor to reject
chain changes or stale manifests. RPC errors propagate instead of silently
serving a fallback dataset. The full snapshot exposes registry, consent,
enrollment and NFT lifecycle events alongside all 15 decoded Hook fields.
No database, persistent indexer or background subscription is introduced.

Positions are discovered from the configured canonical PositionManager's NFT
transfers, then checked against current owner, liquidity, enrollment and approvals.
Burned positions remain historical records with no owner and invalid enrollment.
Empty live NFTs are marked closed, while enrollment eligibility is reported
separately. Enrollment validity requires an active nonzero version, matching live
owner, verified curator and the supported hooked pool; it is not an NFT management permission. Current NFT
approval and permission for each active curator wallet are separate fields.
Transfer-away-and-back can restore eligibility under the documented contract
semantics. Enrollments for other PositionManagers can be seen in raw registry
events but are outside this canonical-position view.

Only CURATOR events contribute to curator metrics, including operations by
formerly authorized wallets. Current wallet membership is read on-chain, so
revoked members remain in history without appearing in active counts. Metrics
include operation counts, distinct historically managed position keys, current
valid enrollments, active wallets, first/latest activity, cumulative operation
counts and per-token signed deltas/recorded fees. The demonstrated pool is the
supported token-accounting scope; an unknown attributed pool causes an explicit
error rather than assigning its amounts to these tokens.

Caller delta is payment to the pool when negative and credit when positive;
principal delta is caller delta minus accrued fees. Fee-only zero-liquidity
collections are absent, so recorded accrued fees are not lifetime earnings.
No raw liquidity is added across positions as AUM, and no incompatible token
units are combined. APY, PnL, drawdown, returns and monetary AUM stay `null`.
All wide integer values remain `bigint` internally. `toJson` converts them to
decimal strings recursively at the JSON boundary; it does not guess which strings
to revive. Consumers should use the shared models and explicit `BigInt` conversion.

The npm lockfile pins the dependency tree. A same-major `ws` override supplies
the patched transitive dependency while retaining the selected Viem version;
the data reader uses HTTP transport. Contract dependencies and ABI remain frozen.


## L6: integrated frontend and recording

The approved six-page frontend is in `frontend/`. Install both root and frontend
npm dependencies; keep Anvil running. From the root:

```sh
npm ci
python3 scripts/local_demo.py verify
cd frontend
npm ci
npm run dev -- --port 3001
```

Open **http://localhost:3001**. For a new/reset Anvil node, use the existing L2
`start` and `recreate` workflow first. The frontend server reloads the current
manifest on every request and uses the existing L3 reader; no database or fixture
fallback is introduced. The white landing announcement strip is removed, with
the approved styles preserved.

See [frontend/README.md](frontend/README.md) for wallet configuration, exact account
roles, startup/production commands, recording steps and troubleshooting.
[frontend/INTEGRATION.md](frontend/INTEGRATION.md) explains the live read/write
boundaries; [frontend/VERIFICATION.md](frontend/VERIFICATION.md) distinguishes
actual local-chain/browser checks from the manual wallet-extension check.

After Alice enrolls and separately approves NFT #3 in the frontend, execute:

```sh
python3 scripts/local_demo.py add --curator atlas --token-id 3
```

Refresh Activity & Evidence to inspect the new CURATOR event and receipt. This
runner extension preserves existing commands; it uses the current curator wallet
and on-chain enrollment version rather than fabricating attribution.

Frontend regression commands are `npm run typecheck`, `npm test`, `npm run build`
from `frontend/`. Explicit `npm run test:browser` performs actual Anvil writes
through an automated EIP-1193 test provider and restores the clean seed afterward.
It requires a running frontend and Playwright Chromium; it does not verify a
human wallet-extension confirmation popup. Run it separately from root
`npm run test:integration` and other demo transactions.
