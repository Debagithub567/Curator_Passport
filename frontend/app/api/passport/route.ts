import { resolve } from 'node:path';
import { isHash } from 'viem';
import { createLocalDataLayer } from '../../../../data/node';
import { toJson } from '../../../../data/transforms';
import { projectSnapshot } from '@/lib/server/project';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    const reader = await createLocalDataLayer({ manifestPath: process.env.CURATOR_MANIFEST_PATH ?? resolve(process.cwd(), '../deployments/local/manifest.json') });
    const hash = new URL(request.url).searchParams.get('receipt');
    if (hash) {
      if (!isHash(hash)) return Response.json({ error: 'Invalid transaction hash' }, { status: 400 });
      return Response.json(toJson(await reader.getTransactionEvidence(hash)), { headers: { 'Cache-Control': 'no-store' } });
    }
    const snapshot = await reader.refresh();
    return Response.json(toJson({ snapshot: projectSnapshot(snapshot, reader.config),
      config: { chainId: reader.config.network.chainId, contracts: reader.config.contracts,
        abis: { passport: reader.config.abis.passport, positionManager: reader.config.abis.positionManager },
        pool: reader.config.pool, anchor: reader.config.anchor } }), { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Live RPC read failed';
    return Response.json({ error: message.includes('ENOENT') ? 'Deployment manifest or ABI files missing. Run the local deploy workflow.' : message },
      { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
