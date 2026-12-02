> S1 implementation update: see [README.md](README.md) for the verified contract
> behavior, wallet consent API, supported closure and current limitations.
> This document retains the broader design; it is not an implementation checklist.


# Curator Passport — Low-Level Design (LLD)

**A verifiable identity, activity tracking and accountability layer for liquidity curators in the Uniswap v4 ecosystem.**

| Property | Value |
|---|---|
| Document | LLD.md |
| Version | 1.0 |
| Status | Design finalized; implementation pending |
| Architecture | Modular logical components, minimal deployments |
| Blockchain ecosystem | Ethereum |
| Deployment target | Ethereum devnet / public test network |
| Smart contract language | Solidity |
| Development and testing | Foundry |
| Uniswap integration | Uniswap v4 |
| Supported execution path | Direct wallet → canonical PositionManager |
| Primary contracts | CuratorPassport, CuratorPassportHook |

---

# 1. Purpose and scope

## 1.1 Purpose

Curator Passport provides persistent curator identity, wallet authorization, position enrollment and verifiable liquidity activity evidence for liquidity positions managed through Uniswap v4.

It allows liquidity providers (LPs) to associate positions with curators and inspect historical activity associated with those positions.

The system does not guarantee profitability, strategy quality or protection against market risk.

## 1.2 Primary actors

| Actor | Responsibility |
|---|---|
| LP (Alice) | Owns positions and chooses whether to enroll them under a curator |
| Curator (Bob) | Registers an identity, authorizes wallets and manages enrolled positions |
| Verifier | Verifies curator identities |
| Publisher | Publishes authorized performance dataset commitments |
| Indexer | Reads blockchain events and builds historical records |
| Attacker (Charlie) | Attempts impersonation, replay or unauthorized attribution |

## 1.3 MVP scope

The first implementation supports:

- Persistent curator registration.
- Mock identity verification through a trusted verifier role.
- Multiple authorized wallets per curator.
- Wallet authorization and revocation.
- Position enrollment and unenrollment.
- One Uniswap v4 Hook.
- Four liquidity callbacks.
- Canonical PositionManager direct-wallet execution.
- Curator, LP and unattributable activity classifications.
- Event-based activity evidence.
- Off-chain event indexing.
- Basic activity history.
- Ethereum test-network deployment.

## 1.4 Explicit non-goals

The MVP does not include:

- Arbitrary routers or aggregators.
- Multiple PositionManager implementations.
- Swap attribution.
- Multiple blockchain networks.
- Real government-ID verification.
- Storage of personal identity documents.
- Production-grade identity-provider integration.
- Advanced APY, volatility or drawdown calculations.
- Guaranteed financial performance.
- Production-grade decentralized performance publishing.
- Zero-knowledge identity proofs.
- Permissionless curator strategy execution.
- A general-purpose liquidity management vault.

---

# 2. Architecture overview

## 2.1 Component decomposition

The system uses modular logical components with minimal contract deployments.

| Component | Responsibility | Deployment |
|---|---|---|
| Curator Identity | Registration and verification | CuratorPassport |
| Wallet Authorization | Wallet lifecycle | CuratorPassport |
| Position Enrollment | LP-to-curator relationship | CuratorPassport |
| Hook Integration | Observe liquidity operations | CuratorPassportHook |
| Activity Evidence | Emit activity events | CuratorPassportHook |
| Performance Commitments | Publish dataset commitments | Deferred |
| Event Indexer | Process blockchain events | Off-chain service |
| Performance Processor | Calculate metrics | Off-chain service |
| API | Expose indexed information | Off-chain service |
| Frontend | LP and curator interfaces | Deferred until core integration |

## 2.2 Main contracts

### CuratorPassport.sol

Responsible for:

- Curator registration.
- Curator verification.
- Wallet authorization.
- Wallet revocation.
- Position enrollment.
- Position unenrollment.
- Read-only authorization and enrollment queries.

### CuratorPassportHook.sol

Responsible for:

- Uniswap v4 callback integration.
- Position identification.
- Attribution validation.
- Liquidity activity classification.
- Activity event emission.

### Performance commitment contract

Deferred. A separate contract may be introduced later for authorized dataset commitments.

## 2.3 System interaction

```text
                 LP / CURATOR
                       |
                       v
                CuratorPassport
                       |
             Identity and enrollment
                       |
                       v
              Uniswap PositionManager
                       |
                       v
                   PoolManager
                       |
                       v
              CuratorPassportHook
                       |
                Activity Events
                       |
                       v
                   Indexer
                       |
                       v
                   Database
                       |
                       v
              Performance Processor
                       |
                       v
                 Read API / UI
```

