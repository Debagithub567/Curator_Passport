> L1 implementation update: [LLD.md](LLD.md) sections 7–9 specify the final Hook
> event, attribution rules and lifecycle boundaries. [README.md](README.md) records
> current verified behavior. The implemented L3/API/frontend architecture and public deployment status are described in [PUBLIC_DEPLOYMENT.md](PUBLIC_DEPLOYMENT.md).


# Curator Passport — High-Level Design

**Version:** 1.0  
**Status:** HLD Finalized — Pending LLD and Technical Validation  
**Protocol:** Uniswap v4  
**Architecture:** Modular on-chain core + off-chain data infrastructure  
**Target:** Hackathon demonstration

---

## 1. Overview

Curator Passport is a verifiable identity, activity-tracking and accountability layer for liquidity curators in the Uniswap v4 ecosystem.

It enables:

- Persistent curator identities independent of individual wallets.
- Multiple authorized wallets per curator.
- LP-approved position enrollment.
- Authenticated attribution of supported liquidity operations.
- Historical activity tracking.
- Future performance measurement and verifiable performance commitments.

The architecture separates protocol-critical authorization from off-chain historical processing and presentation.

### Core principle

The blockchain establishes identity, authorization, enrollment and supported activity evidence. Off-chain services organize and analyze that information.

The frontend is not required for protocol correctness or legitimate liquidity exits.

---

## 2. Architecture Goals

1. Establish persistent curator identities.
2. Support wallet authorization, replacement and revocation.
3. Allow LPs to enroll positions under curators.
4. Authenticate and attribute supported liquidity operations.
5. Integrate with Uniswap v4 through a hook.
6. Preserve historical activity after revocation or closure.
7. Support off-chain historical queries.
8. Support future performance calculations and dataset commitments.
9. Minimize implementation and deployment complexity.
10. Allow frontend integration after core completion.

---

## 3. Constraints and Design Principles

- Support one canonical Uniswap v4 PositionManager path initially.
- Start with direct wallet-to-PositionManager execution.
- Support only explicitly configured pools.
- PositionManager authorization and Passport attribution are separate.
- Position enrollment does not grant PositionManager permissions.
- The hook must not trust arbitrary user-supplied curator IDs.
- The hook must not assume callback `msg.sender` identifies the curator.
- Legitimate LP exits must remain independent of curator authorization.
- Off-chain services must never authorize liquidity operations.
- Detailed historical information belongs in events and off-chain storage, not expensive contract storage.
- Advanced performance metrics must not delay core functionality.
- Exact Uniswap v4 behavior must be verified against pinned dependencies.

---

## 4. Logical Architecture

The system contains six core logical components and two optional integration components.

Logical separation does not require separate deployments.

### 4.1 Curator Registry

**Location:** On-chain  
**Priority:** P0

Responsibilities:

- Register unique curator identities.
- Assign persistent curator IDs.
- Maintain verification status.
- Associate multiple wallets with a curator ID.
- Verify wallet ownership during authorization.
- Support wallet revocation and replacement.
- Preserve historical identity independently of wallet changes.

Identity verification uses a separate `VERIFIER_ROLE`.

No personal identity documents are stored on-chain.

### 4.2 Position Enrollment

**Location:** On-chain  
**Priority:** P0

Responsibilities:

- Allow an LP to enroll an eligible position under a curator.
- Maintain curator-position relationships.
- Track enrollment status and version.
- Support curator replacement and revocation.
- Preserve historical attribution after enrollment changes.

Enrollment is an attribution relationship, not a PositionManager permission.

The LP retains independent control over the position.

Deployment decision:

Position Enrollment is a separate logical responsibility. Its physical contract boundary will be decided in LLD. It may initially be implemented inside the Registry contract.

### 4.3 Curator Passport Hook

**Location:** On-chain  
**Priority:** P0

Responsibilities:

- Integrate with supported Uniswap v4 pools.
- Observe supported liquidity additions and removals.
- Validate curator attribution.
- Check wallet authorization and position enrollment.
- Emit structured activity events.
- Reject invalid curator-attributed operations.
- Preserve legitimate LP exit paths.

Validated L1 callbacks:

- `beforeAddLiquidity`
- `afterAddLiquidity`
- `beforeRemoveLiquidity`
- `afterRemoveLiquidity`

Validated permission mask: `0x0F00`; no return-delta permissions.

