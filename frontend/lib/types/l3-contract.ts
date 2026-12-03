// Type-only snapshot of data/models.ts; GitHub blob 9dd23ed20a0f6f71e86b9c2d2d1bdb979cfc074b.
// No reader, transforms, deployment loader or smart contract implementation is copied.
import type { Abi, Address, Hash, Hex } from "viem";

export interface PoolKey {
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
}
export interface DeploymentConfiguration {
  schemaVersion: 1;
  sourceCommit: string;
  network: {
    chainId: number;
    name: string;
    rpcUrl: string;
    genesisHash: Hash;
    localOnly: boolean;
  };
  deploymentBlock: bigint;
  contracts: {
    passport: Address;
    hook: Address;
    poolManager: Address;
    positionManager: Address;
    permit2: Address;
  };
  roles: Record<string, Address>;
  tokens: {
    address: Address;
    symbol: string;
    decimals: number;
    name: string;
  }[];
  pool: { key: PoolKey; poolId: Hash };
  curators: {
    curatorId: Hash;
    name: string;
    description: string;
    presentationMetadataVerified: false;
  }[];
  anchor: { hash: Hash; blockHash: Hash };
  abis: {
    passport: Abi;
    hook: Abi;
    positionManager: Abi;
    poolManager: Abi;
    permit2: Abi;
    testToken: Abi;
  };
}
export interface EventContext {
  eventId: string;
  transactionHash: Hash;
  blockNumber: bigint;
  blockHash: Hash;
  transactionIndex: number;
  logIndex: number;
  timestamp: bigint;
}
export interface ChainEvent extends EventContext {
  address: Address;
  eventName: string;
  args: Record<string, unknown>;
}
export interface LiquidityActivityRecord extends EventContext {
  curatorId: Hash;
  positionKey: Hash;
  tokenId: bigint;
  operator: Address;
  activityType: 0 | 1;
  liquidityDelta: bigint;
  tickLower: number;
  tickUpper: number;
  enrollmentVersion: bigint;
  poolId: Hash;
  amount0: bigint;
  amount1: bigint;
  feesAccrued0: bigint;
  feesAccrued1: bigint;
  attributionType: 0 | 1 | 2;
}
export type WalletAuthorizationHistory = ChainEvent & {
  eventName:
    | "WalletAuthorizationRequested"
    | "WalletAuthorizationCancelled"
    | "WalletAuthorized"
    | "WalletRevoked";
  args: { curatorId: Hash; wallet: Address; requester?: Address };
};
export interface AuthorizedWallet {
  address: Address;
  curatorId: Hash;
  membershipVersion: bigint;
}
export interface PositionEnrollment {
  positionKey: Hash;
  curatorId: Hash;
  enrolledOwner: Address;
  version: bigint;
  active: boolean;
  valid: boolean;
  invalidReason:
    | "inactive"
    | "burned"
    | "owner-mismatch"
    | "curator-unverified"
    | "unsupported-pool"
    | null;
  history: ChainEvent[];
}
export interface LiquidityPosition {
  tokenId: bigint;
  positionManager: Address;
  positionKey: Hash;
  owner: Address | null;
  burned: boolean;
  liquidity: bigint;
  closed: boolean;
  enrollment: PositionEnrollment;
  approvedAddress: Address | null;
  approvedForAll: Address[];
  // Effective NFT permission for the curator's currently authorized members.
  curatorOperators: { wallet: Address; hasNftPermission: boolean }[];
  poolKey: PoolKey | null;
  transfers: ChainEvent[];
}
export interface RecordedTokenAmounts {
  token: Address;
  symbol: string;
  decimals: number;
  callerDelta: bigint;
  accruedFees: bigint;
  principalDelta: bigint;
}
export interface CuratorActivityMetrics {
  totalAttributedOperations: number;
  additionCount: number;
  removalCount: number;
  distinctManagedPositions: number;
  currentlyValidEnrolledPositions: number;
  activeAuthorizedWalletCount: number;
  firstActivity: EventContext | null;
  latestActivity: EventContext | null;
  cumulativeHistory: {
    eventId: string;
    timestamp: bigint;
    operationCount: number;
  }[];
  recordedTokens: RecordedTokenAmounts[];
  financial: {
    apy: null;
    pnl: null;
    drawdown: null;
    returns: null;
    monetaryAum: null;
  };
}
export interface CuratorProfile {
  curatorId: Hash;
  registered: boolean;
  verified: boolean;
  registeredAt: bigint;
  onChainWalletCount: number;
  presentation: {
    name: string;
    description: string;
    verifiedRealWorldIdentity: false;
  };
  registrationHistory: ChainEvent[];
  wallets: AuthorizedWallet[];
  walletHistory: WalletAuthorizationHistory[];
  positions: LiquidityPosition[];
  activity: LiquidityActivityRecord[];
  metrics: CuratorActivityMetrics;
}
export interface ProtocolActivitySummary {
  chainId: number;
  asOfBlock: bigint;
  curatorCount: number;
  verifiedCuratorCount: number;
  activityCount: number;
  classifications: { CURATOR: number; LP: number; UNATTRIBUTABLE: number };
  livePositionCount: number;
  burnedPositionCount: number;
}
export interface TransactionEvidence {
  hash: Hash;
  status: "success" | "reverted";
  blockNumber: bigint;
  blockHash: Hash;
  timestamp: bigint;
  from: Address;
  to: Address | null;
  gasUsed: bigint;
  effectiveGasPrice: bigint;
  events: ChainEvent[];
  activity: LiquidityActivityRecord[];
}
export interface ActivityFilters {
  curatorId?: Hash;
  tokenId?: bigint;
  operator?: Address;
  poolId?: Hash;
  attributionType?: 0 | 1 | 2;
  activityType?: 0 | 1;
  fromBlock?: bigint;
  toBlock?: bigint;
}
export interface Snapshot {
  chainId: number;
  blockNumber: bigint;
  blockHash: Hash;
  events: ChainEvent[];
  activity: LiquidityActivityRecord[];
  curators: CuratorProfile[];
  positions: LiquidityPosition[];
  summary: ProtocolActivitySummary;
}
export type JsonValue<T> = T extends bigint
  ? string
  : T extends readonly (infer U)[]
    ? JsonValue<U>[]
    : T extends object
      ? { [K in keyof T]: JsonValue<T[K]> }
      : T;
export type { Address, Hash, Hex };