The indexer and API are read-only infrastructure. They do not authorize liquidity operations.

---

# 3. Domain model

## 3.1 Curator

Represents a persistent curator identity.

Attributes:

- curatorId
- registered
- verified
- registeredAt
- walletCount

A curator identity remains valid independently of individual wallet addresses.

## 3.2 AuthorizedWallet

Represents a wallet currently authorized to act for a curator.

Attributes:

- walletAddress
- curatorId
- authorization status

One curator may have multiple wallets.

One wallet may have at most one active curator association.

## 3.3 Position

Represents a canonical Uniswap v4 PositionManager NFT.

### Position identity

The canonical position identifier is:

```solidity
bytes32 positionKey = keccak256(
    abi.encode(
        block.chainid,
        address(positionManager),
        tokenId
    )
);
```

Properties:

- Namespaced by chain ID.
- Namespaced by PositionManager address.
- Uses the PositionManager NFT token ID.
- Remains stable across NFT ownership transfers.
- Pool ID and tick range are attributes, not identity components.

Token ID uniqueness and non-reuse must be verified against the pinned PositionManager implementation.

If token IDs can be reused after burning, the identity scheme must include a lifecycle generation or another unique identifier.

## 3.4 PositionEnrollment

Represents the LP's decision to associate a position with a curator.

Attributes:

- positionKey
- curatorId
- enrolledOwner
- enrollmentVersion
- active

Enrollment does not grant PositionManager permissions.

## 3.5 ActivityRecord

Represents one successful liquidity operation observed by the Hook.

Attributes:

- positionKey
- curatorId
- operator
- poolId
- tickLower
- tickUpper
- liquidityDelta
- amount0
- amount1
- enrollmentVersion
- operationType
- attributionType
- blockNumber
- transactionHash
- logIndex
- timestamp

Historical activity is retained off-chain.

## 3.6 PerformanceDataset

Represents a reporting-period dataset and optional on-chain commitment.

This component is deferred from the MVP.

---

# 4. Curator and position identifiers

## 4.1 Curator ID

Use a deterministic bytes32 identifier:

```solidity
bytes32 curatorId = keccak256(
    abi.encode(
        block.chainid,
        address(this),
        nextCuratorNumber++
    )
);
```

Requirements:

- Chain-specific.
- Passport-deployment-specific.
- Based on a monotonically increasing counter.
- Zero hash rejected defensively.
- Counter initialized to a nonzero value.

The hash is collision-resistant in practical use, not mathematically collision-free.

## 4.2 Position key

```solidity
bytes32 positionKey = keccak256(
    abi.encode(
        block.chainid,
        address(positionManager),
        tokenId
    )
);
```

The exact mapping between PositionManager token ID and the value used as the v4 position salt must be verified in the pinned implementation.

---

# 5. Storage design

## 5.1 CuratorPassport storage

Proposed structures:

```solidity
struct Curator {
    bool registered;
    bool verified;
    uint64 registeredAt;
    uint32 walletCount;
}

struct Enrollment {
    bytes32 curatorId;
    address enrolledOwner;
    uint64 version;
    bool active;
}

mapping(bytes32 => Curator) public curators;

uint256 public nextCuratorNumber;

mapping(address => bytes32) public walletToCuratorId;

mapping(bytes32 => Enrollment) public enrollments;
```

Implementation requirements:

- Wallet revocation must decrement active wallet count safely.
- Revocation must not delete historical identity.
- Enrollment version must increase whenever enrollment changes.
- Stale enrollment versions must not authorize attribution.
- Enrollment records must preserve enough information for safe lifecycle transitions.
- Verification revocation must be represented explicitly if supported.
- Zero addresses and zero identifiers must be rejected where invalid.

A separate historical enrollment mapping or event history may be used to preserve prior enrollment information.

## 5.2 Hook storage

The Hook should minimize mutable storage.

Proposed immutable dependencies:

```solidity
IPoolManager public immutable poolManager;

ICuratorPassport public immutable passport;

IPositionManager public immutable positionManager;
```

The exact interface types must match the pinned dependencies.

Do not store complete activity history in contract arrays.

Use events for activity evidence and an off-chain indexer for historical queries.

---

# 6. Contract interfaces and function specifications

## 6.1 CuratorPassport.sol

### registerCurator()

Purpose: Create a curator identity and authorize the registering wallet.

