import { createPublicClient, http, type Abi, type Address, type Hash } from 'viem';
import { networkConfig } from '../config';
import type { ViewSnapshot } from '../types';
import type { AdapterBundle } from './contracts';
import { createInjectedWallet, createTransactions } from './wallet';
export interface LiveConfiguration {
  chainId: number;
  contracts: { passport: Address; positionManager: Address };
  abis: { passport: Abi; positionManager: Abi };
  pool: { poolId: Hash; key: { currency0: Address; currency1: Address; fee: number; tickSpacing: number; hooks: Address } };
  anchor: { hash: Hash; blockHash: Hash };
}
export async function fetchLive<T>(url = '/api/passport'): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? 'Live data unavailable');
  return body as T;
}
export function createLiveAdapters(): AdapterBundle {
  let snapshot: ViewSnapshot | undefined;
  let config: LiveConfiguration | undefined;
  const load = async () => {
    const data = await fetchLive<{ snapshot: ViewSnapshot; config: LiveConfiguration }>();
    if (data.config.chainId !== networkConfig.chainId) throw new Error('Server and browser network configuration do not match.');
    snapshot = data.snapshot; config = data.config;
    return snapshot;
  };
  const current = async () => snapshot ?? load();
  const wallet = createInjectedWallet();
  return {
    reads: {
      mode: 'live', refresh: load,
      getProtocolSummary: async () => (await current()).summary,
      getCurators: async () => (await current()).curators,
      getCuratorProfile: async id => (await current()).curators.find(c => c.id === id) ?? null,
      compareCurators: async ids => (await current()).curators.filter(c => ids.includes(c.id)),
      getOwnedPositions: async owner => (await current()).positions.filter(p => p.owner.toLowerCase() === owner.toLowerCase() && p.lifecycle !== 'Burned'),
      getActivityRecords: async () => (await current()).activities,
      getTransactionEvidence: async hash => fetchLive(`/api/passport?receipt=${hash}`),
    },
    wallet,
    transactions: createTransactions(wallet, async () => { await load(); return config!; }),
  };
}
// Kept as an explicit test-only unconfigured boundary; final app always uses createLiveAdapters.
export { createUnintegratedLiveAdapters } from './unconfigured';
