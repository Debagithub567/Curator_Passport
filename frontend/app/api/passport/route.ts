import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { isHash } from 'viem';
import { createLocalDataLayer, deploymentSettings } from '../../../../data/node';
import { toJson } from '../../../../data/transforms';
import { projectSnapshot } from '@/lib/server/project';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

// Coalesce concurrent snapshots only. No previous successful value survives a
// failed refresh, and no filesystem or database is used as a runtime cache.
let pending: Promise<unknown> | undefined;
function manifestPath(network: string) {
  if (process.env.CURATOR_MANIFEST_PATH) return resolve(process.env.CURATOR_MANIFEST_PATH);
  const relative = `deployments/${network}/manifest.json`;
  const candidates = [resolve(process.cwd(), '..', relative), resolve(process.cwd(), relative)];
  return candidates.find(existsSync) ?? candidates[0];
}
async function reader() {
  const settings = deploymentSettings();
  const layer = await createLocalDataLayer({ ...settings, manifestPath: manifestPath(settings.network) });
  if (layer.config.network.chainId !== settings.chainId) throw new Error('Configured manifest belongs to another network');
  return layer;
}
async function snapshot() {
  const layer = await reader();
  const value = await layer.refresh();
  return toJson({ snapshot: projectSnapshot(value, layer.config),
    read: { cached: false, observedAt: new Date().toISOString(), block: value.blockNumber },
    config: { chainId: layer.config.network.chainId, contracts: layer.config.contracts,
      abis: { passport: layer.config.abis.passport, positionManager: layer.config.abis.positionManager },
      pool: layer.config.pool, anchor: layer.config.anchor } });
}
export async function GET(request: Request) {
  try {
    const hash = new URL(request.url).searchParams.get('receipt');
    if (hash) {
      if (!isHash(hash)) return Response.json({ error: 'Invalid transaction hash' }, { status: 400 });
      const layer = await reader();
      return Response.json(toJson(await layer.getTransactionEvidence(hash)), { headers: { 'Cache-Control': 'no-store' } });
    }
    pending ??= snapshot().finally(() => { pending = undefined; });
    return Response.json(await pending, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    // RPC library errors can contain an authenticated endpoint. Never return them.
    return Response.json({ error: 'Live data unavailable. Check the server deployment configuration and RPC connection, then retry. No fixture data was substituted.' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
