import test from 'node:test';
import assert from 'node:assert/strict';
import { createInjectedWallet, safeWalletInfo, type InjectedProvider } from '../lib/adapters/wallet';

test('provider metadata rejects invalid IDs and active/external icons', () => {
  assert.equal(safeWalletInfo({uuid:'x:y',name:'Bad'}),null);
  assert.equal(safeWalletInfo({uuid:'x',name:' '}),null);
  for (const icon of ['javascript:alert(1)', 'https://tracker.test/icon.png', 'data:image/svg+xml,<svg onload="alert(1)"/>'])
    assert.equal(safeWalletInfo({uuid:'valid',name:'Wallet',icon})?.icon,undefined);
  assert.equal(safeWalletInfo({uuid:'a',name:'MetaMask',icon:'data:image/png;base64,AAAA'})?.icon,'data:image/png;base64,AAAA');
  const svg='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>');
  assert.equal(safeWalletInfo({uuid:'a',name:'Phantom',icon:svg})?.icon,svg);
});

test('EIP-6963 selection binds requests and listeners to one provider and deduplicates fallback', async t => {
  const old = Object.getOwnPropertyDescriptor(globalThis,'window');
  const target = new EventTarget();
  const make = (account:string) => {
    const calls:string[]=[]; const listeners = new Map<string, (...args:unknown[])=>void>();
    const p = {request:async({method}:{method:string})=>{
      calls.push(method);
      if(method==='eth_accounts'||method==='eth_requestAccounts')return [account];
      if(method==='eth_chainId')return '0x7a69';
    },on:(event:string,fn:(...args:unknown[])=>void)=>listeners.set(event,fn),removeListener:(event:string)=>listeners.delete(event)} as unknown as InjectedProvider;
    return {p,calls,listeners};
  };
  const phantom=make('0x0000000000000000000000000000000000000001');
  const metamask=make('0x0000000000000000000000000000000000000002');
  Object.assign(target,{ethereum:phantom.p,phantom:{ethereum:phantom.p}});
  Object.defineProperty(globalThis,'window',{value:target,configurable:true});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'window',old);else Reflect.deleteProperty(globalThis,'window')});
  target.addEventListener('eip6963:requestProvider',()=>{
    for(const [uuid,name,p] of [['phantom-uuid','Phantom',phantom.p],['metamask-uuid','MetaMask',metamask.p]] as const)
      target.dispatchEvent(new CustomEvent('eip6963:announceProvider',{detail:{info:{uuid,name,rdns:'org.wallet'},provider:p}}));
  });
  const wallet=createInjectedWallet();
  let listed=0; const stopDiscovery=wallet.subscribeProviders(p=>{listed=p.length});
  assert.equal(listed,2); assert.equal(wallet.discover().length,2);
  assert.equal((await wallet.connect('metamask-uuid')).address,'0x0000000000000000000000000000000000000002');
  assert.equal(phantom.calls.length,0);
  let updates=0;const stop=wallet.subscribe(()=>{updates++});
  await wallet.connect('phantom-uuid');
  assert.equal(metamask.listeners.size,0);
  phantom.listeners.get('accountsChanged')?.();await new Promise(r=>setImmediate(r));assert.equal(updates,1);
  assert.equal(wallet.provider(),phantom.p);
  await wallet.disconnect();assert.equal(phantom.listeners.size,0);
  await assert.rejects(wallet.session(),/Connect/);
  stop();stopDiscovery();
});