Preconditions:

- Caller is not already associated with an active curator.
- Caller is not the zero address.

Effects:

- Generate curatorId.
- Create curator record.
- Associate caller with curator.
- Increment wallet count.
- Emit CuratorRegistered and WalletAuthorized events.

### verifyCurator(bytes32 curatorId)

Purpose: Verify a registered curator.

Authorization:

- Only verifier role.

Preconditions:

- Curator exists.
- Curator is not already verified.

Effects:

- Mark curator verified.
- Emit CuratorVerified.

### authorizeWallet(address wallet)

Purpose: Associate another wallet with the caller's curator identity.

Authorization:

- Caller must be an authorized wallet.

Preconditions:

- Target wallet is nonzero.
- Target wallet is not already associated with an active curator.

Effects:

- Update wallet association.
- Increment active wallet count.
- Emit WalletAuthorized.

### revokeWallet(address wallet)

Purpose: Revoke a wallet belonging to the caller's curator identity.

Authorization:

- Caller must be an authorized wallet of the same curator.

Policy:

- Any authorized wallet can revoke another wallet belonging to the same curator.
- Self-revocation is permitted.

Effects:

- Clear active wallet association.
- Decrement wallet count safely.
- Emit WalletRevoked.
- Preserve historical activity.

Recovery limitation:

If the curator revokes its only active wallet, it cannot authorize another wallet through the normal flow. No administrative recovery bypass is included in the MVP.

### enrollPosition(address positionManager, uint256 tokenId, bytes32 curatorId)

Purpose: Associate an owned position with a curator.

Authorization:

- Caller must be the current NFT owner.

Preconditions:

- PositionManager is the configured supported manager.
- NFT exists.
- Caller owns the NFT.
- Curator exists and is verified.
- Enrollment transition is valid.

Effects:

- Compute positionKey.
- Increment enrollment version.
- Record curator and enrolled owner.
- Mark enrollment active.
- Emit PositionEnrolled.

### unenrollPosition(address positionManager, uint256 tokenId)

Purpose: Remove the active curator association.

Authorization:

- Caller must be current NFT owner.

Effects:

- Mark enrollment inactive.
- Increment enrollment version.
- Preserve historical enrollment evidence.
- Emit PositionUnenrolled.

### isAuthorizedWallet(address wallet, bytes32 curatorId)

Purpose: Read-only wallet authorization check.

Returns whether wallet is currently authorized for the specified curator.

### getEnrollment(bytes32 positionKey)

Purpose: Read enrollment state for a position.

### getCurator(bytes32 curatorId)

Purpose: Read curator information.

Exact function signatures and return structures may be refined during implementation, but behavior must remain consistent with this specification.

---

# 7. Hook integration

## 7.1 Supported execution path

The MVP supports only:

```text
Direct wallet
     |
     v
Canonical PositionManager
     |
     v
PoolManager
     |
     v
CuratorPassportHook
```

Broader router and multicall support is deferred.

## 7.2 Hook callbacks

Four liquidity callbacks are in scope:

- beforeAddLiquidity
- afterAddLiquidity
- beforeRemoveLiquidity
- afterRemoveLiquidity

The proposed permission mask is:

```text
0x0F00
```

This mask must be confirmed against the pinned v4-core implementation and actual callback permission constants before use.

No swap callbacks are required.

## 7.3 Authentication strategy

Use context-first authentication with signed authorization as a fallback only if required.

First inspect the pinned PositionManager implementation to determine whether its action-lock context exposes the original direct-wallet initiator.

Important distinctions:

- Hook msg.sender is PoolManager.
- Hook callback sender is expected to identify the PositionManager.
- Neither value alone proves the original curator wallet.
- PositionManager action context may expose the original initiator, but this must be verified.

Authentication sequence:

1. Verify callback came from configured PoolManager.
2. Verify callback belongs to the supported PositionManager flow.
3. Recover original initiator using verified PositionManager context.
4. Check active wallet authorization.
5. Check curator verification.
6. Check current position ownership and enrollment.
7. Check enrollment version.
8. Classify operation.

If context is insufficient, implement a narrowly scoped EIP-712 fallback rather than building two complete authorization systems.

## 7.4 Signed authorization fallback

Only implement if source inspection and integration tests prove context-first authentication insufficient.

Potential payload fields:

- curatorId
- positionKey
- positionManager
- executor
- enrollmentVersion
- nonce
- deadline

EIP-712 domain:

- name
- version
- chainId
- verifyingContract

