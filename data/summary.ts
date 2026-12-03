import { createLocalDataLayer } from './node.js';
import { toJson } from './transforms.js';

const data = await createLocalDataLayer();
await data.refresh();
console.log(JSON.stringify(toJson({ protocol: await data.getProtocolSummary(),
  curators: (await data.getCurators()).map(p => ({ curatorId: p.curatorId, name: p.presentation.name, metrics: p.metrics })) }), null, 2));