Before callbacks authenticate context and optional strict curator intent. After
callbacks emit one nonzero-liquidity activity record, classified CURATOR, LP or
UNATTRIBUTABLE, with pool ID, actual caller token deltas and separate accrued
fees. No before/after storage cache is used. Exact ABI and sign conventions are
in LLD section 9.2. Direct burn records UNATTRIBUTABLE evidence because NFT
ownership is already unavailable; supported curator closure decreases to zero
before burning. Transfer away and back is not permanently invalidated; see LLD
section 8.3. The Hook cannot claim detection of every ownership transition.

Out of scope:

- Swap attribution.
- Arbitrary third-party position managers.
- Arbitrary routers and intermediaries.
- Universal compatibility with all liquidity-management flows.

### 4.4 Activity Indexer

**Location:** Off-chain  
**Priority:** P0

Responsibilities:

- Read on-chain activity events.
- Associate events with curator identities and positions.
- Maintain historical activity records.
- Prevent duplicate processing.
- Handle chain reorganizations and finality.
- Support queries by curator and position.
- Preserve history after revocation and closure.

The indexer is not an authorization authority.

### 4.5 Performance Processor

**Location:** Off-chain  
**Priority:** P1

Responsibilities:

- Process indexed activity.
- Calculate activity metrics.
- Aggregate supported fee information.
- Calculate financial metrics only when reliable accounting and valuation data exist.
- Identify missing data.
- Generate versioned performance datasets.

Priority:

P0:
- Operation counts.
- Tracked position counts.
- Liquidity additions and removals.
- Historical activity.

P1:
- Supported fees.
- Position-level PnL where reliable inputs exist.

P2:
- APY.
- Drawdown.
- Volatility.
- Portfolio-level return.

### 4.6 Performance Commitment

**Location:** On-chain  
**Priority:** P1

Responsibilities:

- Accept commitments from a designated publisher.
- Store dataset commitment hashes or Merkle roots.
- Associate commitments with reporting periods and versions.
- Support inclusion-proof verification.

A valid Merkle inclusion proof proves membership in a committed dataset. It does not independently prove that the dataset is correct or complete.

The initial publisher is a designated project-controlled account. This centralized trust assumption must be disclosed.

### 4.7 Backend Read API

**Location:** Off-chain  
**Priority:** Conditional P1

Responsibilities:

- Expose indexed historical activity.
- Expose available performance information.
- Provide structured read interfaces for a future frontend.

Simple on-chain information may be read directly through RPC. A backend API is needed only where historical or aggregated data requires it.

### 4.8 Frontend

**Location:** Client application  
**Priority:** P2 — deferred

Responsibilities:

- Connect wallets.
- Display curator identity.
- Initiate user-authorized transactions.
- Support position enrollment.
- Display historical activity.
- Display available performance information.

Frontend development begins only after core contracts, tests and integration are complete.

---

## 5. Architecture Diagram

```mermaid
flowchart TB
    LP[Liquidity Provider]
    C[Curator]
    PM[Uniswap PositionManager]
    Pool[Uniswap PoolManager]

    subgraph ONCHAIN[On-chain Layer]
        Registry[Curator Registry]
        Enrollment[Position Enrollment]
        Hook[Curator Passport Hook]
        Commitment[Performance Commitment]
    end

    subgraph OFFCHAIN[Off-chain Layer]
        Indexer[Activity Indexer]
        Processor[Performance Processor]
        DB[(Historical Database)]
        API[Optional Read API]
    end

    FE[Deferred Frontend]

    C --> Registry
    LP --> Enrollment

    C --> PM
    LP --> PM
    PM --> Pool
    Pool --> Hook

    Hook --> Registry
    Hook --> Enrollment
    Hook --> Indexer

    Indexer --> DB
    DB --> Processor
    Processor --> Commitment
    DB --> API
    API --> FE

    FE --> Registry
    FE --> Enrollment
    FE --> PM
```

---

## 6. On-chain and Off-chain Boundaries

| Responsibility | Location |
|---|---|
| Curator identity | On-chain |
| Verification status | On-chain |
| Wallet authorization | On-chain |
| Wallet revocation | On-chain |
| Position enrollment | On-chain |
| Attribution authorization | On-chain |
| Liquidity operation observation | Hook |
| Activity evidence | On-chain events |
| Historical activity queries | Off-chain |
| Event deduplication | Off-chain |
| Reorganization handling | Off-chain |
| Financial calculations | Off-chain |
| Dataset generation | Off-chain |
| Performance commitment | On-chain |
| Dashboard | Frontend |