Requirements:

- Verify signature against a currently authorized wallet.
- Consume nonce to prevent replay.
- Enforce deadline.
- Bind authorization to the intended position and operation context.
- Reject stale enrollment versions.

## 7.5 Operation classification

Three classifications:

```solidity
enum AttributionType {
    CURATOR,
    LP,
    UNATTRIBUTABLE
}
```

Rules:

**CURATOR**

- Initiator is authenticated.
- Wallet is authorized.
- Curator is verified.
- Position is actively enrolled.
- Enrollment owner and version are valid.

**LP**

- Operation is initiated by the position owner.
- Operation is not being attributed to a curator.

**UNATTRIBUTABLE**

- Operation is otherwise valid through the supported execution path.
- Initiator cannot be confidently classified as curator or LP.

A failed curator authorization must never be silently converted into successful curator attribution.

A legitimate LP exit must not depend on curator authorization.

If an operation explicitly requests curator attribution and authentication fails, revert that operation.

Do not block all otherwise valid PositionManager operations merely because curator attribution is unavailable.

## 7.6 Before and after callback responsibilities

Before callbacks:

- Validate callback context.
- Identify position.
- Validate authorization where applicable.
- Validate operation classification.
- Reject invalid curator-attributed operations.

After callbacks:

- Read actual liquidity and token deltas.
- Emit activity evidence for successful operations.
- Avoid recording requested amounts as actual execution amounts.

The exact callback parameter types and delta semantics must be verified against the pinned v4 interfaces.

---

# 8. Position lifecycle

## 8.1 Enrollment

- Current NFT owner enrolls position.
- Curator must be verified.
- Enrollment version is incremented.
- Enrollment does not grant PositionManager execution permissions.

## 8.2 Partial removal

- Position remains active.
- Enrollment remains active.
- Removal activity is recorded.

## 8.3 NFT transfer

The positionKey remains unchanged.

After ownership transfer:

- Previous enrollment remains historical.
- Previous owner cannot authorize future curator attribution.
- Hook independently checks current ownership and enrollment.
- Indexer detects ERC-721 Transfer events.
- New owner must explicitly enroll the position again.

The Hook does not observe ordinary ERC-721 transfers directly.

## 8.4 Full removal and burn

- Final successful liquidity activity is recorded.
- PositionManager may burn the NFT.
- Indexer detects transfer to zero address.
- Position is marked closed off-chain.
- Historical records are retained.

Do not blindly call ownerOf(tokenId) during a callback if the NFT may already have been burned.

Verify exact burn and callback ordering in the pinned PositionManager source.

## 8.5 Wallet revocation

- Future curator attribution using the revoked wallet is rejected.
- Historical activity remains.
- Other active curator wallets continue to work.

---

# 9. Event design

## 9.1 Passport events

```solidity
event CuratorRegistered(
    bytes32 indexed curatorId,
    address indexed initialWallet
);

event CuratorVerified(
    bytes32 indexed curatorId,
    address indexed verifier
);

event WalletAuthorized(
    bytes32 indexed curatorId,
    address indexed wallet
);

event WalletRevoked(
    bytes32 indexed curatorId,
    address indexed wallet
);

event PositionEnrolled(
    bytes32 indexed positionKey,
    bytes32 indexed curatorId,
    address indexed owner,
    uint64 enrollmentVersion
);

event PositionUnenrolled(
    bytes32 indexed positionKey,
    bytes32 indexed curatorId,
    uint64 enrollmentVersion
);
```

## 9.2 Hook event

Proposed schema:

```solidity
event LiquidityActivity(
    bytes32 indexed positionKey,
    bytes32 indexed curatorId,
    address indexed operator,
    bytes32 poolId,
    int24 tickLower,
    int24 tickUpper,
    int256 liquidityDelta,
    int128 amount0,
    int128 amount1,
    uint64 enrollmentVersion,
    uint8 operationType,
    uint8 attributionType
);
```

Operation types:

```solidity
enum OperationType {
    ADD_LIQUIDITY,
    REMOVE_LIQUIDITY
}
```

Attribution types:

```solidity
enum AttributionType {
    CURATOR,
    LP,
    UNATTRIBUTABLE
}
```

For LP and unattributable operations:

- curatorId is zero.
- enrollmentVersion is zero.

The exact integer types and signs for amount0, amount1 and liquidityDelta must be verified against the pinned v4 callback interfaces.

Do not emit fabricated or estimated execution deltas.

