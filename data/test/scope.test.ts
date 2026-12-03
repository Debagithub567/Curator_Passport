import test from 'node:test';
import assert from 'node:assert/strict';
import { PassportDataLayer } from '../reader.js';
import type { DeploymentConfiguration } from '../models.js';
import { keccak256, toHex, zeroAddress, zeroHash, type Address } from 'viem';

const addr=(n:number)=>`0x${n.toString(16).padStart(40,'0')}` as Address;
const config: DeploymentConfiguration = {schemaVersion:1,sourceCommit:'test',network:{chainId:11155111,name:'Sepolia',rpcUrl:'http://127.0.0.1:1',localOnly:false},deploymentBlock:10n,
  contracts:{passport:addr(1),hook:addr(2),positionManager:addr(3),poolManager:addr(4),permit2:addr(5)},roles:{},tokens:[],
  pool:{key:{currency0:addr(6),currency1:addr(7),fee:3000,tickSpacing:60,hooks:addr(2)},poolId:zeroHash},curators:[],
  anchor:{hash:zeroHash,blockHash:zeroHash},abis:{passport:[],hook:[],positionManager:[],poolManager:[],permit2:[],testToken:[]}};

test('shared PositionManager queries always carry indexed project NFT filters',async t=>{
  const reader=new PassportDataLayer({...config,trackedTokenIds:[987654321n]},17n);
  t.mock.method(reader.client,'getChainId',async()=>11155111);
  t.mock.method(reader.client,'getTransactionReceipt',async()=>({blockHash:zeroHash,status:'success'}));
  t.mock.method(reader.client,'getBlock',async()=>({number:25n,hash:zeroHash}));
  const seen:Record<string,unknown>[]=[];
  t.mock.method(reader.client,'getLogs',async (input:Record<string,unknown>)=>{seen.push(input);return []});
  const snapshot=await reader.refresh();
  assert.equal(snapshot.positions.length,0);
  const shared=seen.filter(q=>q.address===config.contracts.positionManager);
  assert.equal(shared.length,2);
  for(const query of shared){assert.deepEqual(query.args,{id:[987654321n]});assert.ok(query.event);assert.equal(query.fromBlock,10n);assert.equal(query.toBlock,25n)}
  assert.ok(seen.every(q=>q.address===config.contracts.positionManager || JSON.stringify(q.address)===JSON.stringify([config.contracts.passport,config.contracts.hook])));
});

test('bounded log limits split ranges and retain project filters',async t=>{
  const reader=new PassportDataLayer(config,17n);
  t.mock.method(reader.client,'getChainId',async()=>11155111);
  t.mock.method(reader.client,'getTransactionReceipt',async()=>({blockHash:zeroHash,status:'success'}));
  t.mock.method(reader.client,'getBlock',async()=>({number:25n,hash:zeroHash}));
  let rejected=0;const complete:[bigint,bigint][]=[];
  t.mock.method(reader.client,'getLogs',async(input:{fromBlock:bigint;toBlock:bigint;address:Address[]})=>{
    assert.deepEqual(input.address,[config.contracts.passport,config.contracts.hook]);
    if(input.toBlock-input.fromBlock>3n){rejected++;throw new Error('RPC block range limit')}
    complete.push([input.fromBlock,input.toBlock]);return [];
  });
  await reader.refresh();assert.ok(rejected>0);
  assert.deepEqual(complete,[[10n,13n],[14n,17n],[18n,21n],[22n,25n]]);
});

test('nested provider range errors split indexed NFT queries without widening scope',async t=>{
  const reader=new PassportDataLayer({...config,trackedTokenIds:[42895n]},17n);
  t.mock.method(reader.client,'getChainId',async()=>11155111);
  t.mock.method(reader.client,'getTransactionReceipt',async()=>({blockHash:zeroHash,status:'success'}));
  t.mock.method(reader.client,'getBlock',async()=>({number:25n,hash:zeroHash}));
  let completed=0;
  t.mock.method(reader.client,'getLogs',async(input:Record<string,unknown>&{fromBlock:bigint;toBlock:bigint})=>{
    if(input.address===config.contracts.positionManager) assert.deepEqual(input.args,{id:[42895n]});
    else assert.deepEqual(input.address,[config.contracts.passport,config.contracts.hook]);
    if(input.toBlock-input.fromBlock>3n) throw new Error('Invalid RPC parameters',{
      cause:new Error('RPC request failed',{cause:new Error('Block range limit exceeded')})});
    completed++;return [];
  });
  await reader.refresh();assert.equal(completed,12);
});