### Event storage principle

Essential state belongs in contract storage.

Detailed historical activity is emitted as events and collected by the indexer.

The indexer must use a unique event identifier such as:

`chainId + transactionHash + logIndex`

This prevents duplicate historical records.

---

## 7. Component Interaction Workflows

### 7.1 Curator Registration

1. Curator connects a wallet.
2. Curator requests registration.
3. Registry checks uniqueness.
4. Registry assigns a curator ID.
5. Curator submits a verification request.
6. Authorized verifier approves or rejects it.
7. Registry records the verification status.

### 7.2 Wallet Authorization

1. Registered curator requests to authorize another wallet.
2. The new wallet proves control.
3. Registry validates the request.
4. Wallet is associated with the curator ID.
5. Curator can revoke the wallet later.

### 7.3 Position Enrollment

1. LP owns an eligible position.
2. LP selects a registered curator.
3. LP submits an enrollment transaction.
4. Enrollment checks LP authority and curator eligibility.
5. Enrollment relationship is stored.
6. Enrollment version and status are recorded.

Enrollment does not grant the curator PositionManager permissions.

### 7.4 Curator Liquidity Operation

1. Curator initiates a supported operation through the canonical PositionManager.
2. PositionManager performs its own permission checks.
3. PoolManager invokes the hook.
4. Hook verifies the trusted execution context.
5. Registry validates wallet authorization.
6. Enrollment validates the curator-position relationship.
7. Hook permits or rejects the curator-attributed operation.
8. Successful activity generates events.

If the exact execution context cannot be reliably identified, the implementation must use a validated alternative, such as a narrowly scoped signed authorization payload.

### 7.5 LP-Initiated Withdrawal

1. LP initiates a legitimate withdrawal.
2. PositionManager performs its authorization checks.
3. Hook must not require curator authorization for a legitimate LP exit.
4. The action must not be falsely attributed to the curator.
5. If observable, record it as LP-initiated or unattributed.

### 7.6 Activity Indexing

1. Indexer reads emitted events.
2. Indexer identifies transaction and log position.
3. Duplicate processing is prevented.
4. Event is associated with curator and position.
5. Historical database is updated.
6. Activity becomes available for queries.

### 7.7 Performance Processing

1. Processor retrieves indexed activity.
2. Aggregates supported metrics.
3. Retrieves valuation data if needed.
4. Calculates available metrics.
5. Marks incomplete values explicitly.
6. Generates a versioned dataset.

### 7.8 Performance Commitment

1. Processor prepares a dataset.
2. Designated publisher submits its commitment.
3. Contract verifies publisher permission.
4. Commitment and reporting period are recorded.
5. Inclusion proofs can be checked against the commitment.

---

## 8. Security and Trust Boundaries

### 8.1 Identity

Registry is the source of truth for curator identity and wallet authorization.

### 8.2 Verification

A dedicated `VERIFIER_ROLE` approves curator identity status.

The prototype uses a test verifier wallet. No real identity documents or external identity provider are required.

### 8.3 Position Authorization

Two independent permissions exist:

**PositionManager authorization**
- Determines who can manage the position.

**Passport attribution authorization**
- Determines whether an operation can be attributed to a registered curator.

Enrollment never grants management rights.

### 8.4 Hook Authorization

The hook must validate:

- Trusted PositionManager execution context.
- Authorized curator wallet.
- Correct curator identity.
- Correct enrolled position.
- Valid additional authorization where required.

Do not blindly trust callback sender, user-supplied curator IDs or untrusted intermediary data.

### 8.5 Off-chain Trust

Indexer and Performance Processor do not authorize operations.

Their records must be traceable to blockchain evidence and disclosed calculation assumptions.

### 8.6 Performance Publisher

A designated project-controlled account publishes commitments.

This is a trusted publisher assumption, not a decentralized oracle.

### 8.7 Exit Safety

Legitimate LP exits must not depend on:

- Curator availability.
- Backend availability.
- Indexer availability.
- Frontend availability.

---

## 9. Failure Handling