Block number, transaction hash, log index and timestamp are available through blockchain log metadata and do not need to be duplicated in the event.

---

# 10. Off-chain indexing architecture

## 10.1 Data flow

```text
Passport Events
       |
Hook Events
       |
PositionManager NFT Transfers
       |
       v
Event Listener
       |
       v
Event Processor
       |
Decode / Validate / Deduplicate
       |
       v
Database
       |
       v
Read API / Performance Processor
```

## 10.2 Database tables

### curators

- curator_id
- verified
- registered_at_block

### wallet_authorizations

- wallet_address
- curator_id
- active
- authorized_at_block
- revoked_at_block

### positions

- position_key
- position_manager
- token_id
- current_owner
- current_curator_id
- enrollment_version
- status

### position_enrollments

- position_key
- curator_id
- owner
- enrollment_version
- active
- enrolled_at_block
- unenrolled_at_block

### activity_records

- event_id
- position_key
- curator_id
- operator
- operation_type
- attribution_type
- liquidity_delta
- amount0
- amount1
- block_number
- block_hash
- transaction_hash
- log_index
- block_timestamp
- canonical
- finalized

## 10.3 Event identity

Use:

```text
chainId + transactionHash + logIndex
```

This provides an idempotent event identity.

## 10.4 Reorganization handling

Indexer requirements:

- Track block number and block hash.
- Detect changed canonical block hashes.
- Roll back affected records.
- Replay replacement blocks.
- Mark records finalized according to configured confirmation policy.
- Resume from last committed block after restart.

For the MVP, a single-process indexer and database transactions per processed block are sufficient.

The indexer must never authorize transactions.

---

# 11. Error handling

## 11.1 Passport errors

Invalid state changes must revert.

Examples:

```solidity
error CuratorAlreadyRegistered();
error CuratorNotFound();
error CuratorNotVerified();

error WalletAlreadyAuthorized();
error WalletNotAuthorized();
error InvalidWallet();

error UnauthorizedVerifier();
error UnauthorizedPositionOwner();

error PositionAlreadyEnrolled();
error PositionNotEnrolled();
error InvalidEnrollmentVersion();
```

## 11.2 Hook errors

```solidity
error InvalidPoolManager();
error InvalidPositionManager();
error InvalidOperationContext();
error UnauthorizedCuratorOperation();
```

Reject:

- Unauthorized callback callers.
- Invalid execution context.
- Invalid curator authorization.
- Revoked wallet attribution.
- Stale enrollment.
- Unsupported execution path where it violates the supported-flow boundary.

Preserve legitimate LP exits.

## 11.3 Off-chain errors

| Failure | Handling |
|---|---|
| RPC unavailable | Retry |
| Database unavailable | Retry |
| Duplicate event | Ignore |
| Indexer crash | Resume |
| Chain reorganization | Roll back and replay |
| Missing token price | Mark metric unavailable |
| Incorrect calculation | Recalculate |

---

# 12. Security invariants

The following properties must always hold.

| ID | Invariant |
|---|---|
| INV-01 | A wallet has at most one active curator association. |
| INV-02 | Only the verifier role can verify a curator. |
| INV-03 | Only an authorized wallet can act for a curator. |
| INV-04 | Only current NFT owner can enroll or unenroll a position. |
| INV-05 | Enrollment does not grant PositionManager permissions. |
| INV-06 | Revoked wallets cannot authorize future curator activity. |
| INV-07 | Stale enrollment versions cannot authorize future curator activity. |
| INV-08 | Previous owners cannot use old enrollment after NFT transfer. |
| INV-09 | Legitimate LP withdrawals remain independent of curator authorization. |
| INV-10 | Historical activity is preserved after revocation, transfer and closure. |
| INV-11 | Only configured PoolManager can invoke Hook callbacks. |
| INV-12 | Only supported canonical PositionManager execution can produce curator attribution. |
| INV-13 | Reverted transactions cannot leave partial state changes or activity logs. |
| INV-14 | Off-chain infrastructure cannot authorize on-chain operations. |
| INV-15 | Unauthenticated operations are never falsely attributed to a curator. |
| INV-16 | Financial metrics are not presented as verified when valuation inputs are missing. |

---

# 13. Testing strategy

## 13.1 Framework

Use Foundry.

Tools:

- forge test
- vm.prank
- vm.expectRevert
- vm.expectEmit
- vm.warp
- fuzz testing
- invariant testing
- gas snapshots

## 13.2 Testing layers

### Layer 1: Passport unit tests

