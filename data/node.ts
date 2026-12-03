// Node/Next.js server entrypoint. The reader itself has no filesystem dependency.
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { isAddress, isHash, type Abi } from 'viem';
import type { DeploymentConfiguration } from './models.js';
import { PassportDataLayer } from './reader.js';

type ManifestFile = Omit<DeploymentConfiguration, 'deploymentBlock' | 'anchor' | 'abis'> & {
  deploymentBlock: number; abiPaths: Record<keyof DeploymentConfiguration['abis'], string>;
  abiSha256: Record<keyof DeploymentConfiguration['abis'], string>;
  transactions: { hash: `0x${string}`; blockHash: `0x${string}` }[];
  positions?: Record<string, { tokenId: string }>;
};
export async function loadDeployment(
  manifestPath = process.env.CURATOR_MANIFEST_PATH ?? 'deployments/local/manifest.json',
  rpcUrl = process.env.CURATOR_RPC_URL,
): Promise<DeploymentConfiguration> {
  const file = resolve(manifestPath);
  const m = JSON.parse(await readFile(file, 'utf8')) as ManifestFile;
  if (process.env.VERCEL && m.network?.chainId === 11155111 && m.network.localOnly) {
    throw new Error('A public deployment manifest is required on Vercel');
  }
  if (m.schemaVersion !== 1 || !Number.isSafeInteger(m.network?.chainId) || m.network.chainId <= 0 ||
    !Number.isSafeInteger(m.deploymentBlock) || m.deploymentBlock < 0 || !m.transactions?.[0]) throw new Error('Invalid deployment manifest');
  for (const name of ['passport', 'hook', 'positionManager', 'poolManager', 'permit2'] as const) {
    if (!isAddress(m.contracts?.[name])) throw new Error(`Missing deployment address: ${name}`);
  }
  for (const token of m.tokens) {
    if (!isAddress(token.address) || !Number.isInteger(token.decimals) || token.decimals < 0 || token.decimals > 255) throw new Error('Invalid token metadata');
  }
  if (!isHash(m.pool?.poolId) || !isAddress(m.pool.key.currency0) || !isAddress(m.pool.key.currency1) ||
    !isHash(m.transactions[0].hash) || !isHash(m.transactions[0].blockHash)) throw new Error('Invalid pool/receipt anchor');
  const endpoint = rpcUrl ?? m.network.rpcUrl;
  const parsed = new URL(endpoint);
  if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('Expected HTTP RPC URL');
  const abis = {} as DeploymentConfiguration['abis'];
  for (const name of ['passport', 'hook', 'positionManager', 'poolManager', 'permit2', 'testToken'] as const) {
    const abiFile = resolve(dirname(file), m.abiPaths[name]);
    if (!abiFile.startsWith(dirname(file) + sep)) throw new Error('ABI path must be within the deployment directory');
    const bytes = await readFile(abiFile);
    if (createHash('sha256').update(bytes).digest('hex') !== m.abiSha256[name]) throw new Error(`ABI hash mismatch: ${name}`);
    const abi: unknown = JSON.parse(bytes.toString('utf8'));
    if (!Array.isArray(abi)) throw new Error(`Invalid ABI: ${name}`);
    abis[name] = abi as Abi;
  }
  return { schemaVersion: 1, sourceCommit: m.sourceCommit, network: { ...m.network, rpcUrl: endpoint },
    trackedTokenIds: Object.values(m.positions ?? {}).map(p => {
      if (!/^[1-9][0-9]*$/.test(String(p.tokenId))) throw new Error('Invalid tracked NFT ID');
      return BigInt(p.tokenId);
    }),
    deploymentBlock: BigInt(m.deploymentBlock), contracts: m.contracts, roles: m.roles, tokens: m.tokens,
    pool: m.pool, curators: m.curators,
    anchor: { hash: m.transactions[0].hash, blockHash: m.transactions[0].blockHash }, abis };
}
export async function createLocalDataLayer(options: { manifestPath?: string; rpcUrl?: string; logBatchSize?: bigint } = {}) {
  return new PassportDataLayer(await loadDeployment(options.manifestPath, options.rpcUrl), options.logBatchSize);
}

/** Explicit server selection; local remains the development default. */
export function deploymentSettings() {
  const network = process.env.CURATOR_NETWORK ?? (process.env.VERCEL ? 'sepolia' : 'local');
  if (!['local', 'sepolia'].includes(network)) throw new Error('Unsupported CURATOR_NETWORK');
  const rpcUrl = process.env.CURATOR_RPC_URL ?? (network === 'sepolia' ? process.env.SEPOLIA_RPC_URL : undefined);
  if (network === 'sepolia' && !rpcUrl) throw new Error('Configure server-only SEPOLIA_RPC_URL');
  const batch = Number(process.env.CURATOR_LOG_BATCH_SIZE ?? '1000');
  if (!Number.isSafeInteger(batch) || batch < 1 || batch > 10000) throw new Error('Invalid log batch size');
  return { network, chainId: network === 'sepolia' ? 11155111 : 31337, rpcUrl, logBatchSize: BigInt(batch) };
}
