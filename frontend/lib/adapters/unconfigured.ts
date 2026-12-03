import { IntegrationRequiredError, type AdapterBundle } from './contracts';
export function createUnintegratedLiveAdapters(): AdapterBundle {
  const missing = async (): Promise<never> => { throw new IntegrationRequiredError('Unconfigured adapters'); };
  return { reads: { mode: 'live', getProtocolSummary: missing, getCurators: missing, getCuratorProfile: missing,
    compareCurators: missing, getOwnedPositions: missing, getActivityRecords: missing, getTransactionEvidence: missing, refresh: missing },
    wallet: { connect: missing, disconnect: missing, switchChain: missing }, transactions: { request: missing, waitForReceipt: missing } };
}