Test registration, verification, wallet authorization, revocation and enrollment.

### Layer 2: Hook integration tests

Use the actual pinned Uniswap v4 Core and Periphery contracts.

Deploy locally:

- PoolManager
- PositionManager
- required v4 dependencies
- CuratorPassport
- CuratorPassportHook

Test the canonical direct-wallet flow.

Mocks must not replace real v4 integration tests.

### Layer 3: Lifecycle and security tests

Test:

- NFT transfer
- New owner enrollment
- Partial removal
- Full removal
- NFT burn
- Wallet revocation
- LP exits
- Invalid curator attribution

### Layer 4: Indexer tests

Test:

- Event decoding
- Deduplication
- Restart and recovery
- Block reorganization
- Historical reconstruction
- Missing valuation data

## 13.3 Passport test cases

| ID | Scenario | Expected |
|---|---|---|
| CP-01 | Register curator | Success |
| CP-02 | Duplicate registration | Revert |
| CP-03 | Authorize wallet | Success |
| CP-04 | Assign already-associated wallet | Revert |
| CP-05 | Unauthorized wallet authorization | Revert |
| CP-06 | Unauthorized verification | Revert |
| CP-07 | Authorized verification | Success |
| CP-08 | Revoke wallet | Success |
| CP-09 | Revoked wallet authorization attempt | Revert |
| CP-10 | Owner enrolls position | Success |
| CP-11 | Non-owner enrollment | Revert |
| CP-12 | Unverified curator enrollment | Revert |
| CP-13 | Unenroll position | Success |
| CP-14 | Invalid repeated unenrollment | Revert |

## 13.4 Hook integration test cases

| ID | Scenario | Expected |
|---|---|---|
| HK-01 | Valid Hook configuration | Success |
| HK-02 | Unauthorized callback caller | Revert |
| HK-03 | Curator adds liquidity | Correct curator event |
| HK-04 | Curator removes liquidity | Correct curator event |
| HK-05 | LP adds liquidity | LP classification |
| HK-06 | LP removes liquidity | LP classification |
| HK-07 | Invalid curator attribution | Revert |
| HK-08 | Revoked curator wallet | Revert |
| HK-09 | Stale enrollment | Revert |
| HK-10 | Valid unattributable operation | Unattributable event |
| HK-11 | Reverted liquidity operation | No persistent event |
| HK-12 | Invalid position context | Rejected or unattributed according to policy |

## 13.5 Lifecycle test cases

| ID | Scenario | Expected |
|---|---|---|
| LC-01 | Enroll position | Active enrollment |
| LC-02 | Partial removal | Enrollment remains active |
| LC-03 | Transfer NFT | Old enrollment cannot authorize |
| LC-04 | New owner enrolls | New enrollment version |
| LC-05 | Previous curator attempts operation | Rejected |
| LC-06 | Full liquidity removal | Final activity recorded |
| LC-07 | NFT burned | History preserved |
| LC-08 | Wallet revoked | History preserved |
| LC-09 | LP exits after revocation | Exit possible |
| LC-10 | Stale authorization reused | Rejected |

## 13.6 Indexer test cases

| ID | Scenario | Expected |
|---|---|---|
| IX-01 | Process valid event | Database record |
| IX-02 | Process duplicate event | One record |
| IX-03 | Position transfer | Owner updated |
| IX-04 | Position burn | Position closed |
| IX-05 | Restart indexer | Correct recovery |
| IX-06 | Reorganization | Orphaned data rolled back |
| IX-07 | Missing token price | Metric unavailable |
| IX-08 | Out-of-order events | Consistent reconstruction |

## 13.7 Invariant testing

Important properties:

- Wallet has at most one active curator.
- Enrollment versions never decrease.
- Historical activity is never removed by lifecycle changes.
- Position has at most one active curator enrollment.
- Non-owner cannot enroll a position.
- Failed transactions leave no partial state.
- LP exits do not depend on curator authorization.

## 13.8 Coverage policy

Prioritize all P0 requirements and security edge cases.

Code coverage percentage alone is not proof of security.

Use coverage reports and gas snapshots as supporting evidence, not as substitutes for behavioral tests.

---

# 14. Requirements traceability

