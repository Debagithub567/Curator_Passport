# Curator Passport

**A verifiable identity, performance tracking and accountability layer for liquidity curators in the Uniswap v4 ecosystem.**

- Version: 1.0
- Status: Initial Requirements Specification

---

## 1. Problem Statement

The Uniswap v4 ecosystem presents two significant challenges for liquidity providers who rely on professional liquidity curators to manage their capital.

### 1.1 Lack of Performance Transparency

Liquidity providers, particularly those with limited experience in decentralized finance, may lack sufficient information about the historical performance, risk exposure and liquidity management activities of individual curators.

Without standardized and verifiable performance records, liquidity providers must often rely on reputation, personal trust or self-reported financial performance when selecting a curator.

This information asymmetry makes informed decision-making difficult.

### 1.2 Lack of Persistent Identity and Accountability

Curators operating through blockchain wallets can potentially abandon existing wallet addresses and establish new ones without carrying forward their previous reputation.

The absence of a standardized and persistent identity mechanism makes it difficult for liquidity providers to establish accountability and assess a curator's historical activities across authorized wallets.

Although identity verification alone cannot prevent financial misconduct, a verifiable identity and activity history can improve transparency and accountability.

---

## 2. Target Users

### 2.1 Primary Users — Liquidity Providers

Individuals or organizations that provide capital and require reliable information about professional liquidity curators before delegating liquidity management responsibilities.

Their primary requirements include:

- Transparent historical performance.
- Verifiable curator identity.
- Understandable financial metrics.
- Historical risk assessment.
- Evidence-based curator comparison.

### 2.2 Secondary Users — Liquidity Curators

Individuals, teams or organizations responsible for managing liquidity positions and making financial management decisions on behalf of liquidity providers.

Their primary requirements include:

- Persistent professional identity.
- Verifiable historical performance records.
- Management of authorized wallets.
- Reputation continuity across wallet changes.
- Demonstration of professional credibility.

---

## 3. Proposed Solution

Curator Passport proposes an identity, verification, activity tracking and performance accountability layer for liquidity curators operating within the Uniswap v4 ecosystem.

Each registered curator shall receive a persistent digital identity associated with their authorized wallet addresses.

For participating Uniswap v4 pools, supported liquidity management operations shall pass through an authenticated process in which the Curator Passport hook validates curator attribution and records evidence of successfully executed operations.

The recorded information shall be processed into historical activity records and financial performance metrics, which liquidity providers can access through an understandable dashboard.

### 3.1 Minimum Viable Product

The initial prototype shall demonstrate identity registration, authenticated curator attribution, wallet management, liquidity activity tracking and historical performance visualization using a participating Uniswap v4 pool.

Identity verification shall be demonstrated using a simulated trusted verification mechanism.

### 3.2 Long-Term Vision

Curator Passport aims to become a standardized and portable identity and accountability infrastructure across the Uniswap v4 liquidity management ecosystem.

Future integrations may allow participating protocols, vaults and liquidity management platforms to authenticate curators and contribute verifiable activity records to a shared professional history.

Universal ecosystem coverage shall depend on future protocol integrations and adoption.

---

## 4. Functional Requirements

### FR-01: Curator Identity Registration

The system shall assign a unique and persistent identity to each successfully registered curator.

### FR-02: Identity Verification

The system shall require verification from an authorized identity verifier before granting verified curator status.

The prototype shall demonstrate this functionality using a simulated verification mechanism.

### FR-03: Wallet Authorization

The system shall allow registered curators to associate multiple wallet addresses with their persistent identity.

Wallet registration shall require appropriate authorization and proof of wallet control.

### FR-04: Wallet Lifecycle Management

The system shall allow curators to add, remove and replace authorized wallet addresses.

Changes to wallet authorization shall not delete or alter previously recorded historical activities.

### FR-05: Curator Authentication and Attribution

The system shall authenticate the curator responsible for supported liquidity management operations.

Only appropriately authorized entities shall be permitted to attribute an operation to a registered curator.

### FR-06: Hook-Based Verification

The Curator Passport hook shall validate curator attribution for supported liquidity operations within participating Uniswap v4 pools.

