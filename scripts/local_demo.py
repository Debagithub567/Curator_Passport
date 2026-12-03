#!/usr/bin/env python3
"""Local-only Anvil deployment and real-transaction demo; Python stdlib + Foundry."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'deployments' / 'local'
MANIFEST = OUTPUT / 'manifest.json'
ZERO = '0x' + '00' * 20
PERMIT2 = '0x000000000022d473030f116ddee9f6b43ac78ba3'
FACTORY = '0x4e59b44847b379578588920ca78fbf26c0b4956c'
LIQUIDITY = 10**18
MAX128 = 2**128 - 1
POOL_TYPE = '(address,address,uint24,int24,address)'
EVENT_SIGNATURE = ('LiquidityActivity(bytes32,bytes32,uint256,address,uint8,int256,'
                   'int24,int24,uint64,bytes32,int128,int128,int128,int128,uint8)')
ARTIFACTS = {
    'poolManager': 'out/PoolManager.sol/PoolManager.json',
    'positionManager': 'out/PositionManager.sol/PositionManager.json',
    'passport': 'out/CuratorPassport.sol/CuratorPassport.json',
    'hook': 'out/CuratorPassportHook.sol/CuratorPassportHook.json',
    'testToken': 'out/mocks/MockERC20.sol/MockERC20.json',
}
ROLE_NAMES = ['deployer', 'verifier', 'alice', 'bob', 'charlie', 'atlasManager',
              'rotationManager', 'unattributedOperator', 'securityManager']


class RPCError(RuntimeError):
    def __init__(self, error):
        self.error = error
        super().__init__(json.dumps(error))


def run(*args):
    result = subprocess.run([str(x) for x in args], cwd=ROOT, text=True, capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.strip() or result.stdout.strip())
    return result.stdout.strip()


def encode(signature, *args):
    return run('cast', 'abi-encode', signature, *args)


def calldata(signature, *args):
    return run('cast', 'calldata', signature, *args)


def keccak(value):
    return run('cast', 'keccak', value)


def words(value):
    raw = value.removeprefix('0x')
    if len(raw) % 64:
        raise RuntimeError('Malformed static ABI response')
    return [raw[i:i + 64] for i in range(0, len(raw), 64)]


def uint(value):
    return int(value, 16)


def address(value):
    return '0x' + value[-40:]


def signed(value, bits):
    number = int(value, 16) & (2**bits - 1)
    return number - 2**bits if number >= 2**(bits - 1) else number


def check(condition, message):
    if not condition:
        raise RuntimeError(message)


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix('.tmp')
    temporary.write_text(json.dumps(value, indent=2) + '\n')
    temporary.replace(path)


class Demo:
    def __init__(self, rpc_url):
        parsed = urllib.parse.urlsplit(rpc_url)
        check(parsed.scheme == 'http' and parsed.hostname in ('localhost', '127.0.0.1', '::1')
              and not parsed.username and not parsed.password and not parsed.query and not parsed.fragment,
              'L2 only accepts a credential-free loopback HTTP Anvil RPC URL')
        self.rpc_url = rpc_url
        self.manifest = None
        self.receipts = []

    def rpc(self, method, params=None):
        data = json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or []}).encode()
        request = urllib.request.Request(self.rpc_url, data, {'Content-Type': 'application/json'})
        with urllib.request.urlopen(request, timeout=30) as response:
            result = json.load(response)
        if 'error' in result:
            raise RPCError(result['error'])
        return result['result']

    def guard(self):
        check(int(self.rpc('eth_chainId'), 16) == 31337, 'Expected local chain ID 31337')
        check('anvil' in self.rpc('web3_clientVersion').lower(), 'Expected Anvil, not another network')

    def code(self, target):
        return self.rpc('eth_getCode', [target, 'latest'])

    def read(self, target, signature, *args):
        return self.rpc('eth_call', [{'to': target, 'data': calldata(signature, *args)}, 'latest'])

    def read_words(self, target, signature, *args):
        return words(self.read(target, signature, *args))

    def save(self):
        write_json(MANIFEST, self.manifest)

    def load(self):
        self.guard()
        check(MANIFEST.exists(), 'Deploy first: python3 scripts/local_demo.py deploy')
        self.manifest = json.loads(MANIFEST.read_text())
        check(self.manifest['network']['rpcUrl'] == self.rpc_url, 'RPC URL differs from manifest; recreate on this endpoint')
        first = self.manifest['transactions'][0]
        receipt = self.rpc('eth_getTransactionReceipt', [first['hash']])
        check(receipt and receipt['blockHash'] == first['blockHash'], 'Stale manifest: node reset or restarted; recreate')
        return self.manifest

    def transact(self, label, sender, target=None, data='0x', expect_failure=False):
        tx = {'from': sender, 'data': data, 'gas': hex(12_000_000)}
        if target:
            tx['to'] = target
        tx_hash = self.rpc('eth_sendTransaction', [tx])
        for _ in range(100):
            receipt = self.rpc('eth_getTransactionReceipt', [tx_hash])
            if receipt:
                break
            time.sleep(0.05)
        else:
            raise RuntimeError('Timed out waiting for local transaction')
        success = int(receipt['status'], 16) == 1
        check(success != expect_failure, f'Unexpected receipt status for {label}: {tx_hash}')
        if expect_failure:
            check(receipt['logs'] == [], 'Reverted transaction retained logs')
        record = {'label': label, 'hash': tx_hash, 'blockNumber': int(receipt['blockNumber'], 16),
                  'blockHash': receipt['blockHash'], 'status': int(receipt['status'], 16)}
        self.manifest['transactions'].append(record)
        self.save()
        self.receipts.append(receipt)
        print(f'{label}: {tx_hash} (status {record["status"]})', flush=True)
        return receipt

    def send(self, label, sender, target, signature, *args, expect_failure=False):
        return self.transact(label, sender, target, calldata(signature, *args), expect_failure)

    def artifact(self, name):
        return json.loads((ROOT / ARTIFACTS[name]).read_text())

    def deploy_contract(self, name, signature, *args, artifact_name=None):
        artifact_name = artifact_name or name
        artifact = self.artifact(artifact_name)
        initcode = artifact['bytecode']['object'] + encode(signature, *args)[2:]
        receipt = self.transact('deploy:' + name, self.manifest['roles']['deployer'], data=initcode)
        target = receipt['contractAddress'].lower()
        self.manifest['contracts'][name] = target
        self.save()
        self.verify_code(name, artifact_name)
        return target

    def verify_code(self, name, artifact_name=None):
        artifact = self.artifact(artifact_name or name)
        target = self.manifest['contracts'][name]
        actual = bytearray.fromhex(self.code(target)[2:])
        expected = bytearray.fromhex(artifact['deployedBytecode']['object'].removeprefix('0x'))
        check(actual and len(actual) == len(expected) <= 24576, f'{name}: missing/oversized/wrong runtime')
        # Immutable words differ per deployment. Compare everything else byte for byte;
        # verify the immutable configuration through getters separately below.
        for references in artifact['deployedBytecode'].get('immutableReferences', {}).values():
            for item in references:
                start, length = item['start'], item['length']
                actual[start:start + length] = b'\0' * length
                expected[start:start + length] = b'\0' * length
        check(actual == expected, f'{name}: deployed runtime is not the compiled canonical artifact')
        self.manifest.setdefault('runtimeCodeHashes', {})[name] = keccak(self.code(target))

    def key(self):
        key = self.manifest['pool']['key']
        return f'({key["currency0"]},{key["currency1"]},{key["fee"]},{key["tickSpacing"]},{key["hooks"]})'

    def position_key(self, token_id):
        return keccak(encode('f(uint256,address,uint256)', 31337,
                             self.manifest['contracts']['positionManager'], token_id))

    def enrollment(self, token_id):
        return self.read_words(self.manifest['contracts']['passport'], 'getEnrollment(bytes32)', self.position_key(token_id))

    def liquidity(self, token_id):
        return uint(self.read_words(self.manifest['contracts']['positionManager'],
                                    'getPositionLiquidity(uint256)', token_id)[0])

    def activity(self, kind, sender, token_id=None, amount=10**17, intent='0x', label=None, expect_failure=False):
        m = self.manifest
        pm = m['contracts']['positionManager']
        if kind == 'mint':
            token_id = str(uint(self.read_words(pm, 'nextTokenId()')[0]))
            param = encode(f'f({POOL_TYPE},int24,int24,uint256,uint128,uint128,address,bytes)',
                           self.key(), -120, 120, amount, MAX128, MAX128, sender, intent)
            action = '02'
        elif kind == 'burn':
            param = encode('f(uint256,uint128,uint128,bytes)', token_id, 0, 0, intent)
            action = '03'
        else:
            limit = MAX128 if kind == 'add' else 0
            param = encode('f(uint256,uint256,uint128,uint128,bytes)', token_id, amount, limit, limit, intent)
            action = '00' if kind == 'add' else '01'
        key = m['pool']['key']
        params = [param, encode('f(address)', key['currency0']), encode('f(address)', key['currency1'])]
        plan = encode('f(bytes,bytes[])', '0x' + action + '1212', '[' + ','.join(params) + ']')
        latest = self.rpc('eth_getBlockByNumber', ['latest', False])
        deadline = int(latest['timestamp'], 16) + 3600
        receipt = self.send(label or kind, sender, pm, 'modifyLiquidities(bytes,uint256)', plan, deadline,
                            expect_failure=expect_failure)
        return token_id, receipt

    def deploy(self):
        self.guard()
        if MANIFEST.exists():
            old = json.loads(MANIFEST.read_text())
            check(self.code(old['contracts']['passport']) == '0x', 'Deployment already exists; use reset/recreate explicitly')
        print('Building pinned artifacts...', flush=True)
        run('forge', 'build')
        accounts = self.rpc('eth_accounts')
        check(len(accounts) >= len(ROLE_NAMES), 'Start Anvil with at least nine unlocked development accounts')
        genesis = self.rpc('eth_getBlockByNumber', ['0x0', False])
        self.manifest = {
            'schemaVersion': 1, 'sourceCommit': run('git', 'rev-parse', 'HEAD'),
            'network': {'chainId': 31337, 'name': 'anvil-local', 'rpcUrl': self.rpc_url,
                        'localOnly': True, 'genesisHash': genesis['hash']},
            'deploymentBlock': int(self.rpc('eth_blockNumber'), 16) + 1,
            'roles': dict(zip(ROLE_NAMES, accounts)), 'contracts': {}, 'tokens': [],
            'curators': [], 'positions': {}, 'transactions': [], 'seeded': False,
            'abiPaths': {}, 'provisioning': {
                'permit2': 'Official pinned DeployPermit2 runtime installed using anvil_setCode; no deployment transaction',
                'positionDescriptor': ZERO, 'weth9': ZERO,
                'scope': 'ERC20-only; tokenURI/native wrapping not supported by this fixture'},
        }
        deployer = self.manifest['roles']['deployer']
        pm = self.deploy_contract('poolManager', 'f(address)', deployer)
        permit_source = ROOT / 'lib/v4-periphery/lib/permit2/test/utils/DeployPermit2.sol'
        match = re.search(r'bytes memory bytecode\s*=\s*hex"([0-9a-fA-F]+)"', permit_source.read_text())
        check(match, 'Official Permit2 runtime fixture not found')
        runtime = '0x' + match.group(1)
        existing = self.code(PERMIT2)
        check(existing in ('0x', runtime), 'Unexpected code at local Permit2 address')
        if existing == '0x':
            self.rpc('anvil_setCode', [PERMIT2, runtime])
        check(self.code(PERMIT2) == runtime, 'Permit2 provisioning mismatch')
        self.manifest['contracts']['permit2'] = PERMIT2
        self.manifest['runtimeCodeHashes']['permit2'] = keccak(runtime)
        posm = self.deploy_contract('positionManager', 'f(address,address,uint256,address,address)', pm, PERMIT2, 100000, ZERO, ZERO)
        tokens = []
        for name, symbol in [('Test Dollar', 'TUSD'), ('Test Ether', 'TETH')]:
            target = self.deploy_contract(symbol, 'f(string,string,uint8)', name, symbol, 18, artifact_name='testToken')
            tokens.append({'address': target, 'symbol': symbol, 'decimals': 18, 'name': name})
        self.manifest['tokens'] = sorted(tokens, key=lambda token: int(token['address'], 16))
        passport = self.deploy_contract('passport', 'f(address)', self.manifest['roles']['verifier'])
        initcode = self.artifact('hook')['bytecode']['object'] + encode('f(address,address,address)', pm, passport, posm)[2:]
        check(self.code(FACTORY) != '0x', 'Anvil deterministic CREATE2 proxy missing; restart using the documented start command')
        mined = run('cast', 'create2', '--ends-with', '0f00', '--deployer', FACTORY,
                    '--init-code-hash', keccak(initcode), '--no-random', '--threads', '1')
        # Cast writes progress to stderr and the machine-readable pair to stdout.
        pair = re.search(r'(0x[0-9a-fA-F]{40})\s+(0x[0-9a-fA-F]{64})', mined)
        check(pair, 'Could not parse cast create2 address/salt output')
        predicted, salt = pair.group(1).lower(), pair.group(2)
        check(int(predicted, 16) & 0x3fff == 0x0f00, 'Invalid mined Hook permission mask')
        self.transact('deploy:hook', deployer, FACTORY, salt + initcode[2:])
        self.manifest['contracts']['hook'] = predicted
        self.manifest['hookDeployment'] = {'factory': FACTORY, 'salt': salt, 'permissionMask': '0x0f00'}
        self.verify_code('hook')
        key = {'currency0': self.manifest['tokens'][0]['address'], 'currency1': self.manifest['tokens'][1]['address'],
               'fee': 3000, 'tickSpacing': 60, 'hooks': predicted}
        self.manifest['pool'] = {'key': key, 'tickLower': -120, 'tickUpper': 120, 'initialSqrtPriceX96': str(2**96)}
        self.manifest['pool']['poolId'] = keccak(encode(f'f({POOL_TYPE})', self.key()))
        self.send('initialize:hooked-pool', deployer, pm, f'initialize({POOL_TYPE},uint160)', self.key(), 2**96)
        for name, path in ARTIFACTS.items():
            export = OUTPUT / 'abis' / (name + '.json')
            write_json(export, self.artifact(name)['abi'])
            self.manifest['abiPaths'][name] = 'abis/' + export.name
            self.manifest.setdefault('abiSha256', {})[name] = hashlib.sha256(export.read_bytes()).hexdigest()
        # Permit2 interface ABI is already compiled by the canonical fixture.
        permit_paths = sorted((ROOT / 'out/IAllowanceTransfer.sol').glob('IAllowanceTransfer*.json'))
        check(permit_paths, 'Compiled Permit2 interface ABI missing')
        permit_abi = json.loads(permit_paths[0].read_text())['abi']
        check(all(json.loads(path.read_text())['abi'] == permit_abi for path in permit_paths),
              'Permit2 ABI differs across compiler profiles')
        write_json(OUTPUT / 'abis/permit2.json', permit_abi)
        self.manifest['abiPaths']['permit2'] = 'abis/permit2.json'
        self.manifest['abiSha256']['permit2'] = hashlib.sha256((OUTPUT / 'abis/permit2.json').read_bytes()).hexdigest()
        self.save()
        self.verify(require_seed=False)

    def register(self, key, role, name, description):
        m = self.manifest
        passport = m['contracts']['passport']
        wallet = m['roles'][role]
        self.send('register:' + key, wallet, passport, 'registerCurator()')
        curator_id = self.read(passport, 'walletToCuratorId(address)', wallet)
        self.send('verify:' + key, m['roles']['verifier'], passport, 'verifyCurator(bytes32)', curator_id)
        curator = {'key': key, 'curatorId': curator_id, 'identityWallet': wallet, 'name': name,
                   'description': description, 'presentationMetadataVerified': False}
        m['curators'].append(curator)
        self.save()
        return curator_id

    def consent(self, label, requester, target, curator_id):
        passport = self.manifest['contracts']['passport']
        self.send(label + ':request', requester, passport, 'authorizeWallet(address)', target)
        check(uint(self.read_words(passport, 'walletToCuratorId(address)', target)[0]) == 0, 'Request prematurely associated wallet')
        self.send(label + ':accept', target, passport, 'acceptWalletAuthorization(bytes32)', curator_id)
        check(self.read(passport, 'walletToCuratorId(address)', target) == curator_id, 'Wallet acceptance failed')

    def enroll(self, label, token_id, curator_id):
        m = self.manifest
        self.send(label, m['roles']['alice'], m['contracts']['passport'], 'enrollPosition(address,uint256,bytes32)',
                  m['contracts']['positionManager'], token_id, curator_id)

    def approve_nft(self, label, token_id, wallet):
        m = self.manifest
        self.send(label, m['roles']['alice'], m['contracts']['positionManager'], 'approve(address,uint256)', wallet, token_id)

    def seed(self):
        m = self.load()
        check(not m['seeded'] and not m['curators'], 'Seed already started/completed; use recreate for a clean dataset')
        roles, contracts = m['roles'], m['contracts']
        for role, wallet in roles.items():
            for token in m['tokens']:
                self.send('fund:' + role + ':' + token['symbol'], roles['deployer'], token['address'], 'mint(address,uint256)', wallet, 10**24)
                self.send('approve-token:' + role + ':' + token['symbol'], wallet, token['address'], 'approve(address,uint256)', PERMIT2, 2**256 - 1)
                self.send('approve-permit2:' + role + ':' + token['symbol'], wallet, PERMIT2,
                          'approve(address,address,uint160,uint48)', token['address'], contracts['positionManager'], 2**160 - 1, 2**48 - 1)
        atlas = self.register('atlas', 'bob', 'Atlas Liquidity', 'Local demo curator; focused liquidity management activity.')
        meridian = self.register('meridian', 'charlie', 'Meridian Capital', 'Local demo curator; an alternative activity profile.')
        self.consent('atlas-management', roles['bob'], roles['atlasManager'], atlas)
        m['activeAtlasManager'] = roles['atlasManager']
        for key, curator_id, operator in [('atlas', atlas, roles['atlasManager']), ('meridian', meridian, roles['charlie']),
                                           ('available', None, None)]:
            token_id, _ = self.activity('mint', roles['alice'], amount=LIQUIDITY, label='mint:' + key)
            m['positions'][key] = {'tokenId': token_id, 'owner': roles['alice'], 'curatorId': curator_id,
                                   'purpose': 'Available for live enrollment' if key == 'available' else 'Main live demo position'}
            if curator_id:
                self.enroll('enroll:' + key, token_id, curator_id)
                self.approve_nft('approve-nft:' + key, token_id, operator)
                self.activity('add', operator, token_id, 2 * 10**17, label='curator-add:' + key)
                self.activity('remove', operator, token_id, 10**17, label='curator-remove:' + key)
        self.activity('add', roles['alice'], m['positions']['atlas']['tokenId'], 10**16, label='lp-add:atlas')
        token_id = m['positions']['atlas']['tokenId']
        self.approve_nft('approve-unattributed', token_id, roles['unattributedOperator'])
        self.activity('add', roles['unattributedOperator'], token_id, 10**16, label='unattributable-add:atlas')
        self.approve_nft('restore-atlas-management', token_id, m['activeAtlasManager'])
        intent = encode('f(bytes32,uint64)', atlas, 1)
        self.activity('add', m['activeAtlasManager'], token_id, 10**16, intent, 'strict-intent:success')
        self.reject(load=False)
        self.rotate(load=False)
        self.exit_protection(load=False)
        m['seeded'] = True
        m['seedBlock'] = int(self.rpc('eth_blockNumber'), 16)
        self.save()
        self.verify()

    def reject(self, load=True):
        if load:
            self.load()
        m = self.manifest
        token_id = m['positions']['atlas']['tokenId']
        before = self.liquidity(token_id)
        curator_id = m['positions']['atlas']['curatorId']
        stale = uint(self.enrollment(token_id)[2]) + 1
        intent = encode('f(bytes32,uint64)', curator_id, stale)
        _, receipt = self.activity('add', m['activeAtlasManager'], token_id, 10**16, intent,
                                   'strict-intent:rejected', expect_failure=True)
        check(receipt['logs'] == [] and self.liquidity(token_id) == before, 'Rejected intent changed position/evidence')
        if load:
            self.verify()

    def rotate(self, load=True):
        if load:
            self.load()
        m = self.manifest
        roles = m['roles']
        old = m['activeAtlasManager']
        new = roles['rotationManager'] if old == roles['atlasManager'] else roles['atlasManager']
        atlas = m['positions']['atlas']['curatorId']
        self.consent('rotation', roles['bob'], new, atlas)
        self.send('rotation:revoke-old', roles['bob'], m['contracts']['passport'], 'revokeWallet(address)', old)
        check(self.read(m['contracts']['passport'], 'walletToCuratorId(address)', old) == '0x' + '00' * 32,
              'Old management membership not revoked')
        self.approve_nft('rotation:separate-nft-approval', m['positions']['atlas']['tokenId'], new)
        m['activeAtlasManager'] = new
        self.activity('add', new, m['positions']['atlas']['tokenId'], 10**16,
                      encode('f(bytes32,uint64)', atlas, uint(self.enrollment(m['positions']['atlas']['tokenId'])[2])), 'rotation:new-wallet-activity')
        check(self.read(m['contracts']['passport'], 'walletToCuratorId(address)', roles['bob']) == atlas,
              'Rotation changed curator identity')
        self.save()
        if load:
            self.verify()

    def exit_protection(self, load=True):
        if load:
            self.load()
        m = self.manifest
        roles = m['roles']
        atlas = m['positions']['atlas']['curatorId']
        self.consent('security-manager', roles['bob'], roles['securityManager'], atlas)
        token_id, _ = self.activity('mint', roles['alice'], amount=LIQUIDITY, label='security:mint')
        self.enroll('security:enroll', token_id, atlas)
        self.approve_nft('security:nft-approval', token_id, roles['securityManager'])
        self.activity('add', roles['securityManager'], token_id, 10**16, label='security:curator-add')
        self.send('security:revoke-manager', roles['bob'], m['contracts']['passport'], 'revokeWallet(address)', roles['securityManager'])
        # NFT approval deliberately remains; Passport revocation must not block Alice.
        before = [uint(self.read_words(token['address'], 'balanceOf(address)', roles['alice'])[0]) for token in m['tokens']]
        _, receipt = self.activity('remove', roles['alice'], token_id, self.liquidity(token_id), label='security:lp-full-exit')
        events = self.decode_logs(receipt['logs'])
        check(len(events) == 1 and events[0]['attributionType'] == 1, 'LP exit misclassified')
        check(self.liquidity(token_id) == 0, 'LP liquidity exit failed')
        for token, old_balance in zip(m['tokens'], before):
            check(uint(self.read_words(token['address'], 'balanceOf(address)', roles['alice'])[0]) > old_balance, 'LP did not receive both currencies')
        self.activity('burn', roles['alice'], token_id, label='security:empty-burn')
        m['positions']['security-' + token_id] = {'tokenId': token_id, 'owner': ZERO, 'curatorId': atlas,
                                                'purpose': 'Separate revoked-manager exit proof; NFT burned'}
        self.save()
        if load:
            self.verify()

    def decode_logs(self, logs):
        topic = keccak(EVENT_SIGNATURE)
        names = ['operator', 'activityType', 'liquidityDelta', 'tickLower', 'tickUpper', 'enrollmentVersion',
                 'poolId', 'amount0', 'amount1', 'feesAccrued0', 'feesAccrued1', 'attributionType']
        signed_bits = {'liquidityDelta': 256, 'tickLower': 24, 'tickUpper': 24, 'amount0': 128, 'amount1': 128,
                       'feesAccrued0': 128, 'feesAccrued1': 128}
        result = []
        for log in logs:
            if log['address'].lower() != self.manifest['contracts']['hook'] or log['topics'][0] != topic:
                continue
            data = words(log['data'])
            check(len(log['topics']) == 4 and len(data) == 12, 'Unexpected final Hook event ABI')
            event = {'curatorId': log['topics'][1], 'positionKey': log['topics'][2], 'tokenId': str(uint(log['topics'][3]))}
            for name, word in zip(names, data):
                if name == 'operator':
                    value = address(word)
                elif name == 'poolId':
                    value = '0x' + word
                elif name in signed_bits:
                    value = signed(word, signed_bits[name])
                    if name not in ('tickLower', 'tickUpper'):
                        value = str(value)
                else:
                    value = uint(word)
                    if name == 'enrollmentVersion':
                        value = str(value)
                event[name] = value
            event.update({'transactionHash': log['transactionHash'], 'blockNumber': int(log['blockNumber'], 16),
                          'logIndex': int(log['logIndex'], 16)})
            event['eventId'] = f'31337:{event["transactionHash"]}:{event["logIndex"]}'
            block = self.rpc('eth_getBlockByNumber', [log['blockNumber'], False])
            event['blockHash'] = block['hash']
            event['timestamp'] = int(block['timestamp'], 16)
            result.append(event)
        return result

    def verify(self, require_seed=True):
        if self.manifest is None:
            self.load()
        m = self.manifest
        contracts = m['contracts']
        for name in ['poolManager', 'positionManager', 'passport', 'hook']:
            self.verify_code(name)
        for token in m['tokens']:
            self.verify_code(token['symbol'], 'testToken')
        check(keccak(self.code(PERMIT2)) == m['runtimeCodeHashes']['permit2'], 'Permit2 runtime changed')
        for getter, expected in [('poolManager()', contracts['poolManager']), ('positionManager()', contracts['positionManager']),
                                 ('passport()', contracts['passport'])]:
            check(address(self.read_words(contracts['hook'], getter)[0]) == expected, 'Hook immutable configuration mismatch')
        for getter, expected in [('poolManager()', contracts['poolManager']), ('permit2()', PERMIT2),
                                 ('tokenDescriptor()', ZERO), ('WETH9()', ZERO)]:
            check(address(self.read_words(contracts['positionManager'], getter)[0]) == expected, 'PositionManager configuration mismatch')
        check(int(contracts['hook'], 16) & 0x3fff == 0x0f00, 'Hook permission mismatch')
        check(keccak(encode(f'f({POOL_TYPE})', self.key())) == m['pool']['poolId'], 'Pool ID mismatch')
        # Pinned StateLibrary.POOLS_SLOT is 6. Slot0's low 160 bits hold sqrtPriceX96.
        pool_slot = keccak(encode('f(bytes32,uint256)', m['pool']['poolId'], 6))
        slot0 = uint(self.read_words(contracts['poolManager'], 'extsload(bytes32)', pool_slot)[0])
        check(slot0 & (2**160 - 1) != 0, 'Pool is not initialized')
        check(address(self.read_words(contracts['passport'], 'admin()')[0]) == m['roles']['deployer'], 'Passport admin mismatch')
        check(uint(self.read_words(contracts['passport'], 'verifiers(address)', m['roles']['verifier'])[0]) == 1, 'Verifier missing')
        for token in m['tokens']:
            check(uint(self.read_words(token['address'], 'decimals()')[0]) == token['decimals'], 'Token decimals mismatch')
            raw = bytes.fromhex(self.read(token['address'], 'symbol()')[2:])
            offset = int.from_bytes(raw[:32], 'big')
            length = int.from_bytes(raw[offset:offset + 32], 'big')
            check(raw[offset + 32:offset + 32 + length].decode() == token['symbol'], 'Token symbol mismatch')
        events = self.decode_logs(self.rpc('eth_getLogs', [{'address': contracts['hook'], 'fromBlock': hex(m['deploymentBlock']),
                                                           'toBlock': 'latest', 'topics': [keccak(EVENT_SIGNATURE)]}]))
        counts = {'CURATOR': 0, 'LP': 0, 'UNATTRIBUTABLE': 0}
        classifications = list(counts)
        seen = set()
        receipts = {}
        for event in events:
            check(event['eventId'] not in seen, 'Duplicate event identifier')
            seen.add(event['eventId'])
            check(event['poolId'] == m['pool']['poolId'], 'Unexpected activity pool')
            check(event['positionKey'] == self.position_key(event['tokenId']), 'Activity position key mismatch')
            check(int(event['liquidityDelta']) != 0, 'Zero-liquidity activity was emitted')
            if event['attributionType'] != 0:
                check(event['curatorId'] == '0x' + '00' * 32 and event['enrollmentVersion'] == '0', 'False curator attribution')
            counts[classifications[event['attributionType']]] += 1
            receipts.setdefault(event['transactionHash'], 0)
            receipts[event['transactionHash']] += 1
        # Each command here executes a single modification; one record per successful modification.
        check(all(count == 1 for count in receipts.values()), 'Duplicate operation records')
        for tx in m['transactions']:
            receipt = self.rpc('eth_getTransactionReceipt', [tx['hash']])
            check(receipt and receipt['blockHash'] == tx['blockHash'] and int(receipt['status'], 16) == tx['status'], 'Receipt not canonical')
            if tx['status'] == 0:
                check(receipt['logs'] == [] and tx['hash'] not in receipts, 'Failed transaction left evidence')
        if require_seed:
            check(m['seeded'], 'Demo seed is incomplete')
            for curator in m['curators']:
                state = self.read_words(contracts['passport'], 'getCurator(bytes32)', curator['curatorId'])
                check(uint(state[0]) == 1 and uint(state[1]) == 1, 'Curator not registered/verified')
                check(any(e['curatorId'] == curator['curatorId'] and e['attributionType'] == 0 for e in events), 'Curator has no real activity')
            for key in ['atlas', 'meridian', 'available']:
                position = m['positions'][key]
                token_id = position['tokenId']
                check(address(self.read_words(contracts['positionManager'], 'ownerOf(uint256)', token_id)[0]) == m['roles']['alice'], 'Alice NFT ownership mismatch')
                check(self.liquidity(token_id) > 0, 'Main/available position unexpectedly empty')
                enrollment = self.enrollment(token_id)
                if key != 'available':
                    check('0x' + enrollment[0] == position['curatorId'] and address(enrollment[1]) == m['roles']['alice']
                          and uint(enrollment[3]) == 1, 'Main enrollment mismatch')
                else:
                    # A later enrollment demonstration is allowed to consume this position.
                    position['availableForEnrollment'] = uint(enrollment[3]) == 0
            atlas = m['positions']['atlas']['curatorId']
            check(self.read(contracts['passport'], 'walletToCuratorId(address)', m['activeAtlasManager']) == atlas, 'Active manager association mismatch')
            check(address(self.read_words(contracts['positionManager'], 'getApproved(uint256)', m['positions']['atlas']['tokenId'])[0]) == m['activeAtlasManager'], 'Separate management approval missing')
            check(all(count > 0 for count in counts.values()), 'Missing attribution classification')
            rejected = [tx for tx in m['transactions'] if tx['label'] == 'strict-intent:rejected']
            check(rejected and all(tx['status'] == 0 for tx in rejected), 'No mined rejected strict intent proof')
        for position in m['positions'].values():
            position['liquidity'] = str(self.liquidity(position['tokenId']))
        verified_block = int(self.rpc('eth_blockNumber'), 16)
        m['verification'] = {'blockNumber': verified_block, 'activityCounts': counts, 'activityTotal': len(events),
                             'evidencePath': 'evidence.json'}
        write_json(OUTPUT / 'evidence.json', {'chainId': 31337, 'verifiedAtBlock': verified_block,
                                             'activityCounts': counts, 'events': events,
                                             'failedTransactions': [tx for tx in m['transactions'] if tx['status'] == 0]})
        self.save()
        print(json.dumps({'verifiedAtBlock': verified_block, 'activityCounts': counts, 'manifest': str(MANIFEST.relative_to(ROOT))}), flush=True)

    def live(self, kind, curator, token_id=None):
        m = self.load()
        position = m['positions'][curator]
        target = str(token_id) if token_id is not None else position['tokenId']
        enrollment = self.enrollment(target)
        check('0x' + enrollment[0] == position['curatorId'] and uint(enrollment[2]) > 0 and uint(enrollment[3]) == 1,
              'Target NFT must be actively enrolled with the selected curator')
        check(address(self.read_words(m['contracts']['positionManager'], 'ownerOf(uint256)', target)[0]) == address(enrollment[1]),
              'Target NFT ownership no longer matches enrollment')
        sender = m['activeAtlasManager'] if curator == 'atlas' else m['roles']['charlie']
        intent = encode('f(bytes32,uint64)', position['curatorId'], uint(enrollment[2]))
        amount = 10**16
        if kind == 'remove':
            check(self.liquidity(target) > amount, 'Keep demo position alive; add first')
        label = 'live:' + kind + ':' + curator + (':token-' + target if token_id is not None else '')
        self.activity(kind, sender, target, amount, intent, label)
        self.verify()

    def reset(self):
        self.guard()
        self.rpc('anvil_reset')
        for name in ['manifest.json', 'evidence.json']:
            (OUTPUT / name).unlink(missing_ok=True)
        self.manifest = None
        print('Local Anvil state reset; generated manifest/evidence removed. No public network touched.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=['start', 'deploy', 'seed', 'add', 'remove', 'reject', 'rotate', 'exit',
                                           'verify', 'reset', 'recreate'])
    parser.add_argument('--rpc-url', default=os.environ.get('CURATOR_RPC_URL', 'http://127.0.0.1:8545'))
    parser.add_argument('--curator', choices=['atlas', 'meridian'], default='atlas')
    parser.add_argument('--token-id', type=int, help='Owned NFT already enrolled and separately approved through the frontend; add/remove only')
    args = parser.parse_args()
    if args.token_id is not None and (args.command not in ('add', 'remove') or args.token_id <= 0):
        parser.error('--token-id requires add/remove and a positive NFT ID')
    demo = Demo(args.rpc_url)
    if args.command == 'start':
        port = urllib.parse.urlsplit(args.rpc_url).port or 8545
        os.execvp('anvil', ['anvil', '--silent', '--chain-id', '31337', '--host', '127.0.0.1',
                           '--port', str(port), '--hardfork', 'cancun', '--accounts', '10'])
    if args.command in ('add', 'remove'):
        demo.live(args.command, args.curator, args.token_id)
    elif args.command == 'recreate':
        demo.reset()
        demo.deploy()
        demo.seed()
    elif args.command == 'exit':
        demo.exit_protection()
    elif args.command == 'reject':
        demo.reject()
    elif args.command == 'rotate':
        demo.rotate()
    else:
        getattr(demo, args.command)()


if __name__ == '__main__':
    try:
        main()
    except (RuntimeError, urllib.error.URLError, OSError, ValueError, KeyError) as error:
        print(f'Local demo error: {error}', file=sys.stderr)
        sys.exit(1)
