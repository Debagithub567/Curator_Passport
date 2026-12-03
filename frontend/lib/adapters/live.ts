import { IntegrationRequiredError, type AdapterBundle } from "./contracts";
/** Explicit fail-closed boundary. Do not substitute fixtures for a live failure. */
export function createUnintegratedLiveAdapters(): AdapterBundle {
  const missing = async (): Promise<never> => {
    throw new IntegrationRequiredError("Live data/wallet/transactions");
  };
  return {
    reads: {
      mode: "live",
      getProtocolSummary: missing,
      getCurators: missing,
      getCuratorProfile: missing,
      compareCurators: missing,
      getOwnedPositions: missing,
      getActivityRecords: missing,
      getTransactionEvidence: missing,
      refresh: missing,
    },
    wallet: { connect: missing, disconnect: missing, switchChain: missing },
    transactions: { request: missing, waitForReceipt: missing },
  };
}
