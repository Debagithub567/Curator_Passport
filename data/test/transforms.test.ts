import assert from 'node:assert/strict';
import test from 'node:test';
import { computeMetrics, decodeActivity, enrollmentInvalidReason, integer, orderedUnique, toJson } from '../transforms.js';
import type { ChainEvent, DeploymentConfiguration, LiquidityActivityRecord } from '../models.js';

const hash = (`0x${'12'.repeat(32)}`) as const;
const other = (`0x${'34'.repeat(32)}`) as const;
const token0 = (`0x${'11'.repeat(20)}`) as const;
const token1 = (`0x${'22'.repeat(20)}`) as const;
const config = { pool: { poolId: hash, key: { currency0: token0, currency1: token1 } },
  tokens: [{ address: token0, symbol: 'A', decimals: 18 }, { address: token1, symbol: 'B', decimals: 6 }],
} as DeploymentConfiguration;
const context = { eventId: '31337:tx:0', transactionHash: hash, blockNumber: 1n, blockHash: hash,
  transactionIndex: 0, logIndex: 0, timestamp: 123n };
const args = { curatorId: hash, positionKey: hash, tokenId: 2n ** 200n, operator: token0,
  activityType: 0, liquidityDelta: 2n ** 120n, tickLower: -120, tickUpper: 120,
  enrollmentVersion: 2n ** 63n, poolId: hash, amount0: -(2n ** 100n), amount1: 7n,
  feesAccrued0: 11n, feesAccrued1: 13n, attributionType: 0 };
const event: ChainEvent = { ...context, eventName: 'LiquidityActivity', address: token0, args };

test('decodes all 15 Hook fields and serializes exact signed/unsigned integers', () => {
  const record = decodeActivity(event);
  for (const key of Object.keys(args) as (keyof typeof args)[]) assert.equal(record[key], args[key]);
  const json = toJson(record);
  assert.equal(json.tokenId, (2n ** 200n).toString());
  assert.equal(json.amount0, (-(2n ** 100n)).toString());
  assert.equal(json.liquidityDelta, (2n ** 120n).toString());
  assert.equal(json.enrollmentVersion, (2n ** 63n).toString());
  assert.throws(() => integer({ n: Number.MAX_SAFE_INTEGER + 1 }, 'n'), /Invalid integer/);
});
test('deduplicates and sorts by block, transaction index and log index', () => {
  const a = { ...context, eventId: 'a', blockNumber: 2n };
  const b = { ...context, eventId: 'b', transactionIndex: 2 };
  const c = { ...context, eventId: 'c', transactionIndex: 1, logIndex: 3 };
  const d = { ...context, eventId: 'd', transactionIndex: 1, logIndex: 2 };
  assert.deepEqual(orderedUnique([a, b, c, d, a]).map(e => e.eventId), ['d', 'c', 'b', 'a']);
});
test('counts only CURATOR activity, preserving rotation and each token unit', () => {
  const first = decodeActivity(event);
  const second: LiquidityActivityRecord = { ...first, eventId: 'second', blockNumber: 2n, operator: token1,
    activityType: 1, liquidityDelta: -1n, amount0: 100n, amount1: 200n, feesAccrued0: 2n, feesAccrued1: 3n };
  const lp = { ...first, eventId: 'lp', attributionType: 1 as const };
  const unknown = { ...first, eventId: 'unknown', attributionType: 2 as const };
  const otherCurator = { ...first, eventId: 'other', curatorId: other };
  const metrics = computeMetrics(hash, [first, first, second, lp, unknown, otherCurator], [], [], config);
  assert.equal(metrics.totalAttributedOperations, 2);
  assert.equal(metrics.additionCount, 1); assert.equal(metrics.removalCount, 1);
  assert.equal(metrics.distinctManagedPositions, 1);
  assert.deepEqual(metrics.cumulativeHistory.map(e => e.operationCount), [1, 2]);
  assert.equal(metrics.recordedTokens[0]!.callerDelta, args.amount0 + 100n);
  assert.equal(metrics.recordedTokens[0]!.accruedFees, 13n);
  assert.equal(metrics.recordedTokens[0]!.principalDelta, args.amount0 + 100n - 13n);
  assert.equal(metrics.recordedTokens[1]!.callerDelta, 207n);
  assert.equal(metrics.recordedTokens[1]!.accruedFees, 16n);
  assert.equal(metrics.recordedTokens[1]!.principalDelta, 191n);
  assert.deepEqual(Object.values(metrics.financial), [null, null, null, null, null]);
  assert.throws(() => computeMetrics(hash, [{ ...first, poolId: other }], [], [], config), /activity pool/);
});
test('operation type stays addition even when credited fees make net token delta positive', () => {
  const positiveAddition = { ...decodeActivity(event), amount0: 5n, feesAccrued0: 10n };
  const metrics = computeMetrics(hash, [positiveAddition], [], [], config);
  assert.equal(metrics.additionCount, 1);
  assert.equal(metrics.recordedTokens[0]!.principalDelta, -5n);
});
test('empty history has no fabricated first/latest activity or financial metrics', () => {
  const metrics = computeMetrics(hash, [], [], [], config);
  assert.equal(metrics.firstActivity, null); assert.equal(metrics.latestActivity, null);
  assert.equal(metrics.totalAttributedOperations, 0);
  assert.ok(metrics.recordedTokens.every(t => t.callerDelta === 0n && t.accruedFees === 0n));
});
test('active enrollment alone does not establish live ownership or supported-pool eligibility', () => {
  const state = { active: true, version: 1n, enrolledOwner: token0 };
  const pool = { currency0: token0, currency1: token1, fee: 3000, tickSpacing: 60, hooks: token0 };
  const reason = (overrides: Partial<typeof state>, owner = token0, burned = false, verified = true, key = pool) =>
    enrollmentInvalidReason({ ...state, ...overrides }, owner, burned, verified, key, pool);
  assert.equal(reason({}), null);
  assert.equal(reason({ active: false }), 'inactive');
  assert.equal(reason({ version: 0n }), 'inactive');
  assert.equal(enrollmentInvalidReason(state, null, true, true, null, pool), 'burned');
  assert.equal(reason({}, token1), 'owner-mismatch');
  assert.equal(reason({}, token0, false, false), 'curator-unverified');
  assert.equal(reason({}, token0, false, true, { ...pool, fee: 500 }), 'unsupported-pool');
  // Returning the NFT restores the original enrollment's eligibility under L1 semantics.
  assert.equal(reason({}), null);
});