| Requirement | Component | Tests |
|---|---|---|
| FR-01 Identity registration | Passport | CP-01, CP-02 |
| FR-02 Verification | Passport | CP-06, CP-07 |
| FR-03 Wallet authorization | Passport | CP-03 to CP-05 |
| FR-04 Wallet lifecycle | Passport | CP-08, CP-09 |
| FR-05 Attribution | Passport + Hook | HK-03 to HK-12 |
| FR-06 Position enrollment | Passport | CP-10 to CP-14 |
| FR-07 Hook integration | Hook | HK-01 to HK-12 |
| FR-08 Activity tracking | Hook | HK-03 to HK-10 |
| FR-09 Historical activity | Hook + indexer | IX-01, IX-02 |
| FR-10 Position lifecycle | All relevant components | LC-01 to LC-10 |
| FR-11 Financial processing | Off-chain processor | IX-07 |
| FR-12 Dataset commitments | Deferred | Deferred |
| FR-13 Revocation | Passport + Hook | CP-08, CP-09, LC-08, LC-09 |
| NFR-01 Security | Contracts | Security tests |
| NFR-02 Identity integrity | Passport | CP tests |
| NFR-03 Data integrity | Hook + indexer | IX tests |
| NFR-04 Privacy | Passport | Storage review |
| NFR-05 v4 compatibility | Hook | Real v4 integration tests |
| NFR-06 Financial safety | Hook + processor | Lifecycle and financial tests |
| NFR-07 Gas efficiency | Contracts | Gas snapshots |
| NFR-08 Reliability | Indexer | IX tests |
| NFR-09 Financial accuracy | Processor | Financial validation tests |
| NFR-10 Transparency | Events + API | Event tests |
| NFR-11 Maintainability | Architecture | Code review |
| NFR-12 Extensibility | Interfaces | Interface tests |

---

# 15. Ethereum devnet deployment architecture

## 15.1 Deployment target

The entire project is intended for deployment and demonstration in the Ethereum ecosystem.

The exact Ethereum devnet or public test network remains to be selected.

Selection criteria:

- Uniswap v4 Core availability.
- Compatible PositionManager deployment.
- Compatible Solidity/compiler configuration.
- Supported RPC provider.
- Sufficient test ETH availability.
- Ability to deploy and verify contracts.

Do not assume that a network has a compatible v4 deployment until verified.

## 15.2 On-chain deployment

Deploy:

1. CuratorPassport.
2. CuratorPassportHook.
3. Required permissions and role configuration.
4. Hook/pool configuration.
5. Supported v4 pool configuration.

Use the official/pinned Uniswap dependencies and verified addresses for the selected network.

## 15.3 Off-chain deployment

Configure the indexer and API to consume events from the selected Ethereum test network.

The database and performance processor remain off-chain services.

## 15.4 Deployment scripts

Deployment scripts must:

- Read network configuration.
- Validate dependency addresses.
- Deploy contracts in the correct order.
- Assign verifier permissions.
- Configure Hook dependencies.
- Validate Hook address permissions.
- Record deployed addresses.
- Verify configuration after deployment.

Never hardcode private keys or secrets in source control.

## 15.5 Network-specific configuration

Keep the following configurable:

- Chain ID.
- RPC endpoint.
- PoolManager address.
- PositionManager address.
- Passport address.
- Hook address.
- Verifier address.
- Deployment account.

The same source code should be deployable locally and on the selected Ethereum test network.

---

# 16. Source-verification gates

These items must be checked against the exact pinned dependency source before implementation is considered complete.

| ID | Verification item | Why it matters |
|---|---|---|
| SG-01 | PositionManager action dispatcher | Understand execution order |
| SG-02 | PositionManager action-lock context | Recover original direct-wallet initiator |
| SG-03 | ReentrancyLock implementation | Verify context behavior |
| SG-04 | Hook data forwarding | Confirm mint/increase/decrease hookData behavior |
| SG-05 | PositionManager callback sender | Confirm expected Hook sender |
| SG-06 | Token ID to position salt mapping | Correct position identity |
| SG-07 | NFT ownership and approvals | Understand authorized operator behavior |
| SG-08 | Full burn callback ordering | Avoid ownerOf after burn |
| SG-09 | Four callback signatures | Match exact interface types |
| SG-10 | Hook permission mask | Confirm 0x0F00 |
| SG-11 | BalanceDelta semantics | Correct token amount signs |
| SG-12 | Liquidity delta semantics | Correct liquidity event values |
| SG-13 | Position token ID reuse | Confirm position identity uniqueness |
| SG-14 | Ethereum network deployment | Confirm compatible v4 dependencies and addresses |

A source inspection is not sufficient by itself for critical behavior. Add a Foundry integration test for the behavior whenever possible.

## 16.1 Required authentication proof

Before implementing curator attribution:

