import type { Address, Hash } from "viem";
import type {
  ActivityView,
  CuratorView,
  PositionView,
  ProtocolSummary,
  ViewSnapshot,
  PermissionRequest,
  Submission,
} from "@/lib/types";
import type * as L3 from "@/lib/types/l3-contract";
import type { WalletOption } from './wallet';
/** Structural port verified against the actual existing PassportDataLayer; no implementation. */
export interface PassportReaderPort {
  getProtocolSummary(): Promise<L3.ProtocolActivitySummary>;
  getCurators(): Promise<L3.CuratorProfile[]>;
  getCuratorProfile(curatorId: Hash): Promise<L3.CuratorProfile | null>;
  compareCurators(
    curatorIds: readonly Hash[],
  ): Promise<
    Pick<
      L3.CuratorProfile,
      "curatorId" | "presentation" | "verified" | "metrics"
    >[]
  >;
  getOwnedPositions(owner: Address): Promise<L3.LiquidityPosition[]>;
  getActivityRecords(
    filters?: L3.ActivityFilters,
  ): Promise<L3.LiquidityActivityRecord[]>;
  getTransactionEvidence(hash: Hash): Promise<L3.TransactionEvidence>;
  getWalletAssociation(wallet: Address): Promise<Hash>;
  refresh(): Promise<L3.Snapshot>;
}
export interface ReadAdapter {
  readonly mode: "fixtures" | "live";
  getProtocolSummary(): Promise<ProtocolSummary>;
  getCurators(): Promise<CuratorView[]>;
  getCuratorProfile(id: string): Promise<CuratorView | null>;
  compareCurators(ids: readonly string[]): Promise<CuratorView[]>;
  getOwnedPositions(owner: Address): Promise<PositionView[]>;
  getActivityRecords(): Promise<ActivityView[]>;
  getTransactionEvidence(hash: Hash): Promise<L3.JsonValue<L3.TransactionEvidence>>;
  /** A fixture may be inspected by event ID but cannot invent a transaction receipt. */
  getIllustrativeActivity?(id: number): Promise<ActivityView | null>;
  refresh(): Promise<ViewSnapshot>;
}
export interface WalletSession {
  address: Address;
  chainId: number;
  illustrative: boolean;
}
/** Implement with Wagmi connect/disconnect/switchChain; no connector or signing call here. */
export interface WalletAdapter {
  connect(providerId?: string): Promise<WalletSession>;
  discover?(): WalletOption[];
  subscribeProviders?(fn: (providers: WalletOption[]) => void): () => void;
  disconnect(): Promise<void>;
  switchChain(chainId: number): Promise<void>;
  subscribe?(fn: (session: WalletSession | null) => void): () => void;
}
export interface TransactionAdapter {
  request(input: PermissionRequest): Promise<Submission>;
  waitForReceipt(
    submission: Submission,
    input: PermissionRequest,
    signal?: AbortSignal,
  ): Promise<{
    status: "success" | "reverted";
    hash: Hash | null;
    illustrative: boolean;
  }>;
}
export interface AdapterBundle {
  reads: ReadAdapter;
  wallet: WalletAdapter;
  transactions: TransactionAdapter;
}
export class IntegrationRequiredError extends Error {
  constructor(feature: string) {
    super(
      `${feature} is not integrated. Connect the existing L3 reader and verified write adapters.`,
    );
    this.name = "IntegrationRequiredError";
  }
}
