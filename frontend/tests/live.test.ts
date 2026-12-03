import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveAdapters, fetchLive } from '../lib/adapters/live';
import { createInjectedWallet, injected, type InjectedProvider } from '../lib/adapters/wallet';
import { networkConfig } from '../lib/config';

function provider() {
  let address = '0x0000000000000000000000000000000000000001', chain = '0x7a69', unknown = false;
  const listeners = new Map<string, (...args: unknown[]) => void>();
  const calls: string[] = [];
  const p = { request: async ({method}: {method:string}) => {
    calls.push(method);
    if (method === 'eth_requestAccounts' || method === 'eth_accounts') return address ? [address] : [];
    if (method === 'eth_chainId') return chain;
    if (method === 'wallet_switchEthereumChain') { if (unknown) {unknown=false;throw Object.assign(new Error('Unknown chain'),{code:4902})} chain=`0x${networkConfig.chainId.toString(16)}`; }
  }, on: (event:string, fn:(...args:unknown[])=>void) => listeners.set(event,fn), removeListener:(event:string)=>listeners.delete(event) } as unknown as InjectedProvider;
  return { p, calls, listeners, account: (value:string)=>{address=value;listeners.get('accountsChanged')?.();}, network:(value:string)=>{chain=value;listeners.get('chainChanged')?.();}, unknown:()=>{unknown=true;} };
}
test('live fetch fails closed on RPC errors and never supplies fixtures', async t => {
  t.mock.method(globalThis, 'fetch', async()=>Response.json({error:'RPC unavailable'},{status:503}));
  await assert.rejects(fetchLive(), /RPC unavailable/);
  await assert.rejects(createLiveAdapters().reads.refresh(), /RPC unavailable/);
});
test('actual application adapter selects live reads independently of fixture configuration', () => {
  assert.equal(createLiveAdapters().reads.mode,'live');
});
test('mismatched server/browser chain configuration fails closed', async t => {
  t.mock.method(globalThis, 'fetch', async()=>Response.json({snapshot:{},config:{chainId:networkConfig.chainId===31337?11155111:31337}}));
  await assert.rejects(createLiveAdapters().reads.refresh(),/network configuration do not match/);
});
test('injected wallet discovers actual account and tracks account/network changes', async () => {
  const p=provider(), wallet=createInjectedWallet(()=>p.p);
  await assert.rejects(wallet.session(),/Connect your wallet/);
  const session=await wallet.connect(); assert.equal(session.chainId,31337); assert.equal(session.illustrative,false);
  let next: unknown; const stop=wallet.subscribe(s=>{next=s});
  p.network('0x1'); await new Promise(r=>setImmediate(r)); assert.equal((next as {chainId:number}).chainId,1);
  p.account(''); await new Promise(r=>setImmediate(r)); assert.equal(next,null);
  stop(); assert.equal(p.listeners.size,0);
  await wallet.disconnect(); await assert.rejects(wallet.session(),/Connect your wallet/);
});
test('unknown local network is added then switched and wallet rejections propagate', async () => {
  const p=provider(), wallet=createInjectedWallet(()=>p.p);p.unknown();await wallet.switchChain(networkConfig.chainId);
  assert.deepEqual(p.calls,['wallet_switchEthereumChain','wallet_addEthereumChain','wallet_switchEthereumChain','eth_chainId']);
  const rejected=Object.assign(new Error('User rejected'),{code:4001});
  const w=createInjectedWallet(()=>({request:async()=>{throw rejected}} as unknown as InjectedProvider));
  await assert.rejects(w.connect(),e=>(e as {code:number}).code===4001);
});
test('missing injected wallet produces actionable error',()=>{assert.throws(()=>injected(),/No browser wallet/)});
test('duplicate transaction submissions are rejected while the first request is validating', async () => {
  const { createTransactions } = await import('../lib/adapters/wallet');
  const p=provider(), wallet=createInjectedWallet(()=>p.p);await wallet.connect();
  let release: (value: never)=>void = ()=>{};
  const configuration = new Promise<never>(resolve=>{release=resolve});
  const adapter=createTransactions(wallet,()=>configuration,()=>p.p);
  const first=adapter.request({kind:'unenroll',tokenId:3n});
  await assert.rejects(adapter.request({kind:'unenroll',tokenId:3n}),/already in progress/);
  release(undefined as never);await assert.rejects(first);
});