1. Inspect the exact pinned PositionManager.
2. Trace direct wallet execution.
3. Trace PositionManager action-lock behavior.
4. Trace Hook callback invocation.
5. Verify the original initiator can be recovered.
6. Write a Foundry test proving the recovered address equals the initiating wallet.

If the test fails, implement the narrowly scoped signed authorization fallback.

Do not assume that `msg.sender`, callback `sender` or `hookData` independently proves curator identity.

---

# 17. Deferred features

| Feature | Reason for deferral |
|---|---|
| Arbitrary router support | Requires broader attribution and authorization analysis |
| Multiple PositionManagers | Increases compatibility surface |
| Swap attribution | Outside current problem scope |
| Real identity verification | Requires external identity provider |
| Government-ID storage | Privacy and regulatory complexity |
| EIP-712 fallback | Only necessary if verified context is insufficient |
| Performance commitment contract | Not required for core MVP |
| Zero-knowledge proofs | Additional complexity |
| Advanced APY and drawdown | Requires reliable valuations and cash-flow accounting |
| Multiple networks | Increases deployment and indexing complexity |
| Production frontend | Build after core contracts and integration |
| Decentralized indexing | Not needed for first demonstration |
| Production-grade publisher governance | Mock/designated publisher sufficient for prototype |

---

# 18. Implementation order

The implementation should follow dependency order.

## Phase 1 — Dependency verification

- Pin exact Uniswap v4 Core and Periphery versions.
- Inspect PositionManager source.
- Verify callback and action-lock behavior.
- Verify hook permissions.
- Verify tokenId-to-salt mapping.
- Select Ethereum devnet/public test network.

## Phase 2 — CuratorPassport

- Define interfaces and structures.
- Implement curator registration.
- Implement verifier role.
- Implement wallet authorization.
- Implement wallet revocation.
- Implement enrollment.
- Implement read-only queries.
- Write Passport unit tests.

## Phase 3 — Hook

- Implement Hook constructor and dependencies.
- Implement callback permissions.
- Implement position identity.
- Implement context-first authentication.
- Implement attribution classification.
- Implement four liquidity callbacks.
- Emit activity events.
- Write real v4 integration tests.

## Phase 4 — Lifecycle and security

- Test NFT transfers.
- Test partial removal.
- Test full closure.
- Test revocation.
- Test legitimate LP exits.
- Test invalid attribution.
- Add invariant tests.

## Phase 5 — Ethereum test-network deployment

- Implement deployment scripts.
- Deploy Passport.
- Deploy Hook.
- Configure roles.
- Configure pools.
- Verify deployment addresses and configuration.
- Execute end-to-end test transactions.

## Phase 6 — Indexer and demonstration

- Implement event listener.
- Decode Passport and Hook events.
- Store historical activity.
- Implement deduplication.
- Implement basic reorg handling.
- Expose read API.
- Build frontend if time permits.
- Demonstrate curator registration, verification, enrollment and liquidity activity.

---

# 19. Definition of done

The MVP is considered complete when:

1. Curator can register.
2. Verifier can verify curator.
3. Curator can authorize and revoke wallets.
4. LP can enroll an owned PositionManager NFT.
5. Canonical direct-wallet PositionManager execution works.
6. Hook correctly authenticates supported curator operations.
7. LP operations are not falsely attributed.
8. Legitimate LP withdrawals remain possible.
9. Position transfer invalidates old attribution.
10. Partial and full liquidity removal are handled.
11. Activity events contain correct execution evidence.
12. All P0 Foundry tests pass against pinned dependencies.
13. Ethereum test-network deployment succeeds.
14. Indexer reconstructs basic activity history.
15. Deployment and configuration are documented.

Performance dataset commitments, advanced financial metrics and broader router support are not required for MVP completion.

---

# 20. Engineering principles

The following principles govern implementation:

1. Verify source code before assuming external dependency behavior.
2. Prefer simple contracts and explicit interfaces.
3. Keep identity and enrollment separate from PositionManager permissions.
4. Never infer curator identity from an unverified callback sender.
5. Never block legitimate LP exits because curator authentication fails.
6. Preserve historical evidence.
7. Treat indexers as read-only infrastructure.
8. Do not claim financial performance without reliable valuation inputs.
9. Test security invariants, not only happy paths.
10. Deploy the complete demonstration in the Ethereum ecosystem.
11. Keep the initial scope narrow and testable.
12. Avoid adding production-scale complexity before the core system works.

---

**End of LLD**
