import type { Address, Hash } from "viem";
export type DecimalString = string;
export type IntegerString = string;
export type Attribution = "CURATOR" | "LP" | "UNATTRIBUTABLE";
export interface WalletView {
  address: Address;
  active: boolean;
  since: string;
  revoked?: string;
  history?: { event: string; hash: Hash; timestamp: string; block: string }[];
}
export interface CuratorView {
  id: string;
  name: string;
  tag: string;
  description: string;
  verified: boolean;
  key: Hash;
  registered: string;
  wallets: WalletView[];
  ops: number;
  adds: number;
  removes: number;
  valid: number;
  historical: number;
  first: string;
  last: string;
  fees: [string, DecimalString][];
  visualLabel?: string;
  historicalPositions?: {
    id: IntegerString;
    pair: string;
    ownerLabel: string;
    version: IntegerString;
    valid: boolean;
    lifecycle: string;
  }[];
}
export interface PositionView {
  id: IntegerString;
  pair: string;
  pool: Hash;
  owner: Address;
  curator: string | null;
  version: IntegerString;
  approved: boolean;
  approvalWallet?: Address | null;
  approvedForAll?: Address[];
  enrollmentValid?: boolean;
  enrollmentReason?: string | null;
  supported?: boolean;
  status: string;
  lifecycle: "Active" | "Closed" | "Burned";
  last: string;
  fee: string;
  ticks: [number, number];
}
export interface ActivityView {
  id: number;
  eventId?: string;
  curatorId?: Hash;
  rawAmount0?: string; rawAmount1?: string; rawFees0?: string; rawFees1?: string;
  curator: string | null;
  classification: Attribution;
  operation: "Add liquidity" | "Remove liquidity";
  tokenId: IntegerString;
  operator: Address;
  timestamp: string;
  hash: Hash | null;
  positionKey: Hash;
  poolId: Hash;
  liquidityDelta: IntegerString;
  tickLower: number;
  tickUpper: number;
  enrollmentVersion: IntegerString;
  token0Symbol: string;
  token1Symbol: string;
  delta0: DecimalString;
  delta1: DecimalString;
  fees0: DecimalString;
  fees1: DecimalString;
  block: IntegerString;
  logIndex: number;
  hook: Address;
  receipt: string;
  source: "fixture" | "live";
}
export interface ProtocolSummary {
  curatorCount: number;
  verifiedCuratorCount: number;
  activityCount: number;
  classifications: Record<Attribution, number>;
}
export interface ViewSnapshot {
  deploymentContracts?: Record<string, Address>;
  curators: CuratorView[];
  positions: PositionView[];
  activities: ActivityView[];
  summary: ProtocolSummary;
  alice: Address;
  faqs: [string, string][];
  source: "fixture" | "live";
}
export type Scenario =
  | "normal"
  | "loading"
  | "wrong"
  | "rpc"
  | "manifest"
  | "empty"
  | "no-owned"
  | "no-enrolled"
  | "refresh";
export type TransactionStage =
  "await" | "pending" | "success" | "rejected" | "reverted";
export interface AppState {
  path: string;
  connected: boolean;
  address: Address | null;
  walletChainId?: number;
  compare: string[];
  profileTab: string;
  search: string;
  verified: string;
  sort: string;
  view: string;
  activityClass: string;
  activityOp: string;
  activityCurator: string;
  activitySearch: string;
  positionSearch: string;
  operatorSearch: string;
  dateFrom: string;
  dateTo: string;
  flow: number;
  network: string;
  scenario: Scenario;
  mobile: boolean;
  drawerTab: string;
  preferredCurator: string;
  enrollCurator: string;
  txLabel: string;
}
export interface DialogState {
  kind:
    | "connect"
    | "walletHistory"
    | "evidence"
    | "positionDetail"
    | "enroll"
    | "approval"
    | "destructive"
    | "showTx"
    | "selectEnrollment"
    | "account"
    | "network";
  id?: string;
  index?: number;
  step?: number;
  tab?: string;
  action?: string;
  operator?: Address;
  stage?: TransactionStage;
}
export type PermissionRequest =
  | { kind: "enroll"; tokenId: bigint; curatorId: Hash }
  | { kind: "unenroll"; tokenId: bigint }
  | { kind: "approve"; tokenId: bigint; wallet: Address }
  | { kind: "remove-approval"; tokenId: bigint }
  | { kind: "remove-operator-approval"; tokenId: bigint; operator: Address; confirmed: boolean };
export type Submission =
  { kind: "illustrative"; hash: null } | { kind: "chain"; hash: Hash };
