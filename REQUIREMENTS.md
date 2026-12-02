> L1 implementation update: [LLD.md](LLD.md) sections 7–9 specify the final Hook
> event, attribution rules and lifecycle boundaries. [README.md](README.md) records
> current verified behavior. Off-chain components remain design only.


# Curator Passport
## Requirements Specification

**Version:** 1.1  
**Status:** Revised Initial Requirements  
**Project:** Curator Passport — A Verifiable Identity, Performance Tracking and Accountability Layer for Uniswap v4 Liquidity Curators

---

# 1. Problem Statement

Liquidity providers (LPs) who delegate liquidity management to third-party curators often lack reliable information to evaluate those curators.

Existing on-chain activity is publicly observable, but it does not automatically provide a standardized, attributable and understandable record of a curator's historical performance.

Three fundamental problems exist:

1. **Lack of persistent identity:** A curator's activity is associated with wallet addresses. A curator can change wallets, making it difficult to maintain a continuous professional identity.
2. **Lack of reliable attribution:** It can be difficult to establish whether a particular liquidity operation was genuinely authorized and performed by a specific curator.
3. **Lack of standardized performance evidence:** LPs lack a consistent way to examine historical liquidity-management activity and the financial outcomes associated with it.

Curator Passport aims to provide a persistent curator identity, an authorization and attribution layer, verifiable activity records, and a foundation for transparent performance reporting.

The system does not guarantee curator honesty, profitability, or protection against investment losses.

# 2. Target Users

## 2.1 Liquidity Provider (LP)

The LP is the primary consumer of Curator Passport.

The LP needs to:
- Identify a curator through a persistent identity.
- Understand which wallets are authorized to act for that curator.
- Authorize the association between a curator and a liquidity position.
- Inspect historical curator activity.
- Access evidence supporting reported performance metrics.
- Retain the ability to withdraw or manage their own liquidity.

## 2.2 Liquidity Curator

The curator manages liquidity positions on behalf of LPs.

The curator needs to:
- Register a persistent identity.
- Complete the prototype's identity-verification process.
- Associate multiple wallets with the same identity.
- Maintain authorized wallet access.
- Build an attributable history of liquidity-management activity.
- Publish verifiable performance records.

## 2.3 Potential Attacker

The system must account for attackers attempting to:
- Impersonate an existing curator.
- Associate unauthorized wallets with a curator.
- Attribute another person's activity to a curator.
- Replay previously authorized operations.
- Publish fabricated or misleading performance evidence.
- Continue acting through revoked credentials or wallets.

# 3. Proposed Solution

Curator Passport will consist of an on-chain identity and authorization system, a Uniswap v4 integration, and a performance-evidence mechanism.

The system will provide:

1. A persistent curator identity independent of individual wallet addresses.
2. A simulated trusted identity-verification mechanism for the prototype.
3. Wallet authorization and lifecycle management.
4. An enrollment and attribution mechanism associating curators with LP positions.
5. A Uniswap v4 hook that records supported liquidity operations.
6. Historical activity evidence.
7. A performance commitment mechanism that anchors cryptographic commitments to performance datasets on-chain.

Financial calculations and historical data processing may be performed by an off-chain component. The frontend and user dashboard are explicitly outside the current MVP.

## 3.1 MVP Objective

Demonstrate that:
- A curator can establish a persistent identity.
- The identity can be associated with multiple authorized wallets.
- An LP can associate a liquidity position with a curator.
- Supported liquidity operations can be authenticated and attributed.
- Relevant activity can be recorded and retrieved.
- A curator's activity dataset can be committed to on-chain.
- The system preserves legitimate LP withdrawal capabilities.

## 3.2 Long-Term Vision

Future versions may support:
- Production-grade identity verification.
- Privacy-preserving identity credentials.
- Multiple Uniswap v4 pools and protocols.
- Advanced financial and risk analytics.
- Public curator profiles and LP dashboards.
- Cross-chain curator identity.
- Independent verification of historical performance datasets.

# 4. Functional Requirements

## FR-01: Curator Identity Registration

The system shall allow a new curator to register and obtain a persistent, unique Curator ID.

The Curator ID shall:
- Be independent of the curator's wallet address.
- Remain unchanged when an authorized wallet is added, removed or replaced.
- Uniquely identify a registered curator within the registry.
- Be associated with the curator's registration and verification status.

## FR-02: Curator Identity Verification

The system shall support identity verification through a simulated trusted verifier for the MVP.

