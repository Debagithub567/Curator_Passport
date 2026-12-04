# Curator Passport

> Trust the evidence. Not the promise.

**Persistent curator identity, transparent delegation and verifiable liquidity management — powered by Uniswap v4 Hooks.**

![Solidity](https://img.shields.io/badge/Solidity-0.8.26-363636?logo=solidity)
![Uniswap](https://img.shields.io/badge/Uniswap-v4-FF007A)
![Ethereum](https://img.shields.io/badge/Ethereum-Sepolia-627EEA?logo=ethereum)
![Next.js](https://img.shields.io/badge/Next.js-Frontend-black?logo=nextdotjs)
![Foundry](https://img.shields.io/badge/Foundry-Smart%20Contracts-black)

Built as part of the **Uniswap v4 Hook Incubator by Atrium Academy**.

[Live Application](https://curator-passport.vercel.app/) |
[Deployment Records](./deployments/sepolia/README.md) |
[Example Transaction](https://sepolia.etherscan.io/tx/0x1f24413ca640a46c7c8a0e8decbc330b81188df14749032a85b1c5c7032bf5fe)

---

## Overview

Curator Passport is an on-chain identity and accountability infrastructure for liquidity curators.

It enables liquidity providers (LPs) to discover curators, compare their recorded management activity, delegate position management and independently verify the resulting liquidity operations.

Rather than relying on self-reported management history, Curator Passport captures structured evidence directly through a custom Uniswap v4 Hook.

---

## Problem Statement

Liquidity providers face three major problems when delegating liquidity management:

- **Fragmented identity:** A curator may operate through multiple wallets, making it difficult to associate their activity with a persistent identity.
- **Inconsistent evidence:** Curators may report their management activity differently, making direct comparisons difficult.
- **Limited accountability:** NFT approvals authorize wallets but do not explicitly establish the curator identity responsible for an operation.

Curator Passport connects these three layers: identity, delegation and activity attribution.

---

## Features

| Feature | Description |
| --- | --- |
| Curator Discovery | Search, filter and discover registered curators. |
| Persistent Passport | Associate multiple authorized wallets with a single curator identity. |
| Registry Verification | Verify curator identities through a designated verifier. |
| Curator Comparison | Compare recorded operations, enrolled positions, authorized wallets and accrued fees. |
| Position Enrollment | Associate an LP-owned position NFT with a curator identity. |
| Management Permissions | Grant or revoke NFT management approval independently of enrollment. |
| Activity Attribution | Classify liquidity operations as CURATOR, LP or UNATTRIBUTABLE. |
| Evidence Explorer | Inspect structured Hook events and independently verify transaction receipts. |

---

## System Architecture

```mermaid
flowchart TD
    LP[Liquidity Provider] --> UI[Next.js Application]
    UI --> WALLET[Browser Wallet]

    WALLET --> REG[Curator Passport Registry]
    WALLET --> POS[Uniswap v4 PositionManager]

    VER[Designated Verifier] --> REG

    CUR[Authorized Curator Wallet] --> RUN[Liquidity Execution Runner]
    RUN --> POS

    POS --> POOL[Uniswap v4 PoolManager]
    POOL --> HOOK[Curator Passport Hook]

    HOOK -->|Read identity and enrollment| REG
    HOOK -->|Read owner and operator| POS
    HOOK -->|Emit structured evidence| LOG[Sepolia Event Logs]

    REG --> READER[Blockchain Data Reader]
    POS --> READER
    LOG --> READER

    READER --> UI
    LOG --> EXP[Independent Transaction Verification]
```

The architecture separates four major responsibilities:

- Identity management
- Position enrollment and NFT permissions
- Liquidity execution and activity attribution
- Blockchain evidence retrieval and visualization

The frontend reads live blockchain state and events rather than relying on hardcoded activity records.

---

## Smart Contract Architecture

### CuratorPassport.sol

The registry contract acts as the identity and enrollment layer of the system.

Its responsibilities include:

- Curator identity registration
- Curator verification
- Wallet authorization and revocation
- Position enrollment
- Position unenrollment
- Enrollment version management
- Persistent position identification

### CuratorPassportHook.sol

The Hook acts as the activity attribution and evidence generation layer.

Its responsibilities include:

- Resolving the actual liquidity operator
- Validating curator identity
- Checking wallet authorization
- Checking current NFT ownership
- Validating position enrollment
- Classifying liquidity operations
- Emitting structured on-chain evidence

---

## How the Hook Works

The Hook participates in four Uniswap v4 callbacks:

- `beforeAddLiquidity`
- `afterAddLiquidity`
- `beforeRemoveLiquidity`
- `afterRemoveLiquidity`

### Liquidity Operation Sequence

```mermaid
sequenceDiagram
    actor LP as Liquidity Provider
    participant R as Passport Registry
    participant P as PositionManager
    actor C as Curator Manager
    participant M as PoolManager
    participant H as Passport Hook
    participant E as Event Logs

    LP->>R: Enroll position with curator
    LP->>P: Grant NFT management approval

    C->>P: Add or remove liquidity
    P->>M: Modify liquidity

    M->>H: Before liquidity callback

    H->>R: Check identity, wallet and enrollment
    H->>P: Resolve operator and NFT owner

    H-->>M: Validate attribution conditions

    M->>M: Execute liquidity modification

    M->>H: After liquidity callback
    H->>H: Revalidate and classify activity

    H->>E: Emit LiquidityActivity event
    H-->>M: Complete callback
```

The Hook resolves the canonical PositionManager operator and checks the current NFT owner, active enrollment, curator verification and wallet authorization.

Successful nonzero liquidity changes generate structured evidence.

---

## Activity Attribution Model

Every supported liquidity operation is classified into one of three categories.

| Classification | Description |
| --- | --- |
| `CURATOR` | Operation qualifies as activity of a verified curator through an authorized wallet and valid enrollment. |
| `LP` | Operation is attributable to the position owner but does not qualify as curator activity. |
| `UNATTRIBUTABLE` | The supported operation cannot establish either attribution. |

Attribution is not a substitute for Uniswap's NFT authorization checks.

The default attribution path does not require every liquidity operation to qualify as curator activity.

---

## Structured On-Chain Evidence

The `LiquidityActivity` event contains 15 structured evidence fields.

| Field | Description |
| --- | --- |
| `curatorId` | Persistent curator identifier |
| `positionKey` | Unique position identifier |
| `tokenId` | Position NFT identifier |
| `operator` | Wallet performing the operation |
| `activityType` | Liquidity addition or removal |
| `liquidityDelta` | Change in liquidity units |
| `tickLower` | Lower tick boundary |
| `tickUpper` | Upper tick boundary |
| `enrollmentVersion` | Associated enrollment version |
| `poolId` | Uniswap v4 pool identifier |
| `amount0` | Token 0 balance delta |
| `amount1` | Token 1 balance delta |
| `feesAccrued0` | Accrued fees in token 0 |
| `feesAccrued1` | Accrued fees in token 1 |
| `attributionType` | CURATOR, LP or UNATTRIBUTABLE |

These fields provide a standardized evidence structure for evaluating historical liquidity management activity.

---

## Position Management Lifecycle

```mermaid
flowchart TD
    A[LP owns position NFT] --> B[Discover and compare curators]
    B --> C[Select curator]
    C --> D[Enroll position]
    D --> E[Grant NFT management approval]
    E --> F[Curator manages liquidity]
    F --> G[Hook authenticates activity]
    G --> H[On-chain evidence generated]
    H --> I[LP monitors management activity]

    I --> F
    I --> J[Revoke management approval]
    J --> K[Unenroll position]
    K --> L[LP retains NFT ownership]
```

Enrollment and NFT approval are independent operations.

- Enrollment establishes the relationship between a position and a curator identity.
- NFT approval authorizes a wallet to manage the position.
- Revocation removes the applicable wallet approval.
- Unenrollment terminates the curator relationship.

Unenrollment does not automatically revoke NFT approval, and revocation does not automatically unenroll a position.

Historical management evidence remains available after the relationship ends.

---

## Application

### 1. Discover Curators

Allows liquidity providers to discover registered curators and inspect their management activity.

Features:

- Curator search
- Verification filters
- Activity-based sorting
- Grid and list views
- Persistent curator identities
- Authorized wallet information
- Recorded management operations

### 2. Curator Passport

Provides an individual profile for each registered curator.

Features:

- Persistent curator identifier
- Registry verification status
- Authorized operational wallets
- Enrolled positions
- Historical management activity
- Structured transaction evidence

### 3. Compare Curators

Provides a common evidence standard for comparing different curators.

Features:

- Side-by-side curator comparison
- Authorized wallet comparison
- Historical management operations
- Cumulative activity visualization
- Liquidity addition and removal breakdown
- Recorded accrued fees by token

### 4. My Positions

Allows liquidity providers to manage their supported Uniswap v4 position NFTs.

Features:

- Wallet connection
- Position ownership information
- Curator enrollment
- Management approval
- Permission revocation
- Position unenrollment

### 5. Activity & Evidence

Provides a public interface for inspecting authenticated Hook events.

Features:

- Live blockchain activity
- Curator, LP and unattributable classifications
- Transaction hash search
- Curator and operation filters
- Position and operator filters
- Detailed evidence inspection
- Independent verification through Etherscan

---

## Application Routes

| Page | Route |
| --- | --- |
| Landing Page | `/` |
| Discover Curators | `/curators` |
| Curator Passport | `/curators/[id]` |
| Compare Curators | `/compare` |
| My Positions | `/positions` |
| Activity & Evidence | `/activity` |

Discovery, comparison and activity evidence are publicly accessible.

Wallet connection is required for LP-specific position management.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Smart Contracts | Solidity |
| Protocol | Uniswap v4 Core and Periphery |
| Contract Development | Foundry |
| Testing | Forge |
| Blockchain Interaction | Cast, viem |
| Frontend | Next.js, React, TypeScript |
| Deployment and Execution | Python, Foundry |
| Wallet Integration | Phantom, MetaMask |
| Data Source | Ethereum JSON-RPC and Hook Events |
| Network | Ethereum Sepolia |
| Hosting | Vercel |

---

## Repository Structure

```text
Curator_Passport/
│
├── src/
│   ├── CuratorPassport.sol
│   └── CuratorPassportHook.sol
│
├── test/
│   └── Smart contract tests
│
├── scripts/
│   └── sepolia.py
│
├── deployments/
│   └── sepolia/
│
├── data/
│   ├── reader.ts
│   └── node.ts
│
├── frontend/
│   └── Next.js application
│
├── lib/
│   ├── v4-core/
│   ├── v4-periphery/
│   └── forge-std/
│
├── foundry.toml
├── SEPOLIA.md
└── README.md
```

---

## Smart Contract Deployment

**Network:** Ethereum Sepolia

**Chain ID:** 11155111

| Contract | Address |
| --- | --- |
| CuratorPassport | `0xd369d89ba6a7a4cb917414d4175cada8cdf7e5c9` |
| CuratorPassportHook | `0xfc6c96ad1be8e8d41272d7eb05c801672f880f00` |
| Uniswap v4 PoolManager | `0xE03A1074c86CFeDd5C142C4F04F1a1536e203543` |
| Uniswap v4 PositionManager | `0x429ba70129df741B2Ca2a85BC3A2a3328e5c09b4` |

### Deployment Evidence

- [Curator Passport Registry](https://sepolia.etherscan.io/address/0xd369d89ba6a7a4cb917414d4175cada8cdf7e5c9)
- [Curator Passport Hook](https://sepolia.etherscan.io/address/0xfc6c96ad1be8e8d41272d7eb05c801672f880f00)
- [Confirmed Curator Liquidity Addition](https://sepolia.etherscan.io/tx/0x1f24413ca640a46c7c8a0e8decbc330b81188df14749032a85b1c5c7032bf5fe)
- [Complete Deployment Records](./deployments/sepolia/README.md)

---

## Getting Started

### Prerequisites

Ensure the following tools are installed:

- Git
- Foundry
- Node.js 22
- npm
- Python 3

### 1. Clone the Repository

```bash
git clone --recurse-submodules https://github.com/Debagithub567/Curator_Passport.git

cd Curator_Passport

git submodule update --init --recursive
```

### 2. Build Smart Contracts

```bash
forge build
```

### 3. Run Smart Contract Tests

```bash
forge test
```

For detailed test output:

```bash
forge test -vvv
```

Fork-based tests may require an Ethereum RPC endpoint.

### 4. Install Frontend Dependencies

From the repository root:

```bash
npm ci

cd frontend

npm ci
```

### 5. Configure Environment Variables

Create a `.env.local` file inside the frontend directory.

```env
CURATOR_NETWORK=sepolia
CURATOR_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
NEXT_PUBLIC_CHAIN_ID=11155111
NEXT_PUBLIC_NETWORK_NAME=Ethereum Sepolia
NEXT_PUBLIC_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com
CURATOR_MANIFEST_PATH=../deployments/sepolia/manifest.json
CURATOR_LOG_BATCH_SIZE=1000
```

### 6. Start the Application

```bash
npm run dev
```

Open:

```text
http://localhost:3000
```

### 7. Production Build

```bash
npm run build
```

---

## Curator Liquidity Execution

Curator-side liquidity operations are currently executed through the Sepolia execution runner.

The runner supports:

- Deployment preflight
- Deployment planning
- Contract deployment
- Pool initialization
- Liquidity addition
- Liquidity removal
- Position exit
- Deployment manifest export

Inspect the available commands:

```bash
python3 scripts/sepolia.py --help
```

The runner defaults to read-only execution.

Broadcasting transactions requires explicit configuration, funded testnet accounts, valid enrollment and management approval, and the `--broadcast` flag.

Refer to [SEPOLIA.md](./SEPOLIA.md) for complete execution and deployment instructions.

---

## End-to-End Demonstration

The deployed application demonstrates the complete liquidity management lifecycle.

1. Discover registered curators.
2. Inspect individual curator passports.
3. Compare Atlas Liquidity and Meridian Capital.
4. Connect a wallet that owns supported liquidity positions.
5. Enroll a position with a selected curator.
6. Separately grant NFT management approval.
7. Execute a curator liquidity addition or removal.
8. Observe the newly generated Hook event.
9. Inspect the updated Activity & Evidence dashboard.
10. Independently verify the transaction on Etherscan.
11. Revoke management permission.
12. Unenroll the position while retaining NFT ownership.

This demonstrates the integration between the frontend, smart contracts, Uniswap v4 infrastructure and live blockchain evidence.

---

## What Makes Curator Passport Unique?

Traditional transaction explorers provide information about which wallet executed a transaction.

Curator Passport establishes the persistent curator identity responsible for a supported liquidity operation.

| Traditional Approach | Curator Passport |
| --- | --- |
| Wallet-based identity | Persistent curator identity |
| Fragmented wallet history | Multiple wallets associated with one identity |
| Self-reported activity | Authenticated Hook evidence |
| NFT approval alone | Explicit enrollment and independent approval |
| Raw transaction records | Structured management evidence |
| Manual transaction investigation | Automated activity attribution |
| Inconsistent reporting | Standardized comparison framework |

The core innovation is not liquidity execution itself, but the ability to establish who managed the liquidity, under which identity, with what authorization and with independently verifiable evidence.

---

## Engineering Challenges

### Operator Attribution

Resolving the actual operator behind a liquidity operation within the Uniswap v4 PositionManager and PoolManager architecture.

### Persistent Identity

Associating multiple authorized operational wallets with a single curator identity.

### Position Ownership Changes

Handling ownership changes and enrollment versions without incorrectly attributing future operations.

### Independent Permissions

Separating curator enrollment from NFT management approval while preserving liquidity provider control.

### Hook Address Mining

Deploying a Hook address with the required Uniswap v4 permission flags.

### Liquidity Settlement

Implementing and validating actual liquidity additions and removals through Uniswap v4.

### Blockchain Data Integration

Retrieving and aggregating live Sepolia contract state and Hook events without relying on hardcoded activity records.

---

## Security Considerations

- Curator verification is performed through a designated trusted verifier.
- Registry verification does not represent decentralized KYC or a guarantee of curator quality.
- NFT management approval grants meaningful control over a liquidity position.
- Enrollment does not transfer NFT ownership.
- Unenrollment and NFT approval revocation are independent operations.
- The Hook is designed to preserve liquidity provider exit paths.
- Historical activity remains available after permission revocation or unenrollment.
- Private keys, password files and authenticated RPC credentials must never be committed to the repository.

Curator Passport is currently a testnet prototype and has not undergone an independent production security audit.

---

## Current Scope and Limitations

- Supports opt-in Uniswap v4 pools using the Curator Passport Hook.
- Supports the canonical direct-wallet PositionManager execution path.
- Curator-side liquidity execution is currently terminal-based.
- Registry verification uses a designated trusted verifier.
- Recorded activity and accrued fees do not establish profitability, APY, risk-adjusted returns or curator quality.
- Production deployment requires further security review and optimization.

---

## Future Scope

- Curator-facing liquidity execution dashboard.
- Expanded router and protocol integrations.
- Decentralized curator verification mechanisms.
- Portable curator reputation across compatible pools.
- Advanced performance and risk analytics.
- Gas optimization.
- Independent smart contract security audits.
- Ethereum mainnet deployment.

---

## Impact

Curator Passport establishes a foundation for transparent and accountable liquidity management within the Uniswap v4 ecosystem.

By connecting persistent identity, controlled delegation and authenticated liquidity activity, the project enables liquidity providers to make more informed decisions using independently verifiable blockchain evidence.

The long-term vision is to establish a common identity and accountability infrastructure for liquidity curators across compatible DeFi protocols.

---

## Acknowledgements

Built as part of the **Uniswap v4 Hook Incubator by Atrium Academy**.

Special thanks to Atrium Academy, Uniswap and the Ethereum developer community for providing the infrastructure, educational resources and ecosystem support that made this project possible.

---

## Links

- **Live Application:** https://curator-passport.vercel.app/
- **GitHub:** https://github.com/Debagithub567/Curator_Passport
- **Uniswap v4 Documentation:** https://docs.uniswap.org/
- **Foundry:** https://getfoundry.sh/

---

<div align="center">

### Curator Passport

**Persistent identity. Verifiable activity.**

**Trust the evidence. Not the promise.**

Built on Ethereum · Powered by Uniswap v4

</div>
