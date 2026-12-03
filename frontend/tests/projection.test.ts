import test from 'node:test';
import assert from 'node:assert/strict';
import { zeroAddress, zeroHash } from 'viem';
import { projectSnapshot } from '../lib/server/project';
import { toJson } from '../../data/transforms';
import type { DeploymentConfiguration, Snapshot } from '../../data/models';

test('frontend projection and API serialization preserve all raw Hook integers and classifications',()=>{
 const token0='0x1111111111111111111111111111111111111111',token1='0x2222222222222222222222222222222222222222';
 const config: DeploymentConfiguration = {
  schemaVersion:1,sourceCommit:'test',network:{chainId:31337,name:'Test',rpcUrl:'http://127.0.0.1:8545',genesisHash:zeroHash,localOnly:true},
  deploymentBlock:1n,contracts:{hook:zeroAddress,passport:zeroAddress,positionManager:zeroAddress,poolManager:zeroAddress,permit2:zeroAddress},
  roles:{},pool:{poolId:zeroHash,key:{currency0:token0,currency1:token1,fee:3000,tickSpacing:60,hooks:zeroAddress}},
  tokens:[{address:token0,symbol:'A',name:'Token A',decimals:18},{address:token1,symbol:'B',name:'Token B',decimals:6}],
  curators:[],anchor:{hash:zeroHash,blockHash:zeroHash},abis:{passport:[],positionManager:[],poolManager:[],hook:[],permit2:[],testToken:[]},
 };
 const event={eventId:'31337:test:1',transactionHash:zeroHash,blockNumber:2n**60n,blockHash:zeroHash,transactionIndex:0,logIndex:1,timestamp:1n,curatorId:zeroHash,positionKey:zeroHash,tokenId:2n**200n,operator:zeroAddress,activityType:0 as const,liquidityDelta:2n**120n,tickLower:-120,tickUpper:120,enrollmentVersion:2n**63n,poolId:zeroHash,amount0:-1000000000000000001n,amount1:123456789012345678901234567890n,feesAccrued0:1n,feesAccrued1:2n,attributionType:1 as const};
 const snapshot:Snapshot={chainId:31337,blockNumber:2n**60n,blockHash:zeroHash,events:[],activity:[event],curators:[],positions:[],summary:{chainId:31337,asOfBlock:2n**60n,curatorCount:0,verifiedCuratorCount:0,activityCount:1,classifications:{CURATOR:0,LP:1,UNATTRIBUTABLE:0},livePositionCount:0,burnedPositionCount:0}};
 const projected=projectSnapshot(snapshot,config),record=projected.activities[0]!;
 assert.equal(record.classification,'LP');assert.equal(record.curator,null);
 assert.equal(record.tokenId,(2n**200n).toString());assert.equal(record.rawAmount0,'-1000000000000000001');
 assert.equal(record.delta0,'-1.000000000000000001');assert.equal(record.delta1,'123456789012345678901234.56789');
 assert.equal(record.rawAmount1,event.amount1.toString());assert.equal(record.enrollmentVersion,event.enrollmentVersion.toString());
 assert.equal(record.block,event.blockNumber.toString());
 const json=JSON.parse(JSON.stringify(toJson(projected)));
 assert.equal(json.summary.asOfBlock,(2n**60n).toString());
 assert.equal(json.activities[0].liquidityDelta,(2n**120n).toString());
});