The verification mechanism shall:
- Distinguish registered curators from verified curators.
- Allow only an authorized verifier to establish verification status.
- Prevent arbitrary users from marking their own identity as verified.
- Support verification status changes without deleting historical activity.

The prototype shall use mock verification rather than production KYC.

No government identification documents or sensitive personal information shall be stored directly on-chain.

## FR-03: Wallet Authorization

The system shall allow a curator to associate multiple wallet addresses with one Curator ID.

The system shall:
- Verify control or authorization of a wallet before associating it with a curator.
- Prevent the same wallet from being simultaneously associated with multiple curator identities.
- Restrict wallet authorization changes to permitted actors.
- Preserve the relationship between historical activity and the curator identity.

## FR-04: Wallet Lifecycle Management

The system shall support:
- Adding an authorized wallet.
- Removing an authorized wallet.
- Replacing a compromised or inaccessible wallet.
- Revoking wallet authorization.

Wallet removal or replacement shall not erase previously recorded activity.

Historical operations must remain associated with the curator identity under which they were performed.

## FR-05: Curator Authentication and Attribution

The system shall establish whether a liquidity operation is authorized to be attributed to a particular curator.

The system shall:
- Verify the curator identity associated with an operation.
- Verify that the relevant wallet is authorized.
- Reject invalid, expired or replayed authorization.
- Bind authorization to the relevant position and operation context.
- Prevent unauthorized users from attributing operations to another curator.

The system shall distinguish between:
- An operation authenticated as curator-managed.
- An operation initiated directly by the LP or position owner.
- An operation whose curator attribution cannot be established.

The system must not automatically attribute every operation on an enrolled position to its curator.

## FR-06: Position Enrollment and Authorization Separation

The system shall allow an LP to associate a supported liquidity position with a curator.

Enrollment shall:
- Require an authorized LP or position owner.
- Associate the position with a specific Curator ID.
- Preserve the association and its historical changes.
- Support revocation or replacement of the curator association.

**Enrollment is an attribution relationship, not a grant of PositionManager permissions.**

The system shall distinguish between two independent forms of authorization:

1. **PositionManager authorization:** The permission that allows an address to operate on a position through the Uniswap PositionManager.
2. **Curator Passport authorization:** The permission and evidence that allow an operation to be attributed to a particular curator.

Curator Passport enrollment shall not independently grant the curator the ability to manage an LP's position.

The prototype shall not claim that the hook provides granular strategy restrictions or makes broad ERC-721 approvals safe.

## FR-07: Uniswap v4 Hook Integration

The system shall integrate with Uniswap v4 through a custom hook.

The MVP shall:
- Support a defined set of participating Uniswap v4 pools.
- Use one Curator Passport hook.
- Observe supported liquidity-management callbacks.
- Authenticate supported curator-attributed operations.
- Record relevant operation evidence.
- Preserve normal pool and liquidity-operation behavior when the operation is valid.

The MVP shall focus on liquidity operations, not swap-level curator attribution.

## FR-08: Liquidity Activity Tracking

The system shall record supported liquidity-management activity.

The activity record should capture, where available:
- Curator ID.
- Acting wallet or operator.
- Pool identity.
- Position identity.
- Operation type.
- Operation timestamp or block context.
- Liquidity delta.
- Relevant token amounts.
- Tick range or price-range information.
- Transaction hash or equivalent transaction reference.
- Attribution classification.

The MVP shall prioritize supported add-liquidity and remove-liquidity operations.

The system shall not fabricate unavailable values or treat missing information as zero.

L1 implements the final `LiquidityActivity` schema in LLD section 9.2. Caller token
deltas include accrued position fees, which are separately reported. Principal
can be derived by subtraction after widening to int256. These are execution
amounts, not financial returns. Only nonzero supported liquidity changes emit;
fee-only zero-liquidity operations are outside this history.

## FR-09: Historical Activity Records

The system shall maintain a persistent history of supported curator activity.

The history shall:
- Preserve completed operations.
- Retain activity after wallet removal or replacement.
- Retain activity after curator-position enrollment is revoked.
- Distinguish successful operations from reverted transactions.
- Avoid treating duplicate event processing as separate activity.

The system shall support retrieval of historical records by relevant curator and position identifiers through the system's data layer.

## FR-10: Position Lifecycle Management

The system shall support the lifecycle of an enrolled liquidity position.

The system shall account for:
- Initial enrollment.
- Liquidity additions.
- Partial liquidity removals.
- Full liquidity removal.
- Position closure.
- Position ownership changes or transfers.
- Curator association changes.
- Enrollment revocation.