The system shall reject unauthorized attempts to attribute liquidity management operations to another curator.

### FR-07: Liquidity Activity Tracking

The system shall record evidence of successfully executed supported curator activities, including:

- Addition of liquidity.
- Removal of liquidity.
- Changes to liquidity positions.
- Position rebalancing through supported operations.

Recorded activity information shall include, where reliably available:

- Curator identity.
- Authorized wallet or authenticated operator address.
- Pool identifier.
- Position identifier.
- Operation type.
- Block timestamp.
- Liquidity changes.
- Token amount changes.
- Position price range.
- Transaction reference.

### FR-08: Historical Record Management

The system shall maintain historical liquidity activity records associated with each persistent curator identity.

Historical records shall remain accessible after wallet authorization changes.

### FR-09: Position Lifecycle Tracking

The system shall associate supported liquidity operations with their corresponding positions to establish a chronological history of position creation, modification and closure.

### FR-10: Performance Analysis

The system shall calculate supported curator performance metrics using verifiable activity records and documented valuation inputs.

Potential metrics include:

- Total capital managed.
- Liquidity deployment history.
- Gross fees earned.
- Realized and unrealized profit or loss.
- Net returns.
- Maximum drawdown.
- Position allocation.
- Historical activity frequency.

Metrics shall only be displayed when sufficient reliable data is available.

### FR-11: Liquidity Provider Dashboard

The system shall provide liquidity providers with an accessible interface for viewing:

- Curator verification status.
- Historical liquidity activities.
- Position management history.
- Supported financial performance metrics.
- Historical performance charts.
- Data coverage and limitations.

Liquidity providers shall not be required to register a verified identity merely to access publicly available curator records.

### FR-12: Curator Comparison

The system shall enable liquidity providers to compare available curator records using consistently defined performance and risk metrics.

### FR-13: Verification and Authorization Status Management

The system shall support the revocation of verified curator status and wallet authorization.

Revocation shall prevent future unauthorized curator attribution without erasing historical records or improperly restricting legitimate asset withdrawals.

---

## 5. Non-Functional Requirements

### NFR-01: Security

The system shall prevent unauthorized access to privileged identity and wallet management operations.

Curators shall not be able to impersonate other curators or attribute unrelated activities to their identities.

### NFR-02: Identity Integrity

The system shall associate curator reputation with a persistent identity rather than an individual wallet address.

Duplicate verified identities using the same identity credential shall be prevented within the capabilities of the trusted verification mechanism.

### NFR-03: Data Integrity

Historical activity records shall accurately represent successfully executed operations.

Failed, reverted, duplicated or fabricated operations shall not be represented as successful curator activities.

### NFR-04: Privacy

Sensitive personal information, including government-issued identification documents, shall not be publicly stored on-chain.

The system shall avoid unnecessarily collecting proprietary curator strategies and private decision-making information.

Publicly observable blockchain activities shall not be represented as confidential information.

### NFR-05: Uniswap v4 Compatibility

The Curator Passport hook shall remain compatible with supported Uniswap v4 pool operations.

The hook shall preserve standard swap pricing behavior and shall not introduce unnecessary restrictions on ordinary swaps.

### NFR-06: Financial Safety

The system shall not introduce unnecessary custody over liquidity provider funds.

Identity or authorization failures shall not improperly prevent legitimate position owners from withdrawing their assets.

### NFR-07: Gas Efficiency

The computational and storage overhead introduced by Curator Passport shall be minimized.

Additional gas consumption introduced by supported hook operations shall be measured and documented.

### NFR-08: Reliability

The system shall consistently process supported liquidity operations and maintain accurate historical records.

Temporary failures in off-chain components shall not corrupt existing on-chain activity evidence.

### NFR-09: Financial Accuracy

Performance calculations shall account for relevant deposits, withdrawals, fees, asset valuations and available transaction costs.

Calculation methodologies, assumptions and limitations shall be documented.

Missing information shall not be represented as zero financial activity or guaranteed profitability.

### NFR-10: Transparency

The system shall clearly distinguish between verified identity, authenticated activity, calculated financial metrics and unobserved activities.

