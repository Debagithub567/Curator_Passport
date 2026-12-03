/** Check actual Node route tracing and deployment ABI integrity after a build. */
import {readFile,access} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
const app=process.cwd();
const tracePath=path.join(app,'.next/server/app/api/passport/route.js.nft.json');
const trace=JSON.parse(await readFile(tracePath,'utf8'));
const files=trace.files.map(file=>path.resolve(path.dirname(tracePath),file));
const manifestFile=path.resolve(app,process.env.CURATOR_MANIFEST_PATH ?? '../deployments/sepolia/manifest.json');
const manifest=JSON.parse(await readFile(manifestFile,'utf8'));
if(manifest.network.chainId!==11155111)throw new Error('Packaging check requires a Sepolia manifest (public or explicitly isolated test artifacts).');
if ((manifest.simulation || manifest.network.localOnly) && process.env.CURATOR_ALLOW_SIMULATION !== '1') throw new Error('Isolated simulation artifacts cannot be published as a public deployment.');
for(const file of [manifestFile,...Object.values(manifest.abiPaths).map(p=>path.resolve(path.dirname(manifestFile),p))]) {
  await access(file);
  if(!files.includes(file))throw new Error('Deployment asset missing from route trace: '+path.basename(file));
}
for(const [name,relative]of Object.entries(manifest.abiPaths)) {
 const bytes=await readFile(path.resolve(path.dirname(manifestFile),relative));
 if(createHash('sha256').update(bytes).digest('hex')!==manifest.abiSha256[name])throw new Error('ABI integrity mismatch: '+name);
}
const serverRpc=process.env.SEPOLIA_RPC_URL;
if(serverRpc) {
 const {readdir}=await import('node:fs/promises');
 async function scan(dir){for(const entry of await readdir(dir,{withFileTypes:true})) {
  const file=path.join(dir,entry.name);if(entry.isDirectory())await scan(file);
  else if(/\.(js|json|html)$/.test(file)&& (await readFile(file,'utf8')).includes(serverRpc))throw new Error('Server RPC endpoint leaked into public assets');
 }}
 await scan(path.join(app,'.next/static'));
}
console.log('PASS: API trace includes manifest and every integrity-checked ABI; server credential absent from client assets.');
