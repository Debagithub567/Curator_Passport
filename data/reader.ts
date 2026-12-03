import { createPublicClient, decodeEventLog, encodeAbiParameters, http, keccak256, parseAbiItem, zeroAddress,
  zeroHash, type Abi, type Address, type Hash, type Log } from 'viem';
import type { ActivityFilters, AuthorizedWallet, ChainEvent, CuratorProfile, DeploymentConfiguration,
  LiquidityPosition, PoolKey, Snapshot, TransactionEvidence, WalletAuthorizationHistory } from './models.js';
import { computeMetrics, decodeActivity, enrollmentInvalidReason, integer, orderedUnique, same, textField } from './transforms.js';

async function mapBounded<T, U>(items: readonly T[], fn: (item: T) => Promise<U>): Promise<U[]> {
  const result: U[] = [];
  for (let i = 0; i < items.length; i += 8) result.push(...await Promise.all(items.slice(i, i + 8).map(fn)));
  return result;
}

/** In-memory, full reconstruction per refresh. No indexer, database or evidence.json input. */
export class PassportDataLayer {
  readonly client;
  private snapshot?: Snapshot;
  constructor(readonly config: DeploymentConfiguration, readonly logBatchSize = 2000n) {
    if (logBatchSize < 1n || logBatchSize > 10000n) throw new Error('Log batch size must be 1..10000 blocks');
    this.client = createPublicClient({ transport: http(config.network.rpcUrl), cacheTime: 0 });
  }
  private async anchor() {
    if (await this.client.getChainId() !== this.config.network.chainId) throw new Error('Deployment chain ID mismatch');
    const receipt = await this.client.getTransactionReceipt({ hash: this.config.anchor.hash });
    if (receipt.blockHash !== this.config.anchor.blockHash || receipt.status !== 'success') {
      throw new Error('Stale deployment manifest; recreate and reload deployment configuration');
    }
  }
  private read<T>(address: Address, abi: Abi, functionName: string, args: readonly unknown[], blockNumber: bigint): Promise<T> {
    return this.client.readContract({ address, abi, functionName, args, blockNumber }) as Promise<T>;
  }
  private async decode(logs: readonly Log[]): Promise<ChainEvent[]> {
    const blocks = new Map<bigint, { timestamp: bigint; hash: Hash | null }>();
    await mapBounded([...new Set(logs.map(log => log.blockNumber).filter(n => n !== null))], async blockNumber => {
      const block = await this.client.getBlock({ blockNumber }); blocks.set(blockNumber, block);
    });
    return orderedUnique(logs.filter(log => !log.removed).map(log => {
      if (log.blockNumber === null || log.blockHash === null || log.transactionHash === null ||
        log.transactionIndex === null || log.logIndex === null) throw new Error('Pending log in finalized snapshot');
      const block = blocks.get(log.blockNumber);
      if (!block || block.hash !== log.blockHash) throw new Error('Chain changed while reading logs; refresh again');
      const c = this.config;
      const abi = same(log.address, c.contracts.hook) ? c.abis.hook :
        same(log.address, c.contracts.passport) ? c.abis.passport : c.abis.positionManager;
      const decoded = decodeEventLog({ abi, topics: log.topics, data: log.data, strict: true });
      const args: unknown = decoded.args;
      if (!args || typeof args !== 'object' || Array.isArray(args)) throw new Error('Expected named event arguments in compiled ABI');
      return {
        eventId: `${c.network.chainId}:${log.transactionHash}:${log.logIndex}`, address: log.address,
        eventName: decoded.eventName!, args: args as Record<string, unknown>,
        transactionHash: log.transactionHash, blockNumber: log.blockNumber, blockHash: log.blockHash,
        transactionIndex: log.transactionIndex, logIndex: log.logIndex, timestamp: block.timestamp,
      };
    }));
  }
  /** Split oversized/rate-limited log requests without ever widening their filters. */
  private async logs(filter: Record<string, unknown>, fromBlock: bigint, toBlock: bigint, attempt = 0): Promise<Log[]> {
    try {
      return await this.client.getLogs({ ...filter, fromBlock, toBlock } as Parameters<typeof this.client.getLogs>[0]);
    } catch (error) {
      // viem can wrap the provider's range/rate reason several causes deep.
      // Inspect only for classification; never log these credential-bearing errors.
      const reasons: string[] = [];
      let cause: unknown = error;
      for (let depth = 0; cause && typeof cause === 'object' && depth < 8; depth++) {
        const value = cause as { message?: unknown; details?: unknown; cause?: unknown };
        for (const text of [value.message, value.details]) if (typeof text === 'string') reasons.push(text);
        cause = value.cause;
      }
      const message = reasons.join(' ');
      if (/429|rate.limit|timeout|503|502/i.test(message)) {
        if (attempt >= 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 300 * 2 ** attempt));
        return this.logs(filter, fromBlock, toBlock, attempt + 1);
      }
      const rangeLimited = /range|limit|too many|response size|-32005|10000/i.test(message);
      if (rangeLimited && toBlock > fromBlock) {
        const middle = (fromBlock + toBlock) / 2n;
        return [...await this.logs(filter, fromBlock, middle), ...await this.logs(filter, middle + 1n, toBlock)];
      }
      throw error;
    }
  }
  private async history(filter: Record<string, unknown>, head: bigint): Promise<Log[]> {
    const logs: Log[] = [];
    for (let start = this.config.deploymentBlock; start <= head; start += this.logBatchSize) {
      const end = start + this.logBatchSize - 1n;
      logs.push(...await this.logs(filter, start, end > head ? head : end));
    }
    return logs;
  }
  async refresh(): Promise<Snapshot> {
    // Discard cached data before work so an RPC error cannot silently return an old snapshot.
    this.snapshot = undefined;
    await this.anchor();
    const c = this.config;
    const head = await this.client.getBlock();
    if (head.number < c.deploymentBlock || !head.hash) throw new Error('Deployment is ahead of current chain');
    // The official PositionManager is shared. Discover our IDs first, then ask
    // only for indexed NFT histories and owner approvals relevant to those IDs.
    const logs = await this.history({ address: [c.contracts.passport, c.contracts.hook] }, head.number);
    const ownEvents = await this.decode(logs);
    const candidates = [...new Set([
      ...(c.trackedTokenIds ?? []),
      ...ownEvents.filter(e => same(e.address, c.contracts.hook) && e.eventName === 'LiquidityActivity')
        .map(e => integer(e.args, 'tokenId')),
    ])];
    const transferEvent = parseAbiItem('event Transfer(address indexed from, address indexed to, uint256 indexed id)');
    const approvalEvent = parseAbiItem('event Approval(address indexed owner, address indexed spender, uint256 indexed id)');
    const owners = new Set<Address>();
    for (let i = 0; i < candidates.length; i += 50) {
      const id = candidates.slice(i, i + 50);
      const transfers = await this.history({ address: c.contracts.positionManager, event: transferEvent, args: { id } }, head.number);
      logs.push(...transfers, ...await this.history({ address: c.contracts.positionManager, event: approvalEvent, args: { id } }, head.number));
      for (const e of await this.decode(transfers)) {
        for (const name of ['from', 'to']) {
          const owner = textField<Address>(e.args, name);
          if (!same(owner, zeroAddress)) owners.add(owner.toLowerCase() as Address);
        }
      }
    }
    const ownerList = [...owners];
    for (let i = 0; i < ownerList.length; i += 50) {
      logs.push(...await this.history({ address: c.contracts.positionManager,
        event: parseAbiItem('event ApprovalForAll(address indexed owner, address indexed operator, bool approved)'),
        args: { owner: ownerList.slice(i, i + 50) } }, head.number));
    }
    const events = await this.decode(logs);
    const registry = events.filter(e => same(e.address, c.contracts.passport));
    const activity = events.filter(e => same(e.address, c.contracts.hook) && e.eventName === 'LiquidityActivity').map(decodeActivity);
    const ids = [...new Set(registry.filter(e => e.eventName === 'CuratorRegistered').map(e => textField<Hash>(e.args, 'curatorId')))];
    type CuratorState = { registered: boolean; verified: boolean; registeredAt: bigint; walletCount: number };
    const states = new Map(await mapBounded(ids, async id => [id.toLowerCase(),
      await this.read<CuratorState>(c.contracts.passport, c.abis.passport, 'getCurator', [id], head.number)] as const));
    const walletHistory = registry.filter(e => ['WalletAuthorizationRequested', 'WalletAuthorizationCancelled',
      'WalletAuthorized', 'WalletRevoked'].includes(e.eventName)).map(e => ({ ...e,
        eventName: e.eventName as WalletAuthorizationHistory['eventName'],
        args: { curatorId: textField<Hash>(e.args, 'curatorId'), wallet: textField<Address>(e.args, 'wallet'),
          ...(e.eventName === 'WalletAuthorizationRequested' ? { requester: textField<Address>(e.args, 'requester') } : {}) },
      }));
    const walletAddresses = [...new Set(walletHistory.map(e => textField<Address>(e.args, 'wallet').toLowerCase() as Address))];
    const walletAssociations = await mapBounded(walletAddresses, async address => {
      const [curatorId, membershipVersion] = await Promise.all([
        this.read<Hash>(c.contracts.passport, c.abis.passport, 'walletToCuratorId', [address], head.number),
        this.read<bigint>(c.contracts.passport, c.abis.passport, 'walletAuthorizationVersion', [address], head.number),
      ]);
      return { address, curatorId, membershipVersion };
    });
    const authorized = walletAssociations.filter(w => !same(w.curatorId, zeroHash));
    const transfers = events.filter(e => same(e.address, c.contracts.positionManager) && e.eventName === 'Transfer');
    const tokenIds = [...new Set(transfers.map(e => integer(e.args, 'id')))];
    const positions = await mapBounded(tokenIds, async tokenId => {
      const positionKey = keccak256(encodeAbiParameters([{ type: 'uint256' }, { type: 'address' }, { type: 'uint256' }],
        [BigInt(c.network.chainId), c.contracts.positionManager, tokenId]));
      const history = transfers.filter(e => integer(e.args, 'id') === tokenId);
      const burned = same(textField(history.at(-1)!.args, 'to'), zeroAddress);
      type EnrollmentState = { curatorId: Hash; enrolledOwner: Address; version: bigint; active: boolean };
      const state = await this.read<EnrollmentState>(c.contracts.passport, c.abis.passport, 'getEnrollment', [positionKey], head.number);
      const owner = burned ? null : await this.read<Address>(c.contracts.positionManager, c.abis.positionManager, 'ownerOf', [tokenId], head.number);
      const liquidity = burned ? 0n : await this.read<bigint>(c.contracts.positionManager, c.abis.positionManager, 'getPositionLiquidity', [tokenId], head.number);
      const approved = burned ? zeroAddress : await this.read<Address>(c.contracts.positionManager, c.abis.positionManager, 'getApproved', [tokenId], head.number);
      const approvalCandidates = [...new Set([
        ...events.filter(e => same(e.address, c.contracts.positionManager) && e.eventName === 'ApprovalForAll' &&
          owner && same(textField(e.args, 'owner'), owner)).map(e => textField<Address>(e.args, 'operator')),
        ...authorized.map(w => w.address),
      ].map(a => a.toLowerCase() as Address))];
      const approvedForAll = owner ? (await mapBounded(approvalCandidates, async operator => ({ operator,
        allowed: await this.read<boolean>(c.contracts.positionManager, c.abis.positionManager, 'isApprovedForAll', [owner, operator], head.number),
      }))).filter(a => a.allowed).map(a => a.operator) : [];
      const poolKey = burned ? null : (await this.read<readonly [PoolKey, bigint]>(c.contracts.positionManager,
        c.abis.positionManager, 'getPoolAndPositionInfo', [tokenId], head.number))[0];
      const invalidReason = enrollmentInvalidReason(state, owner, burned,
        states.get(state.curatorId.toLowerCase())?.verified ?? false, poolKey, c.pool.key);
      return {
        tokenId, positionManager: c.contracts.positionManager, positionKey, owner, burned, liquidity,
        closed: burned || liquidity === 0n, approvedAddress: same(approved, zeroAddress) ? null : approved,
        approvedForAll, poolKey, transfers: history,
        enrollment: { positionKey, ...state, valid: invalidReason === null, invalidReason,
          history: registry.filter(e => ['PositionEnrolled', 'PositionUnenrolled'].includes(e.eventName) &&
            same(textField(e.args, 'positionKey'), positionKey)) },
        curatorOperators: authorized.filter(w => same(w.curatorId, state.curatorId)).map(w => ({ wallet: w.address,
          hasNftPermission: !!owner && (same(owner, w.address) || same(approved, w.address) || approvedForAll.some(a => same(a, w.address))) })),
      } satisfies LiquidityPosition;
    });
    const curators: CuratorProfile[] = ids.map(curatorId => {
      const state = states.get(curatorId.toLowerCase())!;
      const metadata = c.curators.find(p => same(p.curatorId, curatorId));
      const wallets: AuthorizedWallet[] = authorized.filter(w => same(w.curatorId, curatorId));
      const attributed = activity.filter(e => e.attributionType === 0 && same(e.curatorId, curatorId));
      return {
        curatorId, registered: state.registered, verified: state.verified, registeredAt: state.registeredAt,
        onChainWalletCount: state.walletCount,
        presentation: { name: metadata?.name ?? curatorId, description: metadata?.description ?? '', verifiedRealWorldIdentity: false },
        registrationHistory: registry.filter(e => ['CuratorRegistered', 'CuratorVerified'].includes(e.eventName) && same(textField(e.args, 'curatorId'), curatorId)),
        wallets, walletHistory: walletHistory.filter(e => same(textField(e.args, 'curatorId'), curatorId)),
        positions: positions.filter(p => same(p.enrollment.curatorId, curatorId) ||
          p.enrollment.history.some(e => same(textField(e.args, 'curatorId'), curatorId))),
        activity: attributed, metrics: computeMetrics(curatorId, activity, positions, wallets, c),
      };
    });
    await this.anchor();
    if ((await this.client.getBlock({ blockNumber: head.number })).hash !== head.hash) throw new Error('Chain reset/reorg during refresh');
    const snapshot: Snapshot = { chainId: c.network.chainId, blockNumber: head.number, blockHash: head.hash,
      events, activity, curators, positions,
      summary: { chainId: c.network.chainId, asOfBlock: head.number, curatorCount: curators.length,
        verifiedCuratorCount: curators.filter(p => p.verified).length, activityCount: activity.length,
        classifications: { CURATOR: activity.filter(e => e.attributionType === 0).length,
          LP: activity.filter(e => e.attributionType === 1).length, UNATTRIBUTABLE: activity.filter(e => e.attributionType === 2).length },
        livePositionCount: positions.filter(p => !p.closed).length, burnedPositionCount: positions.filter(p => p.burned).length } };
    this.snapshot = snapshot;
    return snapshot;
  }
  private async current() { return this.snapshot ?? this.refresh(); }
  async getProtocolSummary() { return (await this.current()).summary; }
  async getCurators() { return (await this.current()).curators; }
  async getCuratorProfile(curatorId: Hash) {
    return (await this.getCurators()).find(p => same(p.curatorId, curatorId)) ?? null;
  }
  async compareCurators(curatorIds: readonly Hash[]) {
    const profiles = await this.getCurators();
    return curatorIds.map(id => {
      const p = profiles.find(profile => same(profile.curatorId, id));
      if (!p) throw new Error(`Unknown curator ${id}`);
      return { curatorId: p.curatorId, presentation: p.presentation, verified: p.verified, metrics: p.metrics };
    });
  }
  async getOwnedPositions(owner: Address) {
    return (await this.current()).positions.filter(p => p.owner && same(p.owner, owner));
  }
  async getWalletAssociation(wallet: Address) {
    const snapshot = await this.current();
    return this.read<Hash>(this.config.contracts.passport, this.config.abis.passport, 'walletToCuratorId', [wallet], snapshot.blockNumber);
  }
  async getActivityRecords(filters: ActivityFilters = {}) {
    return (await this.current()).activity.filter(e =>
      (filters.curatorId === undefined || (e.attributionType === 0 && same(e.curatorId, filters.curatorId))) &&
      (filters.tokenId === undefined || e.tokenId === filters.tokenId) &&
      (filters.operator === undefined || same(e.operator, filters.operator)) &&
      (filters.poolId === undefined || same(e.poolId, filters.poolId)) &&
      (filters.attributionType === undefined || e.attributionType === filters.attributionType) &&
      (filters.activityType === undefined || e.activityType === filters.activityType) &&
      (filters.fromBlock === undefined || e.blockNumber >= filters.fromBlock) && (filters.toBlock === undefined || e.blockNumber <= filters.toBlock));
  }
  async getTransactionEvidence(hash: Hash): Promise<TransactionEvidence> {
    await this.anchor();
    const receipt = await this.client.getTransactionReceipt({ hash });
    const block = await this.client.getBlock({ blockNumber: receipt.blockNumber });
    if (receipt.blockHash !== block.hash) throw new Error('Receipt is no longer canonical');
    const addresses = [this.config.contracts.passport, this.config.contracts.hook, this.config.contracts.positionManager];
    const events = await this.decode(receipt.logs.filter(log => addresses.some(a => same(a, log.address))));
    await this.anchor();
    return { hash, status: receipt.status, blockNumber: receipt.blockNumber, blockHash: receipt.blockHash,
      timestamp: block.timestamp, from: receipt.from, to: receipt.to, gasUsed: receipt.gasUsed,
      effectiveGasPrice: receipt.effectiveGasPrice, events,
      activity: events.filter(e => e.eventName === 'LiquidityActivity' && same(e.address, this.config.contracts.hook)).map(decodeActivity) };
  }
}
