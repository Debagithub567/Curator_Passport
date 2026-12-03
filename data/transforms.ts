import type { ChainEvent, CuratorActivityMetrics, DeploymentConfiguration, EventContext,
  JsonValue, LiquidityActivityRecord, LiquidityPosition, AuthorizedWallet, Hash, Address, PoolKey,
  PositionEnrollment } from './models.js';

export const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export function orderedUnique<T extends EventContext>(records: readonly T[]): T[] {
  return [...new Map(records.map(record => [record.eventId, record])).values()].sort((a, b) =>
    a.blockNumber < b.blockNumber ? -1 : a.blockNumber > b.blockNumber ? 1 :
      a.transactionIndex - b.transactionIndex || a.logIndex - b.logIndex);
}
export function toJson<T>(value: T): JsonValue<T> {
  return JSON.parse(JSON.stringify(value, (_key, item: unknown) => typeof item === 'bigint' ? item.toString() : item)) as JsonValue<T>;
}
export function integer(args: Record<string, unknown>, key: string): bigint {
  const value = args[key];
  if (typeof value === 'bigint') return value;
  if (typeof value === 'number' && Number.isSafeInteger(value)) return BigInt(value);
  throw new Error(`Invalid integer field ${key}`);
}
export function textField<T extends string>(args: Record<string, unknown>, key: string): T {
  const value = args[key];
  if (typeof value !== 'string' || !/^0x[0-9a-f]+$/i.test(value)) throw new Error(`Invalid hex field ${key}`);
  return value as T;
}
export function decodeActivity(event: ChainEvent): LiquidityActivityRecord {
  const a = event.args;
  const activityType = Number(integer(a, 'activityType'));
  const attributionType = Number(integer(a, 'attributionType'));
  if (activityType !== 0 && activityType !== 1) throw new Error('Unsupported activity type');
  if (attributionType !== 0 && attributionType !== 1 && attributionType !== 2) throw new Error('Unsupported attribution');
  return {
    eventId: event.eventId, transactionHash: event.transactionHash, blockNumber: event.blockNumber,
    blockHash: event.blockHash, transactionIndex: event.transactionIndex, logIndex: event.logIndex, timestamp: event.timestamp,
    curatorId: textField(a, 'curatorId'), positionKey: textField(a, 'positionKey'), tokenId: integer(a, 'tokenId'),
    operator: textField(a, 'operator'), activityType, attributionType, liquidityDelta: integer(a, 'liquidityDelta'),
    tickLower: Number(integer(a, 'tickLower')), tickUpper: Number(integer(a, 'tickUpper')),
    enrollmentVersion: integer(a, 'enrollmentVersion'), poolId: textField(a, 'poolId'),
    amount0: integer(a, 'amount0'), amount1: integer(a, 'amount1'),
    feesAccrued0: integer(a, 'feesAccrued0'), feesAccrued1: integer(a, 'feesAccrued1'),
  };
}
export function enrollmentInvalidReason(state: { active: boolean; version: bigint; enrolledOwner: Address },
  owner: Address | null, burned: boolean, curatorVerified: boolean, pool: PoolKey | null,
  supported: PoolKey): PositionEnrollment['invalidReason'] {
  if (!state.active || state.version === 0n) return 'inactive';
  if (burned) return 'burned';
  if (!owner || !same(owner, state.enrolledOwner)) return 'owner-mismatch';
  if (!curatorVerified) return 'curator-unverified';
  if (!pool || !same(pool.hooks, supported.hooks) || !same(pool.currency0, supported.currency0) ||
    !same(pool.currency1, supported.currency1) || pool.fee !== supported.fee || pool.tickSpacing !== supported.tickSpacing) return 'unsupported-pool';
  return null;
}
export function computeMetrics(curatorId: Hash, records: readonly LiquidityActivityRecord[],
  positions: readonly LiquidityPosition[], wallets: readonly AuthorizedWallet[], config: DeploymentConfiguration): CuratorActivityMetrics {
  const activity = orderedUnique(records).filter(e => e.attributionType === 0 && same(e.curatorId, curatorId));
  const tokens = new Map(config.tokens.map(token => [token.address.toLowerCase(),
    { token: token.address, symbol: token.symbol, decimals: token.decimals, callerDelta: 0n, accruedFees: 0n, principalDelta: 0n }]));
  for (const e of activity) {
    // The advertised pool's token units are known. Fail closed for an unknown pool,
    // rather than assigning its raw amounts to the configured tokens.
    if (!same(e.poolId, config.pool.poolId)) throw new Error('Token accounting requires configuration for the activity pool');
    for (const [address, callerDelta, accruedFees] of [
      [config.pool.key.currency0, e.amount0, e.feesAccrued0],
      [config.pool.key.currency1, e.amount1, e.feesAccrued1],
    ] as const) {
      const total = tokens.get(address.toLowerCase());
      if (!total) throw new Error('Missing pool token metadata');
      total.callerDelta += callerDelta; total.accruedFees += accruedFees;
      total.principalDelta += callerDelta - accruedFees;
    }
  }
  return {
    totalAttributedOperations: activity.length, additionCount: activity.filter(e => e.activityType === 0).length,
    removalCount: activity.filter(e => e.activityType === 1).length,
    distinctManagedPositions: new Set(activity.map(e => e.positionKey.toLowerCase())).size,
    currentlyValidEnrolledPositions: positions.filter(p => p.enrollment.valid && same(p.enrollment.curatorId, curatorId)).length,
    activeAuthorizedWalletCount: wallets.length, firstActivity: activity[0] ?? null, latestActivity: activity.at(-1) ?? null,
    cumulativeHistory: activity.map((e, i) => ({ eventId: e.eventId, timestamp: e.timestamp, operationCount: i + 1 })),
    recordedTokens: [...tokens.values()],
    financial: { apy: null, pnl: null, drawdown: null, returns: null, monetaryAum: null },
  };
}