Historical records must remain available after a position is closed or its curator association changes.

The LP's legitimate ability to withdraw liquidity shall not depend on the continued availability, cooperation or authorization of the curator.

Direct LP-initiated withdrawals shall not be falsely attributed to the curator.

## FR-11: Basic Financial Data Processing

The system shall provide a foundation for calculating curator performance using available activity and valuation data.

The MVP shall prioritize the following metrics:

**Priority 0 — Core activity metrics**
- Total liquidity currently managed, where measurable.
- Number of active positions.
- Number of supported liquidity operations.
- Supported fees collected, where reliably observable.

**Priority 1 — Basic financial metrics**
- Capital deployed.
- Realized profit and loss.
- Unrealized profit and loss, where reliable valuation data exists.
- Net return, subject to documented accounting assumptions.

**Future metrics**
- Annual percentage yield (APY).
- Maximum drawdown.
- Volatility.
- Advanced risk-adjusted returns.
- Portfolio-level allocation analysis.

Financial metrics shall:
- Use documented calculation methods.
- Distinguish realized from unrealized values.
- Account for deposits and withdrawals.
- Identify missing or unreliable valuation data.
- Avoid presenting incomplete calculations as verified results.

Financial calculations may be performed off-chain.

## FR-12: Performance Dataset Commitment

The system shall allow an authorized publisher to commit a cryptographic representation of a defined curator performance dataset on-chain.

The commitment mechanism shall:
- Associate the commitment with a curator identity.
- Record the commitment value.
- Identify the relevant reporting period or dataset version.
- Restrict commitment publication to authorized publishers.
- Support verification of an individual record's inclusion in a committed dataset, where an inclusion-proof mechanism is implemented.
- Preserve previously published commitments.

The system shall distinguish between:

1. **Commitment integrity:** Whether a dataset or record corresponds to an on-chain commitment.
2. **Calculation correctness:** Whether the underlying financial calculations are accurate.
3. **Data completeness:** Whether all relevant activity has been included.

A cryptographic inclusion proof alone shall not be treated as proof that financial calculations are correct or that the dataset contains every relevant activity.

## FR-13: Authorization Revocation and Historical Preservation

The system shall support revocation of:
- Wallet authorization.
- Curator verification status.
- Curator-position enrollment.
- Other applicable permissions.

Revocation shall prevent future actions that require the revoked authorization.

Revocation shall not:
- Delete historical activity.
- Rewrite previously published records.
- Prevent legitimate LP withdrawals.
- Automatically invalidate already published historical commitments.

# 5. Non-Functional Requirements

## NFR-01: Security

The system shall protect identity registration, wallet authorization, curator attribution and performance publication against unauthorized access.

## NFR-02: Identity Integrity

A curator identity shall remain persistent independently of wallet rotation.

The system shall prevent unauthorized identity duplication and wallet association.

## NFR-03: Data Integrity

Historical activity records and performance commitments shall be resistant to unauthorized modification.

## NFR-04: Privacy

Sensitive identity information shall not be stored directly on-chain.

The system shall minimize unnecessary disclosure of personal information.

## NFR-05: Uniswap v4 Compatibility

The hook shall comply with the relevant Uniswap v4 interfaces and callback behavior of the pinned dependencies used by the project.

## NFR-06: Financial Safety

The integration shall not unnecessarily interfere with valid liquidity operations or legitimate LP exits.

## NFR-07: Gas Efficiency

On-chain operations shall minimize unnecessary storage writes and computation.

Gas usage shall be measured for important registry and hook operations.

## NFR-08: Reliability

A failure in an off-chain indexing or analytics component shall not prevent legitimate on-chain liquidity operations.

## NFR-09: Financial Accuracy

Reported financial metrics shall be calculated using documented assumptions and reliable inputs.

Missing or uncertain data shall be explicitly identified.

## NFR-10: Transparency

The system shall expose sufficient on-chain evidence to independently inspect identity-related changes, supported activity and published performance commitments.

## NFR-11: Maintainability

The codebase shall have clearly separated responsibilities for identity management, hook integration and performance commitments.

## NFR-12: Extensibility

The architecture should allow additional pools, metrics, verification mechanisms and data-processing components to be introduced without redesigning the entire system.

# 6. MVP Scope and Non-Goals

## 6.1 Included in MVP

