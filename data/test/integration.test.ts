import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import test from 'node:test';
import { zeroHash, type Hash } from 'viem';
import { createLocalDataLayer } from '../node.js';
import { same, toJson } from '../transforms.js';
import type { PassportDataLayer } from '../reader.js';

const execute = promisify(execFile);
async function checkBaseline(data: PassportDataLayer) {
  const snapshot = await data.refresh();
  assert.equal(snapshot.curators.length, 2);
  assert.ok(snapshot.curators.every(p => p.registered && p.verified && !p.presentation.verifiedRealWorldIdentity));
  assert.equal(snapshot.activity.length, 14);
  assert.deepEqual(snapshot.summary.classifications, { CURATOR: 7, LP: 6, UNATTRIBUTABLE: 1 });
  assert.equal(new Set(snapshot.activity.map(e => e.eventId)).size, 14);
  assert.equal(snapshot.curators.reduce((n, p) => n + p.metrics.totalAttributedOperations, 0), 7);
  const atlasId = data.config.curators.find(c => c.name === 'Atlas Liquidity')!.curatorId;
  const atlas = (await data.getCuratorProfile(atlasId))!;
  const old = data.config.roles.atlasManager!;
  assert.ok(!atlas.wallets.some(w => same(w.address, old)));
  assert.ok(atlas.walletHistory.some(e => e.eventName === 'WalletRevoked' && same(String(e.args.wallet), old)));
  assert.ok(atlas.activity.some(e => same(e.operator, old)));
  assert.ok(atlas.activity.some(e => same(e.operator, data.config.roles.rotationManager!)));
  assert.equal(await data.getWalletAssociation(old), zeroHash);
  assert.equal(atlas.wallets.length, atlas.onChainWalletCount);
  const positions = await data.getOwnedPositions(data.config.roles.alice!);
  assert.equal(positions.length, 3);
  const available = positions.find(p => p.tokenId === 3n)!;
  assert.ok(available.owner && !available.burned && available.liquidity > 0n && !available.enrollment.active);
  const burned = snapshot.positions.find(p => p.tokenId === 4n)!;
  assert.ok(burned.burned && burned.closed && !burned.enrollment.valid && burned.owner === null);
  assert.equal(burned.enrollment.invalidReason, 'burned');
  assert.ok(positions.filter(p => p.enrollment.valid).every(p => p.curatorOperators.some(w => w.hasNftPermission)));
  assert.equal(snapshot.summary.livePositionCount, 3);
  const fields = ['curatorId', 'positionKey', 'tokenId', 'operator', 'activityType', 'liquidityDelta',
    'tickLower', 'tickUpper', 'enrollmentVersion', 'poolId', 'amount0', 'amount1', 'feesAccrued0', 'feesAccrued1', 'attributionType'];
  for (const e of snapshot.activity) {
    assert.ok(fields.every(key => key in e));
    assert.equal(typeof e.tokenId, 'bigint'); assert.equal(typeof e.amount0, 'bigint');
    assert.equal(typeof e.liquidityDelta, 'bigint'); assert.equal(typeof e.timestamp, 'bigint');
    if (e.attributionType !== 0) assert.equal(e.curatorId, zeroHash);
  }
  for (const p of snapshot.curators) {
    for (const total of p.metrics.recordedTokens) {
      const index = same(total.token, data.config.pool.key.currency0) ? 0 : 1;
      assert.equal(total.callerDelta, p.activity.reduce((sum, e) => sum + (index === 0 ? e.amount0 : e.amount1), 0n));
      assert.equal(total.accruedFees, p.activity.reduce((sum, e) => sum + (index === 0 ? e.feesAccrued0 : e.feesAccrued1), 0n));
      assert.equal(total.principalDelta, total.callerDelta - total.accruedFees);
    }
  }
  assert.ok(snapshot.events.some(e => e.eventName === 'CuratorRegistered'));
  assert.ok(snapshot.events.some(e => e.eventName === 'CuratorVerified'));
  assert.ok(snapshot.events.some(e => e.eventName === 'PositionEnrolled'));
  const record = snapshot.activity[0]!;
  const evidence = await data.getTransactionEvidence(record.transactionHash);
  assert.equal(evidence.status, 'success'); assert.equal(evidence.activity.length, 1);
  assert.deepEqual(evidence.activity[0], record);
  const manifest = JSON.parse(await readFile(process.env.CURATOR_MANIFEST_PATH ?? 'deployments/local/manifest.json', 'utf8')) as {
    transactions: { label: string; hash: Hash }[];
  };
  const failed = manifest.transactions.find(tx => tx.label === 'strict-intent:rejected')!;
  const rejected = await data.getTransactionEvidence(failed.hash);
  assert.equal(rejected.status, 'reverted'); assert.equal(rejected.events.length, 0); assert.equal(rejected.activity.length, 0);
  assert.equal((await data.compareCurators(snapshot.curators.map(p => p.curatorId))).length, 2);
  assert.equal((await data.getActivityRecords({ attributionType: 1 })).length, 6);
  assert.equal((await data.getActivityRecords({ curatorId: atlasId })).length, 5);
  assert.equal(toJson(snapshot).activity[0]!.tokenId, record.tokenId.toString());
  return snapshot;
}