| Failure | Expected behaviour |
|---|---|
| Curator authorization cannot be verified | Reject curator-attributed operation |
| Invalid or expired signature | Reject attributed operation |
| Wallet revoked | Reject future attribution through wallet |
| LP legitimate withdrawal | Do not require curator authorization |
| Indexer offline | Recover from blockchain events |
| Duplicate event | Process once |
| Chain reorganization | Reconcile affected records |
| Database unavailable | Retry and rebuild affected data |
| Performance processing fails | Delay metrics; do not affect liquidity |
| Unauthorized commitment | Reject publication |

### Failure principles

**Fail-closed:** Unverifiable curator authorization is rejected.

**Independent exit:** Legitimate LP withdrawals remain available.

**Fault isolation:** Off-chain failures do not disable core protocol authorization.

**Idempotency:** Processing an event more than once must not create duplicate records.

---

## 10. External Dependencies

### Smart contract dependencies

- Uniswap v4 Core.
- Uniswap v4 Periphery.
- PositionManager.
- Solidity.
- Foundry.

### Blockchain infrastructure

- One EVM-compatible network.
- RPC endpoint.
- Wallet for transaction signing.

### Off-chain infrastructure

- Event indexing mechanism.
- Historical database.
- Performance processing service.
- Optional backend read API.

### External data

- Price and valuation data only when financial metrics require it.
- No external identity-verification provider for the prototype.

### Version management

Pin the exact versions of Uniswap Core, Periphery, Solidity and development tooling.

Use the exact source code in the project dependencies as the implementation reference.

---

## 11. Technical Assumptions Requiring Validation

The following must be verified before relying on them in implementation:

1. PositionManager action dispatch and supported hookData forwarding.
2. PositionManager authorization checks.
3. Trusted execution-context sender recovery.
4. Callback sender and callback parameters.
5. Canonical position identifier and salt derivation.
6. Position NFT transfer behaviour.
7. Full position closure behaviour.
8. Hook callback ordering and permission bits.
9. LP withdrawal behaviour during enrollment or curator revocation.
10. Reverted operation and event behaviour.

These are research and LLD validation tasks, not established facts merely because they appear in this architecture.

---

## 12. Hackathon Scope

### P0 — Core protocol

1. Curator Registry.
2. Separate verifier role.
3. Wallet authorization and revocation.
4. Position Enrollment.
5. Curator Passport Hook.
6. Supported liquidity operation attribution.
7. Structured activity events.
8. Core security and integration tests.

### P0 — Historical activity

9. Activity Indexer.
10. Historical activity storage.
11. Duplicate-event handling.
12. Basic historical queries.

### P1 — Performance

13. Basic activity metrics.
14. Reliable financial metrics where data permits.
15. Versioned performance dataset.
16. Designated publisher.
17. On-chain commitment and proof verification.

### P2 — Presentation

18. Backend read API if required.
19. Simple frontend design.
20. Wallet integration.
21. Curator identity and position enrollment views.
22. Activity history and basic performance display.

Frontend work begins only after core functionality and integration tests are complete.

### Explicit initial exclusions

- Arbitrary position managers.
- Arbitrary routers and complex intermediary paths.
- Swap attribution.
- Multiple networks.
- Real identity verification.
- Advanced financial analytics.
- Production-grade oracle infrastructure.

---

## 13. Requirements Traceability

| Requirement | Primary component |
|---|---|
| FR-01, FR-02 | Curator Registry |
| FR-03, FR-04 | Curator Registry |
| FR-05 | Hook + Registry |
| FR-06 | Position Enrollment |
| FR-07 | Hook |
| FR-08 | Hook + Indexer |
| FR-09 | Activity Indexer |
| FR-10 | Enrollment + Hook + Indexer |
| FR-11 | Performance Processor |
| FR-12 | Performance Commitment |
| FR-13 | Registry + Enrollment |

---

## 14. Architectural Success Criteria

The architecture is successful when:

- Curator identity persists independently of wallets.
- Only authorized wallets can act as registered curators.
- LPs control position enrollment.
- Enrollment does not grant management permissions.
- Supported liquidity operations can be attributed securely.
- Legitimate LP exits remain possible.
- Historical activity survives revocation and closure.
- Off-chain processing cannot override on-chain authorization.
- Performance claims expose their data limitations.
- The core system works without a frontend.
- A simple frontend can be integrated later without redesigning the core.

---

**End of ARCHITECTURE.md v1.0**
