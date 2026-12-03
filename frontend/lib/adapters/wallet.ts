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
export interface WalletOption { id: string; name: string; icon?: string; rdns?: string }
interface Discovered extends WalletOption { provider: InjectedProvider }
function safeIcon(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 100000) return;
  if (/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(value)) return value;
  if (!/^data:image\/svg\+xml(?:;charset=utf-8|;utf8|;base64)?,/i.test(value)) return;
  try {
    const svg = value.includes(';base64,') ? atob(value.split(',')[1]) : decodeURIComponent(value.slice(value.indexOf(',') + 1));
    if (!/<svg[\s>]/i.test(svg) || /<script\b|<foreignObject\b|\son\w+\s*=|javascript:|<!DOCTYPE|(?:href|xlink:href)\s*=\s*['"]\s*(?!#)/i.test(svg)) return;
    // Only use as an <img> source; never insert provider SVG markup into the DOM.
    return value;
  } catch { return; }
}
export function safeWalletInfo(value: unknown): WalletOption | null {
  if (!value || typeof value !== 'object') return null;
  const i = value as Record<string, unknown>;
  if (typeof i.uuid !== 'string' || !/^[a-zA-Z0-9._-]{1,100}$/.test(i.uuid) ||
      typeof i.name !== 'string' || !i.name.trim() || i.name.length > 64) return null;
  const icon = safeIcon(i.icon);
  const rdns = typeof i.rdns === 'string' && /^[a-zA-Z0-9.-]{1,100}$/.test(i.rdns) ? i.rdns : undefined;
  return { id: i.uuid, name: i.name.trim(), icon, rdns };
}
export function createInjectedWallet(legacy?: () => InjectedProvider) {
  let connected = false, connecting = false;
  let selected: InjectedProvider | undefined;
  let detach = () => {};
  const providers = new Map<string, Discovered>();
  const subscribers = new Set<(session: WalletSession | null) => void>();
  const providerSubscribers = new Set<(options: WalletOption[]) => void>();
  let discovering = false;
  const provider = () => {
    if (!selected) throw new Error('No browser wallet selected. Connect a detected Ethereum wallet.');
    return selected;
  };
  const session = async (): Promise<WalletSession> => {
    if (!connected) throw new Error('Connect your wallet before submitting an action.');
    const p = provider();
    const addresses = await p.request({ method: 'eth_accounts' });
    if (!addresses[0]) throw new Error('Wallet disconnected. Connect your wallet again.');
    const chainId = Number(BigInt(await p.request({ method: 'eth_chainId' })));
    if (p !== selected) throw new Error('Selected wallet changed. Review the action again.');
    return { address: getAddress(addresses[0]), chainId, illustrative: false };
  };
  const options = () => [...providers.values()].map(({provider: _p, ...info}) => info);
  const announce = (event: Event) => {
    try {
      const detail = (event as CustomEvent).detail;
      const info = safeWalletInfo(detail?.info), p = detail?.provider as InjectedProvider;
      if (!info || !p || typeof p.request !== 'function') return;
      const duplicate = [...providers.values()].find(v => v.provider === p);
      if (duplicate && duplicate.id !== info.id && duplicate.id !== 'injected' && duplicate.id !== 'phantom') return;
      if (duplicate) providers.delete(duplicate.id);
      if (providers.has(info.id) && providers.get(info.id)!.provider !== p) return;
      providers.set(info.id, {...info, provider: p});
      for (const fn of providerSubscribers) fn(options());
    } catch { /* Untrusted provider announcements cannot break discovery. */ }
  };
  const discover = () => {
    if (typeof window === 'undefined') return options();
    if (!discovering) { window.addEventListener('eip6963:announceProvider', announce); discovering = true; }
    const w = window as unknown as { ethereum?: InjectedProvider; phantom?: {ethereum?: InjectedProvider} };
    for (const [id, name, p] of [['phantom', 'Phantom', w.phantom?.ethereum], ['injected', 'Browser wallet', legacy ? legacy() : w.ethereum]] as const) {
      if (p && typeof p.request === 'function' && ![...providers.values()].some(v => v.provider === p)) providers.set(id, {id, name, provider:p});
    }
    window.dispatchEvent(new Event('eip6963:requestProvider'));
    for (const fn of providerSubscribers) fn(options());
    return options();
  };
  const attach = () => {
    detach();
    const p = provider();
    const update = () => { if (connected) void session().then(s => {for (const fn of subscribers) fn(s)}).catch(() => {for (const fn of subscribers) fn(null)}); };
    const disconnected = () => { connected = false; for (const fn of subscribers) fn(null); };
    p.on?.('accountsChanged', update); p.on?.('chainChanged', update); p.on?.('disconnect', disconnected);
    detach = () => {p.removeListener?.('accountsChanged', update); p.removeListener?.('chainChanged', update); p.removeListener?.('disconnect', disconnected)};
  };
  return {
    session, provider, discover,
    subscribeProviders: (fn: (options: WalletOption[]) => void) => {
      providerSubscribers.add(fn); fn(discover());
      return () => { providerSubscribers.delete(fn); if (!providerSubscribers.size && discovering && typeof window !== 'undefined') {window.removeEventListener('eip6963:announceProvider', announce); discovering = false;} };
    },
    connect: async (id?: string) => {
      if (connecting) throw new Error('A wallet connection request is already pending.');
      discover();
      const p = id ? providers.get(id)?.provider : legacy ? legacy() : providers.values().next().value?.provider;
      if (!p) throw new Error('No browser wallet found. Install a compatible injected Ethereum wallet.');
      connecting = true;
      try {
        await p.request({method:'eth_requestAccounts'});
        detach(); selected = p; connected = true;
        const value = await session(); attach(); return value;
      } catch (error) { connected = false; detach(); throw error; }
      finally { connecting = false; }
    },
    disconnect: async () => { connected = false; detach(); selected = undefined; },
    switchChain: async (chainId: number) => {
      if (chainId !== networkConfig.chainId) throw new Error('Unsupported target network.');
      const p = selected ?? (legacy ? legacy() : undefined);
      if (!p) throw new Error('Connect a detected wallet before switching networks.');
      try { await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: `0x${chainId.toString(16)}` }] }); }
      catch (error) {
        if (!(error && typeof error === 'object' && 'code' in error && error.code === 4902)) throw error;
        await p.request({ method: 'wallet_addEthereumChain', params: [{ chainId: `0x${chainId.toString(16)}`,
          chainName: networkConfig.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: [networkConfig.rpcUrl],
          ...(networkConfig.explorerUrl ? {blockExplorerUrls:[networkConfig.explorerUrl]} : {}) }] });
        await p.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: `0x${chainId.toString(16)}` }] });
      }
      if (Number(BigInt(await p.request({method:'eth_chainId'}))) !== chainId) throw new Error('Wallet did not switch to the requested network. Select it in your wallet.');
    },
    subscribe: (fn: (value: WalletSession | null) => void) => {
      subscribers.add(fn); if (connected) attach();
      return () => {subscribers.delete(fn); if (!subscribers.size) detach();};
    },
  };
}
const eq = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
export function createTransactions(wallet: ReturnType<typeof createInjectedWallet>, configuration: () => Promise<LiveConfiguration>,
  getProvider: () => InjectedProvider = wallet.provider): TransactionAdapter {
  const publicClient = createPublicClient({ transport: http(networkConfig.rpcUrl), cacheTime: 0 });
  let busy = false;
  return {
    request: async input => {
      if (busy) throw new Error('A wallet submission is already in progress.');
      busy = true;
      try {
        const config = await configuration(), session = await wallet.session(), selectedProvider = getProvider();
        if (session.chainId !== config.chainId || await publicClient.getChainId() !== config.chainId) throw new Error(`Incorrect network. Switch to ${networkConfig.name} before submitting.`);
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
        if (getProvider() !== selectedProvider || !eq(latestSession.address, account) || latestSession.chainId !== config.chainId) throw new Error('Wallet changed. Review this action again.');
        const chain = defineChain({ id: config.chainId, name: networkConfig.name, nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: { default: { http: [networkConfig.rpcUrl] } } });
        const client = createWalletClient({ account, chain, transport: custom(selectedProvider) });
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
