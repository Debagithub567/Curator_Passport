import { formatUnits, zeroAddress, zeroHash } from 'viem';
import type { DeploymentConfiguration, Snapshot, LiquidityPosition } from '../../../data/models.js';
import type { ActivityView, CuratorView, PositionView, ViewSnapshot } from '../types';

const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
const iso = (value?: bigint) => value === undefined ? '' : new Date(Number(value) * 1000).toISOString();
export function projectSnapshot(s: Snapshot, c: DeploymentConfiguration): ViewSnapshot {
  const token = (address: string) => {
    const t = c.tokens.find(t => eq(t.address, address));
    if (!t) throw new Error('Missing token metadata');
    return t;
  };
  const t0 = token(c.pool.key.currency0), t1 = token(c.pool.key.currency1);
  const activity: ActivityView[] = s.activity.map((a, i) => ({
    id: i + 1, eventId: a.eventId, curatorId: a.curatorId,
    curator: a.attributionType === 0 ? a.curatorId : null,
    classification: (['CURATOR', 'LP', 'UNATTRIBUTABLE'] as const)[a.attributionType],
    operation: a.activityType === 0 ? 'Add liquidity' : 'Remove liquidity',
    tokenId: a.tokenId.toString(), operator: a.operator, timestamp: iso(a.timestamp), hash: a.transactionHash,
    positionKey: a.positionKey, poolId: a.poolId, liquidityDelta: a.liquidityDelta.toString(),
    tickLower: a.tickLower, tickUpper: a.tickUpper, enrollmentVersion: a.enrollmentVersion.toString(),
    token0Symbol: t0.symbol, token1Symbol: t1.symbol,
    delta0: formatUnits(a.amount0, t0.decimals), delta1: formatUnits(a.amount1, t1.decimals),
    fees0: formatUnits(a.feesAccrued0, t0.decimals), fees1: formatUnits(a.feesAccrued1, t1.decimals),
    rawAmount0: a.amount0.toString(), rawAmount1: a.amount1.toString(),
    rawFees0: a.feesAccrued0.toString(), rawFees1: a.feesAccrued1.toString(),
    block: a.blockNumber.toString(), logIndex: a.logIndex, hook: c.contracts.hook,
    receipt: 'success (canonical mined log)', source: 'live',
  }));
  const position = (p: LiquidityPosition): PositionView => {
    const recent = s.activity.filter(a => a.tokenId === p.tokenId).at(-1);
    const supported = !!p.poolKey && eq(p.poolKey.hooks, c.contracts.hook) &&
      eq(p.poolKey.currency0, c.pool.key.currency0) && eq(p.poolKey.currency1, c.pool.key.currency1) &&
      p.poolKey.fee === c.pool.key.fee && p.poolKey.tickSpacing === c.pool.key.tickSpacing;
    return {
      id: p.tokenId.toString(), pair: `${t0.symbol} / ${t1.symbol}`, pool: c.pool.poolId,
      owner: p.owner ?? zeroAddress, curator: p.enrollment.active && !eq(p.enrollment.curatorId, zeroHash) ? p.enrollment.curatorId : null,
      version: p.enrollment.version.toString(), enrollmentValid: p.enrollment.valid,
      enrollmentReason: p.enrollment.invalidReason, supported, approvedForAll: p.approvedForAll,
      approved: !!p.approvedAddress || p.approvedForAll.length > 0, approvalWallet: p.approvedAddress,
      status: p.enrollment.valid ? 'Valid enrollment' : p.enrollment.invalidReason ?? 'Available',
      lifecycle: p.burned ? 'Burned' : p.closed ? 'Closed' : 'Active',
      last: recent ? iso(recent.timestamp) : 'No recorded activity', fee: `${c.pool.key.fee / 10000}%`,
      ticks: recent ? [recent.tickLower, recent.tickUpper] : [0, 0],
    };
  };
  const positions = s.positions.map(position);
  const curators: CuratorView[] = s.curators.map(p => {
    const addresses = [...new Set(p.walletHistory.map(e => e.args.wallet.toLowerCase()))];
    return {
      id: p.curatorId, key: p.curatorId, name: p.presentation.name,
      visualLabel: p.presentation.name.toUpperCase(), tag: 'Unverified presentation metadata · on-chain registry identity',
      description: p.presentation.description, verified: p.verified, registered: iso(p.registeredAt),
      wallets: addresses.map(address => {
        const history = p.walletHistory.filter(e => eq(e.args.wallet, address));
        const accepted = history.filter(e => e.eventName === 'WalletAuthorized');
        const revoked = history.filter(e => e.eventName === 'WalletRevoked').at(-1);
        return { address: address as `0x${string}`, active: p.wallets.some(w => eq(w.address, address)),
          since: iso(accepted[0]?.timestamp), revoked: revoked ? iso(revoked.timestamp) : undefined,
          history: history.map(e => ({ event: e.eventName, hash: e.transactionHash, timestamp: iso(e.timestamp), block: e.blockNumber.toString() })) };
      }).sort((a, b) => { if (a.active !== b.active) return a.active ? -1 : 1; const x = BigInt(a.history?.at(-1)?.block ?? '0'), y = BigInt(b.history?.at(-1)?.block ?? '0'); return x > y ? -1 : x < y ? 1 : 0; }),
      ops: p.metrics.totalAttributedOperations, adds: p.metrics.additionCount, removes: p.metrics.removalCount,
      valid: p.metrics.currentlyValidEnrolledPositions, historical: p.metrics.distinctManagedPositions,
      first: iso(p.metrics.firstActivity?.timestamp), last: iso(p.metrics.latestActivity?.timestamp),
      fees: p.metrics.recordedTokens.map(t => [t.symbol, formatUnits(t.accruedFees, t.decimals)]),
      historicalPositions: p.positions.filter(x => x.closed || !x.enrollment.valid).map(x => ({
        id: x.tokenId.toString(), pair: `${t0.symbol} / ${t1.symbol}`, ownerLabel: x.owner ?? 'Burned NFT',
        version: x.enrollment.version.toString(), valid: x.enrollment.valid, lifecycle: x.burned ? 'Burned' : x.closed ? 'Closed' : 'Stale enrollment',
      })),
    };
  });
  return { deploymentContracts: c.contracts, curators, positions, activities: activity, summary: s.summary, alice: zeroAddress, source: 'live',
    faqs: [
      ['What does registry verification mean?', 'A trusted registry verifier set an on-chain flag. Display names are presentation metadata, not real-world identity verification.'],
      ['Does enrollment grant management permission?', 'No. NFT approval is a separate transaction. Unenrollment and approval removal are independent.'],
      ['Are recorded fees profit?', 'No. Execution deltas include accrued fees. Fee-only collections are absent; APY, PnL and monetary AUM are unavailable.'],
      ['Can the LP exit after curator revocation?', 'Yes. Passport authorization does not block the owner’s liquidity exit. Revocation does not remove NFT approval.'],
    ] };
}
