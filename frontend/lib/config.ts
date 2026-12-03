const chainId = Number(process.env.NEXT_PUBLIC_CHAIN_ID ?? 31337);
if (![31337, 11155111].includes(chainId)) throw new Error('Unsupported application chain');
export const networkConfig = {
  chainId,
  name: process.env.NEXT_PUBLIC_NETWORK_NAME ?? (chainId === 11155111 ? 'Ethereum Sepolia' : 'Local Ethereum'),
  rpcUrl: process.env.NEXT_PUBLIC_RPC_URL ?? (chainId === 11155111 ? 'https://ethereum-sepolia-rpc.publicnode.com' : 'http://127.0.0.1:8545'),
  explorerUrl: chainId === 11155111 ? 'https://sepolia.etherscan.io' : null,
} as const;
export function explorerLink(kind: 'tx' | 'address', value: string) {
  if (!networkConfig.explorerUrl) return null;
  if (!(kind === 'tx' ? /^0x[0-9a-f]{64}$/i : /^0x[0-9a-f]{40}$/i).test(value)) return null;
  return `${networkConfig.explorerUrl}/${kind}/${value}`;
}
export const dataMode = 'live';