Identity verification shall not be represented as proof of professional competence, financial safety or future profitability.

### NFR-11: Maintainability

The system shall follow a modular, understandable and documented development approach.

Individual components shall be independently testable wherever practical.

### NFR-12: Extensibility

The system shall support future integrations with additional participating pools, vaults, verification providers and liquidity management protocols.

### NFR-13: Usability

The liquidity provider dashboard shall present complex financial information in an understandable manner through clear terminology, graphical representations and consistent performance metrics.

---

## 6. Scope and Non-Goals

### 6.1 In Scope — Minimum Viable Product

- Persistent curator identity registration.
- Simulated trusted identity verification.
- Multiple authorized wallets per curator.
- Wallet linking, removal and replacement.
- Curator authentication and operation attribution.
- One Curator Passport Uniswap v4 hook.
- Integration with a participating Uniswap v4 pool.
- Tracking supported liquidity addition and removal operations.
- Historical curator activity records.
- Basic position lifecycle tracking.
- Basic financial performance calculations using available data.
- A liquidity provider-facing dashboard.
- Basic curator comparison.
- Security testing of identity and attribution functionality.
- Measurement of additional hook gas consumption.
- Preservation of standard swap behavior and legitimate withdrawal functionality.

### 6.2 Out of Scope — Future Development

- Production-grade government identity verification.
- Production KYC and regulatory compliance infrastructure.
- Zero-knowledge identity verification.
- Universal interception of Uniswap v4 transactions.
- Mandatory integration across all liquidity pools.
- Cross-chain curator identity aggregation.
- Complete liquidity management vault infrastructure.
- Custody of liquidity provider funds.
- Automated trading or liquidity management strategies.
- AI-generated financial recommendations.
- Guaranteed profitability.
- Complete concealment of publicly observable trading strategies.
- Production-grade financial data infrastructure.
- Formal security verification and external security audits.
- Automatic prevention of all forms of financial misconduct.

---

## 7. Acceptance Criteria

The initial prototype shall be considered complete when the following outcomes can be demonstrated.

| ID | Scenario | Expected Outcome |
| --- | --- | --- |
| AC-01 | A curator completes simulated identity verification | A unique and persistent curator identity is created |
| AC-02 | A curator authorizes an additional wallet | Both wallets are associated with the same curator identity |
| AC-03 | A curator adds liquidity through a supported integration | The operation is authenticated, attributed and recorded |
| AC-04 | A curator removes liquidity | The operation and corresponding position history are updated |
| AC-05 | An unauthorized wallet attempts to impersonate a curator | The attempted attribution is rejected |
| AC-06 | A curator replaces an authorized wallet | Existing historical records remain associated with the curator |
| AC-07 | A liquidity provider accesses the dashboard | Curator identity, activity and supported performance metrics are displayed |
| AC-08 | An ordinary trader performs a swap | Standard swap functionality and pricing behavior remain unaffected |
| AC-09 | A liquidity operation reverts | No successful activity record is created |
| AC-10 | An unauthorized entity attempts to modify wallet associations | The attempted modification is rejected |
| AC-11 | A curator's wallet authorization is revoked | The revoked wallet cannot authorize new curator-attributed operations |
| AC-12 | A legitimate position owner requests a withdrawal | The withdrawal is not improperly blocked by curator verification restrictions |
| AC-13 | Multiple curator records are available | An LP can compare their supported historical metrics |
| AC-14 | Financial valuation data is unavailable | Unsupported metrics are identified as unavailable |
| AC-15 | Hook-enabled operations are benchmarked | Additional gas consumption is measured and documented |

---

## 8. Edge Cases and Exceptional Scenarios

### EC-01: Duplicate Identity Registration

**Scenario:** A previously verified identity credential attempts to register another curator identity.

**Expected behavior:** The system rejects duplicate registration within the supported verification model.

### EC-02: Duplicate Wallet Association

**Scenario:** A wallet already associated with one curator attempts to register under another curator identity.

**Expected behavior:** The system rejects conflicting wallet associations.

### EC-03: Unauthorized Wallet Linking

**Scenario:** An attacker attempts to associate a wallet without appropriate authorization or proof of ownership.