test('live baseline, refresh after a real command, and compatibility after recreation', { timeout: 120000 }, async t => {
  // Explicit integration command: mutates local Anvil and restores its seed in finally.
  const data = await createLocalDataLayer({ logBatchSize: 17n });
  const before = await checkBaseline(data);
  await t.test('refresh is idempotent with bounded multi-batch logs', async () => {
    assert.deepEqual((await data.refresh()).activity, before.activity);
  });
  try {
    await t.test('existing add command appears on refresh and increments only Atlas metrics', async () => {
      const result = await execute('python3', [process.env.CURATOR_DEMO_SCRIPT ?? 'scripts/local_demo.py', 'add', '--curator', 'atlas', '--rpc-url', data.config.network.rpcUrl]);
      const after = await data.refresh();
      assert.equal(after.activity.length, before.activity.length + 1);
      const added = after.activity.find(e => !before.activity.some(old => old.eventId === e.eventId))!;
      assert.equal(added.attributionType, 0); assert.equal(added.activityType, 0); assert.equal(added.liquidityDelta, 10n ** 16n);
      assert.ok(result.stdout.includes(added.transactionHash));
      const previous = before.curators.find(p => same(p.curatorId, added.curatorId))!;
      const updated = (await data.getCuratorProfile(added.curatorId))!;
      assert.equal(updated.metrics.totalAttributedOperations, previous.metrics.totalAttributedOperations + 1);
      const other = before.curators.find(p => !same(p.curatorId, added.curatorId))!;
      assert.equal((await data.getCuratorProfile(other.curatorId))!.metrics.totalAttributedOperations, other.metrics.totalAttributedOperations);
      assert.equal((await data.getTransactionEvidence(added.transactionHash)).activity.length, 1);
      console.log('Live refresh verified:', added.transactionHash);
    });
  } finally {
    try {
      await execute('python3', [process.env.CURATOR_DEMO_SCRIPT ?? 'scripts/local_demo.py', 'reset', '--rpc-url', data.config.network.rpcUrl]);
      await t.test('manifest is rejected while its deployment is absent after reset', async () => {
        await assert.rejects(() => data.refresh(), /Stale deployment|[Tt]ransaction receipt/);
      });
    } finally {
      await execute('python3', [process.env.CURATOR_DEMO_SCRIPT ?? 'scripts/local_demo.py', 'recreate', '--rpc-url', data.config.network.rpcUrl]);
    }
  }
  await t.test('regenerated manifest and ABIs restore the exact clean baseline', async () => {
    await checkBaseline(await createLocalDataLayer());
  });
});