1. Curator identity registration.
2. Simulated trusted identity verification.
3. Multiple wallet authorization.
4. Wallet addition, removal and replacement.
5. Curator authentication and attribution.
6. LP-authorized position enrollment.
7. One Curator Passport hook.
8. A defined participating Uniswap v4 pool configuration.
9. Supported add-liquidity and remove-liquidity tracking.
10. Historical activity evidence.
11. Basic position lifecycle handling.
12. Legitimate LP withdrawal preservation.
13. Basic financial data processing where reliable inputs are available.
14. On-chain performance dataset commitments.
15. Unit, integration and security-oriented tests.
16. Gas measurement for critical operations.

## 6.2 Explicitly Excluded from Current MVP

- Frontend and user dashboard.
- Public curator profile pages.
- LP-facing curator comparison interface.
- Production KYC integration.
- Production zero-knowledge identity verification.
- Universal interception of all Uniswap pools.
- Cross-chain identity.
- Custodial vault infrastructure.
- Automatic liquidity management or trading.
- AI-generated financial recommendations.
- Guaranteed profitability or risk-free liquidity management.
- Production-grade data infrastructure.
- Formal third-party security audit.

These are potential future extensions, not acceptance criteria for the current MVP.

# 7. Acceptance Criteria

## AC-01: Curator Registration

Given an unregistered curator, when a valid registration is submitted, the system shall create a unique persistent Curator ID.

## AC-02: Duplicate Identity Prevention

Given an already registered identity or identity credential, the system shall reject an invalid duplicate registration according to the prototype's verification policy.

## AC-03: Wallet Authorization

Given a registered curator, when a valid wallet-control authorization is submitted, the wallet shall become associated with that curator.

## AC-04: Unauthorized Wallet Rejection

Given a wallet that has not been validly authorized, the system shall reject attempts to associate it with a curator.

## AC-05: Wallet Replacement

Given a curator with an existing authorized wallet, when that wallet is revoked and a replacement is authorized, the Curator ID and historical activity shall remain unchanged.

## AC-06: Unauthorized Attribution Rejection

Given an operation without valid curator authorization, the system shall not attribute the operation to that curator.

## AC-07: Position Enrollment

Given a valid LP or position-owner authorization, the system shall associate the specified supported position with the selected curator.

Enrollment shall not independently grant PositionManager permissions.

## AC-08: Valid Liquidity Operation

Given a valid supported liquidity operation with valid curator authorization, the hook shall process the operation and expose the corresponding activity evidence.

## AC-09: Reverted Operation

Given a liquidity operation that reverts, the system shall not retain a successful activity record for that operation.

## AC-10: Historical Preservation

Given a curator wallet or position enrollment that is revoked, previously recorded activity shall remain retrievable.

## AC-11: Legitimate LP Withdrawal

Given an enrolled position, the LP shall remain able to withdraw liquidity through the supported PositionManager flow even if curator authorization is unavailable or revoked.

The withdrawal shall not be falsely attributed to the curator.

## AC-12: Position Closure

Given a position that has been fully closed, the system shall preserve its historical activity and reflect its closed lifecycle state.

## AC-13: Performance Commitment

Given a valid performance dataset, an authorized publisher shall be able to publish its commitment on-chain.

The system shall reject unauthorized commitment publication.

## AC-14: Commitment Verification

Given a published commitment and a valid inclusion proof, the system shall be able to verify that the supplied record belongs to the committed dataset.

This shall not be represented as proof of financial calculation correctness or dataset completeness.

## AC-15: Missing Valuation Data

Given incomplete or unavailable valuation data, the financial processing component shall identify the affected metric as unavailable or incomplete rather than fabricate a value.

## AC-16: Duplicate Activity Processing

Given the same activity event is processed more than once by the off-chain data layer, the system shall avoid creating duplicate historical records.

## AC-17: Gas Measurement

The project shall measure gas usage for important registration, wallet authorization, enrollment, liquidity callback and commitment operations.

# 8. Edge Cases and Failure Scenarios

## EC-01: Duplicate Curator Registration

Two registration attempts use the same identity credential.

The system must apply the identity uniqueness policy and prevent unauthorized duplicate identities.

## EC-02: Duplicate Wallet Association

A wallet already associated with one curator attempts to associate with another curator.

The system must reject the conflicting association.

## EC-03: Unauthorized Wallet Linking

An attacker attempts to associate a wallet they do not control with a curator.

The system must reject the association.

## EC-04: Compromised Wallet

A curator's authorized wallet is compromised.

The curator or permitted administrator must be able to revoke it and authorize a replacement without losing historical activity.

## EC-05: Revoked Curator

A curator's verification or authorization status is revoked while positions remain enrolled.

The system must prevent new curator-attributed actions that require the revoked status while preserving legitimate LP exit functionality.

