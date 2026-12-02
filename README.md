# Curator Passport

An identity, wallet-consent, position-enrollment and liquidity-activity layer for
Uniswap v4 curators. The smart contract prototype supports direct wallet calls to
one configured canonical PositionManager. Enrollment records attribution intent;
it does **not** grant NFT management permission or restrict strategy execution.

## S1 status

Canonical integration, wallet consent and supported position closure are covered
by executable Foundry tests. There is no public deployment, frontend, indexer or
financial analytics implementation yet. The S1 behavior described here supersedes
older implementation assumptions in the design documents.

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

Dependency revisions are recorded by Git submodules and `foundry.lock`; S1 does
not upgrade them. Solidity is pinned to 0.8.26 and the EVM target is Cancun.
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
  curator events for nonzero additions/removals on enrolled positions.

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

## Canonical integration coverage

`test/CuratorPassportCanonical.t.sol` deploys real PoolManager and PositionManager,
installs real Permit2 runtime using its official precompiled fixture, and
initializes a mined Hook pool with mock ERC20 currencies. The fixture explicitly loads the default deployable Passport and Hook artifacts
from the configured `out/` directory, rather than their test-profile copies.
Alice mints an actual NFT; Bob's identity wallet registers, receives trusted verification and requests
association of a separate management wallet, which accepts. Alice enrolls her
NFT and separately approves the management wallet.

Tests cover exact event fields, additions/removals, missing NFT approval,
noncurator and revoked-wallet suppression, independent LP exits, ownership
transfer/re-enrollment, zero deltas, slippage-revert rollback, supported closure,
direct-burn limitations and callback caller authentication. The five original
adapter tests remain. Registry tests retain their original behavior coverage,
with successful additional-wallet associations updated to include acceptance.

The fixture is ERC20-only. Descriptor and WETH addresses are zero because neither
NFT metadata nor native wrapping is exercised. This is a test-only configuration;
S2 must use validated network dependencies. The official Permit2 helper installs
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
Hook's ownership lookup therefore fails, and the Hook safely skips attribution
without blocking the exit. Tests prove that funds are returned and the NFT is
burned, but no final Passport liquidity event is emitted. Do not claim complete
curator history for this path. Ownership checks are intentionally preserved.

## Other limitations

- Verification is a trusted, one-way prototype flag, with no person-level
  uniqueness, verification revocation or production KYC.
- Enrollment accepts any nonzero manager exposing ownership, but this Hook only
  attributes its configured manager. S2/application code must validate eligible
  positions and the supported pool.
- Ordinary NFT transfer does not update Passport storage. Current-owner mismatch
  suppresses attribution; a new owner may explicitly re-enroll with a new version.
  Transfer away and back can make the old enrollment eligible again. This is not
  a transfer-generation tracking system.
- NFT burn does not clear enrollment storage; `active` alone is not proof of a
  live managed position. Read NFT ownership/transfers and liquidity too. After
  burn, owner-based unenrollment is unavailable; historical records remain.
- The Hook has no explicit pool allowlist. Configure and advertise only the
  demonstrated pool in S2.
- Events report liquidity units, ticks and attribution context, without token
  amounts, pool ID or financial returns. Block/transaction/time context comes
  from chain metadata. LP/unattributable actions emit no Passport activity event.
- Events emitted in before-callbacks are rolled back when the operation reverts.
- Router/intermediary execution, native tokens, metadata, deployed-network
  bytecode compatibility and public testnet execution are not verified by S1.

## Next sprint: deployment

S2 should validate compatible Ethereum testnet PoolManager, PositionManager,
Permit2 and native-wrapper addresses before deployment. Dry-run CREATE2 Hook
mining and deployment, initialize one new hooked test-token pool, and record
chain ID, addresses, pool key, deployment block and receipt hashes. First repeat
the separate Alice/Bob transaction flow against the selected network. Do not
assume published deployment addresses use the exact pinned source revision.

No private keys or RPC secrets belong in tracked configuration. S1 does not
include deployment scripts or authorize a public deployment.
