import { dataMode } from "@/lib/config";
import { createFixtureAdapters } from "./fixture";
import { createUnintegratedLiveAdapters } from "./live";
export function createAdapters() {
  return dataMode === "fixtures"
    ? createFixtureAdapters()
    : createUnintegratedLiveAdapters();
}
export type {
  ReadAdapter,
  WalletAdapter,
  TransactionAdapter,
  PassportReaderPort,
  AdapterBundle,
} from "./contracts";