## EC-06: Fabricated Attribution

An attacker attempts to attribute another wallet's operation to a curator.

The system must reject invalid attribution.

## EC-07: Untrusted Intermediary

A liquidity operation passes through an intermediary or multicall contract.

The system must not assume that the callback's immediate caller is necessarily the human operator or curator.

The MVP shall explicitly define which execution paths it supports. Unsupported paths must not receive fabricated curator attribution.

## EC-08: Replayed Authorization

An attacker reuses a previously valid authorization payload.

The system must reject replayed or expired authorization.

## EC-09: Reverted Liquidity Operation

A liquidity operation fails during execution.

No successful activity record shall be retained for the reverted operation.

## EC-10: Duplicate Event Processing

An off-chain indexer processes the same event more than once.

The data layer must prevent duplicate activity records.

## EC-11: Chain Reorganization

An indexed event is later removed or replaced due to a chain reorganization.

The data layer must support reconciliation with canonical chain state.

## EC-12: Partial Liquidity Removal

A position undergoes multiple partial removals.

The system must preserve the correct lifecycle and historical operation sequence.

## EC-13: Full Position Closure

A position is completely closed.

The system must preserve its historical record and must not depend on the continued existence of an active position NFT during every hook callback.

## EC-14: Position Ownership Transfer

An enrolled position is transferred to another owner.

The system must not assume the previous owner's enrollment or authorization remains valid for the new owner.

The exact transfer and re-enrollment behavior must be defined during technical design.

## EC-15: Missing Financial Data

A required token valuation or accounting input is unavailable.

Affected metrics must be identified as incomplete or unavailable.

## EC-16: Out-of-Scope Activity

An operation occurs on a pool or through an execution path not supported by the MVP.

The system must not claim that the operation was authenticated or tracked if it cannot establish that fact.

## EC-17: No Historical Activity

A registered curator has no supported liquidity activity.

The system must represent the absence of activity without inventing performance data.

## EC-18: Negative Performance

A curator has negative realized or unrealized performance.

The system must preserve and report negative outcomes accurately rather than suppressing them.

## EC-19: LP Withdrawal During Curator Revocation

An LP attempts to remove liquidity after the curator's authorization has been revoked.

The LP's legitimate withdrawal must remain possible.

## EC-20: Off-Chain Service Failure

The indexer or analytics component becomes unavailable.

Legitimate on-chain liquidity operations must not depend on the availability of that service.

## EC-21: Unauthorized Performance Publication

An unapproved publisher attempts to publish a performance commitment.

The system must reject the publication.

## EC-22: Invalid Performance Proof

A supplied inclusion proof does not correspond to the published commitment.

The verification process must reject the proof.

# 9. Assumptions and Dependencies

1. The MVP will use the Uniswap v4 architecture and pinned dependencies selected by the project.
2. The prototype will use a simulated trusted identity verifier.
3. The MVP will support a deliberately limited set of Uniswap v4 liquidity operations.
4. The system will not attempt to intercept or authenticate every possible Uniswap v4 execution path.
5. The curator identity registry will be the source of truth for curator identities and wallet associations.
6. The hook will rely on explicit authorization and verified execution context rather than assuming callback sender identity proves curator identity.
7. PositionManager ownership and approvals will remain separate from Curator Passport attribution authorization.
8. Financial calculations may rely on an off-chain indexing and valuation component.
9. The performance commitment mechanism will establish dataset integrity, not independently certify financial correctness.
10. The MVP will prioritize contract correctness, authorization, activity evidence and test coverage over frontend development.

# 10. Definition of Success

The MVP will be considered successful when:

1. A curator can register a persistent identity.
2. A curator can verify their identity through the simulated verifier.
3. Multiple wallets can be securely associated with that identity.
4. Wallet authorization can be revoked or replaced without losing historical records.
5. An LP can explicitly enroll a supported position with a curator.
6. Supported curator liquidity operations can be authenticated and attributed.
7. Unauthorized attribution and replay attempts are rejected.
8. Historical activity remains available after revocation, wallet changes and position closure.
9. Legitimate LP withdrawals remain possible independently of curator authorization.
10. A performance dataset can be committed on-chain and its inclusion proofs verified.
11. Core contracts pass unit and integration tests.
12. Important edge cases and security assumptions are covered by tests.
13. Gas usage for critical operations is measured and documented.

**The primary success criterion is not a polished user interface. It is a technically sound, testable and verifiable identity, authorization and activity-accountability system for Uniswap v4 liquidity curators.**
