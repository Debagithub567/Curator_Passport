/** Explicit local-chain browser QA. Uses a test EIP-1193 bridge, not a wallet extension.
 * No keys: transaction requests go to Anvil's unlocked disposable accounts.
 * Restores the seed in finally; never run concurrently with demo commands.
 */
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createWalletClient, http, defineChain } from 'viem';
const root = fileURLToPath(new URL('../../', import.meta.url));
const execute = promisify(execFile);
const url = process.env.E2E_BASE_URL ?? 'http://localhost:3001';
const rpcUrl = process.env.CURATOR_RPC_URL ?? 'http://127.0.0.1:8545';
if (!['localhost','127.0.0.1'].includes(new URL(rpcUrl).hostname)) throw new Error('Browser QA requires a disposable loopback Anvil');
const manifest = JSON.parse(await readFile(process.env.CURATOR_MANIFEST_PATH ?? root+'/deployments/local/manifest.json','utf8'));
const rpc = async (method, params=[]) => {
  const r=await (await fetch(rpcUrl,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})).json();
  if(r.error)throw Object.assign(new Error(r.error.message),{code:r.error.code});return r.result;
};
assert.equal(await rpc('eth_chainId'),'0x7a69');
const options={headless:true};
if(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE)options.executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;
const browser=await chromium.launch(options);
const context=await browser.newContext({viewport:{width:1440,height:1000}});
const page=await context.newPage();page.setDefaultTimeout(20000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
const api=async()=>{const r=await page.request.get(url+'/api/passport');assert.equal(r.status(),200);return r.json()};
const result={testProvider:true,extensionsVerified:false,transactions:{},checks:[]};
let restore=false;
const run=async(...args)=>execute('python3',[process.env.CURATOR_DEMO_SCRIPT ?? 'scripts/local_demo.py',...args,'--rpc-url',rpcUrl],{cwd:root});
const close=()=>page.locator('[data-action="close"]').click();
const submit=async(expected='Action confirmed')=>{
 await page.locator('[data-action="tx-pending"]').click();
 await page.getByRole('heading',{name:expected,exact:true}).waitFor();
 const value=await page.locator('.modal .field-value').allTextContents();
 const hash=value.find(v=>/^0x[0-9a-f]{64}$/i.test(v));
 if(hash)assert.equal((await rpc('eth_getTransactionReceipt',[hash])).status,expected==='Action confirmed'?'0x1':'0x0');
 return hash;
};
try{
 const initial=await api();assert.equal(initial.snapshot.activities.length,14);assert.equal(initial.snapshot.summary.asOfBlock,'98');
 const atlas=initial.snapshot.curators.find(c=>c.name==='Atlas Liquidity');const atlasId=atlas.id;
 result.before={atlasOperations:atlas.ops,activityCount:initial.snapshot.activities.length};
 for(const [route,heading] of [['/','Trust the evidence.'],['/curators','Discover curators'],['/curators/'+atlasId,'Atlas Liquidity'],['/compare','Compare curators'],['/positions','My positions'],['/activity','Activity & evidence']]){
  await page.goto(url+route);await page.getByRole('heading',{name:heading,exact:route!=='/'}).first().waitFor();console.log('Rendered',route);
 }
 await page.locator('[data-action="evidence:1"]').first().click();await page.getByText('Token0 caller delta',{exact:true}).waitFor();
 await page.locator('[data-action="evidence-tab:1:Receipt"]').click();await page.getByText('Receipt block hash',{exact:true}).waitFor();await close();
 await page.goto(url+'/curators/'+atlasId);
 for(const tab of ['Wallets','Positions','Activity','Overview'])await page.locator(`[data-action="profile-tab:${tab}"]`).last().click();
 await page.goto(url+'/curators');await page.getByRole('searchbox',{name:'Search curators'}).fill('Meridian');await page.waitForFunction(()=>document.querySelectorAll('.curator-card').length===1);
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'Open navigation'}).click();await page.locator('.mobile-nav-panel').waitFor();
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.goto(url+'/');await page.locator('h1').waitFor();assert.equal(await page.locator('.announcement').count(),0);assert.equal(await page.locator('.nav-line').evaluate(e=>e.getBoundingClientRect().top),0);
 await page.setViewportSize({width:1440,height:1000});
 // No injected wallet: actual missing-wallet feedback, without fixture connection.
 await page.goto(url+'/positions');await page.locator('[data-action="connect"]').first().click();
 await page.getByRole('status').filter({hasText:'No compatible Ethereum wallet detected'}).waitFor();
 assert.equal(await page.locator('.wallet-choice').count(),0);await close();
 // Test-only bridge: reads real account state and submits real unlocked Anvil transactions.
 await page.exposeBinding('__anvilRequest',async(_source,request)=>rpc(request.method,request.params??[]));
 await page.addInitScript(({address,other})=>{
  const listeners={};const controls={address,other,chain:'0x7a69',rejectNext:false,revertNext:false};
  const emit=(name)=>{for(const f of listeners[name]??[])f()};
  window.ethereum={request:async r=>{
   if(r.method==='eth_requestAccounts'||r.method==='eth_accounts')return controls.address?[controls.address]:[];
   if(r.method==='eth_chainId')return controls.chain;
   if(r.method==='wallet_switchEthereumChain'){controls.chain=r.params[0].chainId;emit('chainChanged');return null;}
   if(r.method==='wallet_addEthereumChain')return null;
   if(r.method==='eth_sendTransaction'){
    if(controls.rejectNext){controls.rejectNext=false;throw {code:4001,message:'User rejected the request'};}
    if(controls.revertNext){controls.revertNext=false;r={...r,params:[{...r.params[0],data:'0xdeadbeef',gas:'0x300000'}]};}
   }
   return window.__anvilRequest(r);
  },on:(name,fn)=>{(listeners[name]??=[]).push(fn)},removeListener:(name,fn)=>{listeners[name]=(listeners[name]??[]).filter(f=>f!==fn)}};
  window.__walletTest={controls,account:value=>{controls.address=value;emit('accountsChanged')},network:value=>{controls.chain=value;emit('chainChanged')}};
 },{address:manifest.roles.alice,other:manifest.roles.bob});
 await page.reload();await page.getByRole('heading',{name:'My positions',exact:true}).waitFor();
 await page.locator('[data-action="connect"]').first().click();await page.locator('[data-action="wallet-alice"]').click();
 await page.locator('[data-action="enroll:3"]').waitFor();
 await page.evaluate(()=>window.__walletTest.network('0x1'));await page.getByRole('heading',{name:'Switch to local Ethereum'}).first().waitFor();
 await page.locator('[data-action="reset-state"]').click();await page.locator('[data-action="enroll:3"]').waitFor();
 await page.evaluate(()=>window.__walletTest.account(window.__walletTest.controls.other));await page.getByRole('heading',{name:'No owned supported positions'}).waitFor();
 await page.evaluate(address=>window.__walletTest.account(address),manifest.roles.alice);await page.locator('[data-action="enroll:3"]').waitFor();
 result.checks.push('account-changes','wrong-network','network-switch');
 restore=true;
 const enroll=async()=>{
  await page.locator('[data-action="enroll:3"]').click();await page.locator('#enroll-curator').selectOption(atlasId);
  await page.locator('[data-action="enroll-review:3"]').click();await page.locator('#enroll-check').check();await page.locator('[data-action="enroll-confirm:3"]').click();
 };
 await enroll();await page.evaluate(()=>{window.__walletTest.controls.rejectNext=true});await submit('Request rejected');
 assert.equal((await api()).snapshot.positions.find(p=>p.id==='3').curator,null);await page.locator('[data-action="tx-done"]').click();
 await enroll();result.transactions.enroll=await submit();await page.locator('[data-action="tx-done"]').click();
 assert.equal((await api()).snapshot.positions.find(p=>p.id==='3').approved,false);
 await page.locator('[data-action="approve:3"]').click();assert.equal((await page.locator('#approval-wallet').inputValue()).toLowerCase(),manifest.activeAtlasManager.toLowerCase());
 await page.locator('#approval-check').check();await page.locator('[data-action="approve-confirm:3"]').click();result.transactions.approve=await submit();await page.locator('[data-action="tx-done"]').click();
 const addition=await run('add','--curator','atlas','--token-id','3');
 result.transactions.add=addition.stdout.match(/0x[0-9a-f]{64}/)[0];
 const updated=await api(),record=updated.snapshot.activities.find(a=>a.hash===result.transactions.add);
 assert.ok(record);assert.equal(record.classification,'CURATOR');assert.equal(record.tokenId,'3');assert.equal(record.liquidityDelta,'10000000000000000');
 const after=updated.snapshot.curators.find(c=>c.id===atlasId);assert.equal(after.ops,atlas.ops+1);result.after={atlasOperations:after.ops,activityCount:updated.snapshot.activities.length};result.event=record;
 await page.locator('[data-nav="/activity"]').first().click();await page.getByRole('button',{name:'Refresh data'}).click();
 await page.locator('#position-search').fill('3');await page.getByRole('searchbox',{name:'Search transaction hash'}).fill(record.hash);
 await page.locator(`[data-action="evidence:${record.id}"]`).first().click();await page.getByText("Token0 caller delta",{exact:true}).waitFor();assert.equal(await page.locator('.evidence-field').count(),15);
 const rawFields=await page.locator('.field-value').allTextContents();assert.ok(rawFields.includes(record.rawAmount0+' raw units · '+record.token0Symbol));assert.ok(rawFields.includes(record.positionKey));
 await page.locator(`[data-action="evidence-tab:${record.id}:Receipt"]`).click();const evidence=await (await page.request.get(url+'/api/passport?receipt='+record.hash)).json();
 assert.equal(evidence.status,'success');result.receipt=evidence;await page.getByText(evidence.blockHash,{exact:true}).waitFor();await close();
 result.transactions.remove=(await run('remove','--curator','atlas','--token-id','3')).stdout.match(/0x[0-9a-f]{64}/)[0];
 await page.locator('[data-nav="/positions"]').first().click();await page.getByRole('button',{name:'Refresh data'}).click();
 await page.locator('[data-action="position:3"]').first().click();await page.locator('[data-action="unenroll:3"]').click();await page.locator('[data-action="destructive-confirm:3:unenroll"]').click();result.transactions.unenroll=await submit();await page.locator('[data-action="tx-done"]').click();
 const unenrolled=(await api()).snapshot.positions.find(p=>p.id==='3');assert.equal(unenrolled.curator,null);assert.equal(unenrolled.approved,true);
 const revoke=async()=>{await page.locator('[data-action="position:3"]').first().click();await page.locator('[data-action="revoke:3"]').click();await page.locator('[data-action="destructive-confirm:3:revoke"]').click();};
 await revoke();await page.evaluate(()=>{window.__walletTest.controls.revertNext=true});result.transactions.reverted=await submit('Transaction reverted');assert.equal((await api()).snapshot.positions.find(p=>p.id==='3').approved,true);await page.locator('[data-action="tx-done"]').click();
 await revoke();result.transactions.removeApproval=await submit();await page.locator('[data-action="tx-done"]').click();assert.equal((await api()).snapshot.positions.find(p=>p.id==='3').approved,false);
 // Additional broad permission is created by the local QA fixture, then removed only through explicit UI confirmation.
 const chain=defineChain({id:31337,name:'Anvil',nativeCurrency:{name:'Ether',symbol:'ETH',decimals:18},rpcUrls:{default:{http:[rpcUrl]}}});
 const client=createWalletClient({chain,account:manifest.roles.alice,transport:http(rpcUrl)});
 const grant=await client.writeContract({address:initial.config.contracts.positionManager,abi:initial.config.abis.positionManager,functionName:'setApprovalForAll',args:[manifest.activeAtlasManager,true]});
 assert.equal((await rpc('eth_getTransactionReceipt',[grant])).status,'0x1');await page.getByRole('button',{name:'Refresh data'}).click();await page.locator('[data-action="position:3"]').first().click();
 await page.locator('[data-action^="remove-operator:3:"]').click();await page.locator('[data-action="destructive-confirm:3:broad"]').click();assert.equal(await page.locator('#broad-check').count(),1);
 await page.locator('#broad-check').check();await page.locator('[data-action="destructive-confirm:3:broad"]').click();result.transactions.removeBroadApproval=await submit();await page.locator('[data-action="tx-done"]').click();assert.equal((await api()).snapshot.positions.find(p=>p.id==='3').approved,false);
 for(const command of ['reject','rotate','exit']){await run(command);result.checks.push(command);}
 result.checks.push('all-six-routes','profile-tabs','search','mobile-navigation','announcement-removal','missing-wallet','wallet-rejection','enrollment','separate-approval','live-add','live-remove','receipt-15-fields','unenrollment-keeps-approval','mined-revert','approval-removal','explicit-broad-revocation');
 // Application refresh failure has no fixture fallback.
 await page.route('**/api/passport',r=>r.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'QA RPC unavailable'})}));
 await page.getByRole('button',{name:'Refresh data'}).click();await page.getByRole('heading',{name:'Live data unavailable'}).waitFor();assert.equal(await page.locator('.curator-card').count(),0);await page.unroute('**/api/passport');
 // A deliberately failed fetch is an expected network diagnostic, not a React/runtime error.
 const unexpected=errors.filter(e=>!e.includes('503')&&!e.includes('Failed to load resource'));
 assert.deepEqual(unexpected,[]);console.log('All browser transaction checks passed',JSON.stringify(result.transactions));
} finally {
 if(restore){await run('recreate');const clean=await api();assert.equal(clean.snapshot.activities.length,14);assert.equal(clean.snapshot.positions.find(p=>p.id==='3').curator,null);result.restoredBlock=clean.snapshot.summary.asOfBlock;}
 await writeFile(process.env.E2E_REPORT_PATH ?? root+'/deployments/local/l6-verification.json',JSON.stringify(result,null,2)+'\n');
 await browser.close();
}