**Expected behavior:** The operation is rejected.

### EC-04: Compromised Wallet

**Scenario:** An authorized curator wallet becomes compromised.

**Expected behavior:** An appropriately authorized recovery mechanism can revoke the compromised wallet without deleting the curator's historical records.

### EC-05: Revoked Curator Identity

**Scenario:** A curator loses verified status.

**Expected behavior:** New verified curator attribution is prevented while historical records remain accessible.

### EC-06: Fabricated Curator Attribution

**Scenario:** An unauthorized caller supplies another curator's identity during a liquidity operation.

**Expected behavior:** The system rejects the fabricated attribution.

### EC-07: Untrusted Intermediary

**Scenario:** An external intermediary attempts to execute an operation while falsely claiming to represent a verified curator.

**Expected behavior:** Attribution is rejected unless the intermediary provides the required authentication.

### EC-08: Reverted Liquidity Operation

**Scenario:** A supported operation fails after initial verification.

**Expected behavior:** The operation is not included in successful historical activity records.

### EC-09: Duplicate Event Processing

**Scenario:** The same blockchain event is processed multiple times by the off-chain activity tracking system.

**Expected behavior:** The historical record and financial calculations remain free from duplication.

### EC-10: Blockchain Reorganization

**Scenario:** Previously observed activity is removed or changed due to a blockchain reorganization.

**Expected behavior:** The tracking system reconciles affected records with the canonical blockchain history.

### EC-11: Partial Position Withdrawal

**Scenario:** A curator removes only a portion of an existing liquidity position.

**Expected behavior:** The system records the partial withdrawal without incorrectly marking the entire position as closed.

### EC-12: Complete Position Closure

**Scenario:** All liquidity is removed from a position.

**Expected behavior:** The system records the position as closed while preserving its historical activity.

### EC-13: Missing Financial Data

**Scenario:** Reliable asset valuation or transaction cost information is unavailable.

**Expected behavior:** Affected financial metrics are marked as incomplete or unavailable rather than fabricated.

### EC-14: Activity Outside Participating Pools

**Scenario:** A curator performs activities through pools or protocols not integrated with Curator Passport.

**Expected behavior:** The system does not claim to have observed or verified these activities.

### EC-15: Curator Without Historical Activity

**Scenario:** A newly registered curator has no liquidity management history.

**Expected behavior:** The dashboard displays verified identity status separately from the absence of historical performance data.

### EC-16: Negative Financial Performance

**Scenario:** A curator experiences financial losses.

**Expected behavior:** Negative performance is displayed accurately and is not omitted from historical records.

### EC-17: Capital Deposits and Withdrawals

**Scenario:** Additional capital enters or exits a managed position.

**Expected behavior:** Capital movements are distinguished from investment profits and losses.

### EC-18: Off-Chain Service Failure

**Scenario:** The dashboard or activity tracking service becomes temporarily unavailable.

**Expected behavior:** Existing on-chain evidence remains intact and historical records can be reconstructed after service recovery.

---

## 9. Assumptions and Dependencies

- The prototype operates within participating Uniswap v4 pools.
- Curator attribution requires an authenticated integration path.
- Identity verification in the prototype depends on a simulated trusted verifier.
- The system cannot independently discover every wallet owned by a curator.
- Financial performance analysis depends on the availability of reliable activity and valuation data.
- The security of underlying vaults, pools and external protocols remains outside the direct guarantees of Curator Passport.
- Functional feasibility and precise implementation details shall be validated during the technical feasibility research phase.
- Advanced financial metrics, compromised-wallet recovery and blockchain reorganization handling may be deferred depending on technical feasibility and development time constraints.

---

## 10. Success Definition

Curator Passport shall successfully demonstrate that a professional liquidity curator can establish a persistent verified identity, execute authenticated liquidity management operations, maintain a verifiable historical track record across authorized wallet changes and present supported financial performance information to liquidity providers.

The prototype shall demonstrate how Uniswap v4 hooks can contribute to a standardized identity and accountability infrastructure without unnecessarily interfering with ordinary protocol operations.

The system shall improve transparency and accountability without claiming to guarantee financial performance or eliminate all investment risks.

---