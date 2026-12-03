import { createLiveAdapters } from './live';
export function createAdapters() { return createLiveAdapters(); }
export type { ReadAdapter, WalletAdapter, TransactionAdapter, PassportReaderPort, AdapterBundle } from './contracts';
