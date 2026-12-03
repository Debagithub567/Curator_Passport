import { createPublicClient, createWalletClient, custom, defineChain, getAddress, http, isAddress,
  zeroAddress, zeroHash, type Address, type EIP1193Provider, type Hash } from 'viem';
import type { LiveConfiguration } from './live';
import type { TransactionAdapter, WalletAdapter, WalletSession } from './contracts';
import { networkConfig } from '../config';
export type InjectedProvider = EIP1193Provider & {
  on?: (event: string, handler: (...args: unknown[]) => void) => void;
  removeListener?: (event: string, handler: (...args: unknown[]) => void) => void;
};
export function injected(): InjectedProvider {
  const provider = (globalThis as unknown as { window?: { ethereum?: InjectedProvider } }).window?.ethereum;
  if (!provider) throw new Error('No browser wallet found. Install a compatible injected Ethereum wallet.');
  return provider;
}
export function createInjectedWallet(getProvider: () => InjectedProvider = injected): WalletAdapter & {
  session(): Promise<WalletSession>; subscribe(fn: (session: WalletSession | null) => void): () => void;
} {
  let connected = false;
  const session = async () => {
    if (!connected) throw new Error("Connect your wallet before submitting an action.");
    const p = getProvider();
    const addresses = await p.request({ method: 'eth_accounts' });
    if (!addresses[0]) throw new Error('Wallet disconnected. Connect your wallet again.');
    return { address: getAddress(addresses[0]), chainId: Number(BigInt(await p.request({ method: 'eth_chainId' }))), illustrative: false };
  };
  return {
    session,
    connect: async () => { await getProvider().request({ method: 'eth_requestAccounts' }); connected = true; try { return await session(); } catch (e) { connected = false; throw e; } },
    disconnect: async () => { connected = false; },
    switchChain: async chainId => {
      const p = getProvider();
      try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: `0x${chainId.toString(16)}` }] }); }
      catch (e) {
        if (!(e && typeof e === 'object' && 'code' in e && e.code === 4902)) throw e;
        await p.request({ method: 'wallet_addEthereumChain', params: [{ chainId: `0x${chainId.toString(16)}`,
          chainName: networkConfig.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [networkConfig.rpcUrl] }] });
        await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: `0x${chainId.toString(16)}` }] });
      }
    },
    subscribe: fn => {
      let p: InjectedProvider;
      try { p = getProvider(); } catch { return () => {}; }
      const update = () => { if (connected) void session().then(fn).catch(() => fn(null)); };
      p.on?.('accountsChanged', update); p.on?.('chainChanged', update);
      return () => { p.removeListener?.('accountsChanged', update); p.removeListener?.('chainChanged', update); };
    },
  };
}
const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export function createTransactions(wallet: ReturnType<typeof createInjectedWallet>, configuration: () => Promise<LiveConfiguration>,
  getProvider: () => InjectedProvider = injected): TransactionAdapter {
  const publicClient = createPublicClient({ transport: http(networkConfig.rpcUrl), cacheTime: 0 });
  let busy = false;
  return {
    request: async input => {
      if (busy) throw new Error('A wallet submission is already in progress.');
      busy = true;
      try {
        const config = await configuration(), session = await wallet.session();
        if (session.chainId !== config.chainId || await publicClient.getChainId() !== config.chainId) throw new Error('Incorrect network. Switch to local Ethereum before submitting.');
        const anchor = await publicClient.getTransactionReceipt({ hash: config.anchor.hash });
        if (anchor.blockHash !== config.anchor.blockHash) throw new Error('Deployment changed. Refresh before submitting.');
        const account = session.address;
        const read = (address: Address, abi: LiveConfiguration['abis']['passport'], functionName: string, args: readonly unknown[]) =>
          publicClient.readContract({ address, abi, functionName, args });
        const pm = config.contracts.positionManager, registry = config.contracts.passport;
        const owner = await read(pm, config.abis.positionManager, 'ownerOf', [input.tokenId]) as Address;
        if (!eq(owner, account)) throw new Error('Only the current NFT owner may perform this action.');
        const positionKey = await read(registry, config.abis.passport, 'computePositionKey', [pm, input.tokenId]);
        const enrollment = await read(registry, config.abis.passport, 'getEnrollment', [positionKey]) as { active: boolean; curatorId: Hash; enrolledOwner: Address; version: bigint };
        let address = registry, abi = config.abis.passport, functionName: string, args: readonly unknown[];
        if (input.kind === 'enroll') {
          const curator = await read(registry, abi, 'getCurator', [input.curatorId]) as { registered: boolean; verified: boolean };
          if (!curator.registered || !curator.verified) throw new Error('Select a currently registry-verified curator.');
          if (enrollment.active && eq(enrollment.enrolledOwner, owner)) throw new Error('Unenroll the existing association before enrolling again.');
          const [pool] = await read(pm, config.abis.positionManager, 'getPoolAndPositionInfo', [input.tokenId]) as [LiveConfiguration['pool']['key'], bigint];
          const expected = config.pool.key;
          if (!eq(pool.hooks, expected.hooks) || !eq(pool.currency0, expected.currency0) || !eq(pool.currency1, expected.currency1) || pool.fee !== expected.fee || pool.tickSpacing !== expected.tickSpacing) throw new Error('This position is outside the supported hooked pool.');
          functionName = 'enrollPosition'; args = [pm, input.tokenId, input.curatorId];
        } else if (input.kind === 'unenroll') {
          if (!enrollment.active) throw new Error('Position is not currently enrolled.');
          functionName = 'unenrollPosition'; args = [pm, input.tokenId];
        } else {
          address = pm; abi = config.abis.positionManager; functionName = 'approve';
          if (input.kind === 'approve') {
            if (!isAddress(input.wallet) || eq(input.wallet, zeroAddress)) throw new Error('Select an active management wallet.');
            if (!enrollment.active || !eq(enrollment.enrolledOwner, owner)) throw new Error('A current owner enrollment is required before curator approval.');
            const association = await read(registry, config.abis.passport, 'walletToCuratorId', [input.wallet]) as Hash;
            const curator = await read(registry, config.abis.passport, 'getCurator', [enrollment.curatorId]) as { verified: boolean };
            if (eq(association, zeroHash) || !eq(association, enrollment.curatorId) || !curator.verified) throw new Error('Selected wallet is not currently authorized for this verified curator.');
            args = [input.wallet, input.tokenId];
          } else if (input.kind === 'remove-operator-approval') {
            if (!input.confirmed) throw new Error('Explicit confirmation is required to revoke approval across every NFT.');
            functionName = 'setApprovalForAll'; args = [input.operator, false];
          } else {
            const approved = await read(pm, abi, 'getApproved', [input.tokenId]) as Address;
            if (eq(approved, zeroAddress)) throw new Error('No position-specific approval remains. Review operator-wide approvals separately.');
            args = [zeroAddress, input.tokenId];
          }
        }
        const { request } = await publicClient.simulateContract({ address, abi, functionName, args, account });
        const latestSession = await wallet.session();
        if (!eq(latestSession.address, account) || latestSession.chainId !== config.chainId) throw new Error('Wallet changed. Review this action again.');
        const chain = defineChain({ id: config.chainId, name: networkConfig.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [networkConfig.rpcUrl] } } });
        const client = createWalletClient({ account, chain, transport: custom(getProvider()) });
        const hash = await client.writeContract({ ...request, chain, account });
        return { kind: 'chain', hash };
      } finally { busy = false; }
    },
    waitForReceipt: async submission => {
      if (submission.kind !== 'chain') throw new Error('An actual chain transaction is required.');
      let replaced = false;
      const receipt = await publicClient.waitForTransactionReceipt({ hash: submission.hash, timeout: 120000,
        onReplaced: r => { if (r.reason !== 'repriced') replaced = true; } });
      if (replaced) throw new Error('Transaction was cancelled or replaced. Refresh to inspect current chain state.');
      return { status: receipt.status, hash: receipt.transactionHash, illustrative: false };
    },
  };
}
