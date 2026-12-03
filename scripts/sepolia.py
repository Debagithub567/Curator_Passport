#!/usr/bin/env python3
"""Sepolia-only deployment/initialization. Default is read-only; signing needs --broadcast.

No public node administration methods are implemented. See SEPOLIA.md before use.
"""
import argparse
import fcntl
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

# Reuse only pure ABI/log helpers. The local Demo class is never instantiated.
from local_demo import encode, calldata, keccak, words, uint, address, signed, POOL_TYPE, EVENT_SIGNATURE

ROOT = Path(__file__).resolve().parents[1]
CHAIN = 11155111
ZERO = '0x' + '00' * 20
ZERO32 = '0x' + '00' * 32
PUBLIC_RPC = 'https://ethereum-sepolia-rpc.publicnode.com'
INFRA = {
    'poolManager': '0xe03a1074c86cfedd5c142c4f04f1a1536e203543',
    'positionManager': '0x429ba70129df741b2ca2a85bc3a2a3328e5c09b4',
    'permit2': '0x000000000022d473030f116ddee9f6b43ac78ba3',
    'factory': '0x4e59b44847b379578588920ca78fbf26c0b4956c',
}
CODE_HASHES = {
    'poolManager': '0x09930125a49f5b95caf8052991cc14d1240dca8b43f42b899115b86867e4bce1',
    'positionManager': '0xcffd746f78c2b50aafd19076bbe9c48f14446e5248fc5d76b9b4896610e51aab',
    'permit2': '0x96d9f5c3f0fb0423426b7f970186235b7347027f4e5c19c40c412b7d97fc3751',
    'factory': '0x2fa86add0aed31f33a762c9d88e807c475bd51d0f52bd0955754b2608f7e4989',
}
FACTORY_RUNTIME = '0x7fffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffe03601600081602082378035828234f58015156039578182fd5b8082525050506014600cf3'
ARTIFACTS = {
    'passport': 'out/CuratorPassport.sol/CuratorPassport.json',
    'hook': 'out/CuratorPassportHook.sol/CuratorPassportHook.json',
    'testToken': 'out/mocks/MockERC20.sol/MockERC20.json',
    'positionManager': 'out/PositionManager.sol/PositionManager.json',
    'poolManager': 'out/PoolManager.sol/PoolManager.json',
}
# Publicly known default Anvil accounts: never accept these as deployment signers.
ANVIL = set(a.lower() for a in [
    '0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266', '0x70997970C51812dc3A010C7d01b50e0d17dc79C8',
    '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC', '0x90F79bf6EB2c4f870365E785982E1f101E93b906',
    '0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65', '0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc',
    '0x976EA74026E726554dB657fA54763abd0C3a0aa9', '0x14dC79964da2C08b23698B3D3cc7Ca32193d9955',
    '0x23618e81E3f5cdF7f54C3d65f7fBc0aBf5B21E8f', '0xa0Ee7A142d267C1f36714E4a8F75612F20a79720',
])


def require(ok, message):
    if not ok:
        raise RuntimeError(message)


def cast(*args):
    # Never echo command/stderr: signing tools may include secret material on failure.
    # Strip ambient signer/RPC settings; signing is explicit and RPC is supplied privately.
    env = {k: v for k, v in os.environ.items() if not k.startswith(('ETH_', 'TEMPO_', 'CAST_'))}
    env['ETH_RPC_URL'] = 'http://127.0.0.1:1'  # Explicit tx fields make mktx offline.
    result = subprocess.run(['cast', *map(str, args)], cwd=ROOT, env=env, capture_output=True, text=True)
    require(result.returncode == 0, 'Local cast operation failed (details suppressed to protect secrets)')
    return result.stdout.strip()


def atomic_json(path, obj, private=False):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600 if private else 0o644)
    with os.fdopen(fd, 'w') as f:
        json.dump(obj, f, indent=2); f.write('\n')
    if private:
        tmp.chmod(0o600)
    tmp.replace(path)


def valid_address(value):
    return isinstance(value, str) and re.fullmatch(r'0x[0-9a-fA-F]{40}', value) and value.lower() != ZERO


def validate_config(config):
    require(set(config) == {'roles', 'curators'}, 'Config permits only roles and curators; no secret fields')
    roles = config['roles']
    require(all(r in roles for r in ['deployer', 'identity', 'lp', 'manager']), 'Four base roles required')
    for role, account in roles.items():
        require(re.fullmatch(r'[a-z][a-z0-9_]*', role) and valid_address(account), 'Invalid role/address')
        require(account.lower() not in ANVIL, 'Known Anvil account forbidden')
    require(len(set(a.lower() for a in roles.values())) == len(roles), 'Use distinct account addresses for roles')
    identities, managers = set(), {}
    require(config['curators'], 'At least one curator is required')
    for c in config['curators']:
        require(set(c) == {'key', 'name', 'description', 'identityRole', 'managerRole'}, 'Invalid curator fields')
        require(re.fullmatch(r'[a-z][a-z0-9_-]*', c['key']), 'Invalid curator key')
        require(c['key'] != 'available', 'The position name available is reserved for the LP demonstration')
        require(c['identityRole'] in roles and c['managerRole'] in roles, 'Unknown curator role')
        require(c['identityRole'] not in identities, 'Each curator needs a distinct identity')
        identities.add(c['identityRole'])
        for role in {c['identityRole'], c['managerRole']}:
            require(role not in managers, 'One wallet cannot belong to two curators')
            managers[role] = c['key']
    require(len({c['key'] for c in config['curators']}) == len(config['curators']), 'Duplicate curator key')
    return config


class Runner:
    def __init__(self, args):
        self.args = args
        self.url = os.environ.get('SEPOLIA_RPC_URL', '')
        parsed = urllib.parse.urlsplit(self.url)
        self.loopback = parsed.hostname in ('localhost', '127.0.0.1', '::1')
        require(parsed.scheme == 'https' or (parsed.scheme == 'http' and self.loopback), 'Set SEPOLIA_RPC_URL to HTTPS (HTTP only for isolated loopback forks)')
        self.config = validate_config(json.loads(Path(args.accounts).read_text()))
        self.roles = {k: v.lower() for k, v in self.config['roles'].items()}
        self.output = ROOT / 'deployments/sepolia'
        self.state_path = ROOT / 'deployments/.sepolia-state/state.json'
        if self.state_path.exists():
            self.state = json.loads(self.state_path.read_text())
            require(self.state['config'] == self.config, 'Account config changed; use the original checkpoint config')
        else:
            self.state = {'config': self.config, 'steps': {}, 'contracts': dict(INFRA), 'positions': {}, 'curators': [], 'tokens': []}
        self.checkpoints = self.state['steps']

    def rpc(self, method, params=None):
        require(method in {'eth_chainId', 'eth_getCode', 'eth_call', 'eth_estimateGas', 'eth_getBalance',
                          'eth_getBlockByNumber', 'eth_blockNumber', 'eth_getTransactionCount',
                          'eth_getTransactionReceipt', 'eth_getTransactionByHash', 'eth_sendRawTransaction',
                          'eth_maxPriorityFeePerGas'}, 'RPC method not permitted')
        if method == 'eth_sendRawTransaction':
            require(self.args.broadcast, 'Broadcast disabled; approval checkpoint')
        if method == 'eth_estimateGas' and not self.loopback:
            require(self.args.allow_rpc_bytecode, 'Public RPC estimation needs explicit --allow-rpc-bytecode approval')
        payload = json.dumps({'jsonrpc': '2.0', 'id': 1, 'method': method, 'params': params or []}).encode()
        request = urllib.request.Request(self.url, payload, {'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(request, timeout=45) as response:
                result = json.load(response)
        except (OSError, ValueError):
            raise RuntimeError('RPC transport failed; endpoint/credentials suppressed') from None
        if 'error' in result:
            error = result['error']
            # Provider messages may echo URLs or submitted raw transactions.
            raise RuntimeError(f"RPC {method} failed (code {error.get('code')}); inspect privately")
        return result['result']

    def read(self, target, signature, *args):
        return self.rpc('eth_call', [{'to': target, 'data': calldata(signature, *args)}, 'latest'])

    def read_words(self, target, signature, *args):
        return words(self.read(target, signature, *args))

    def save(self):
        atomic_json(self.state_path, self.state, private=True)

    def fee_fields(self):
        if self.args.priority_fee_wei is None:
            return {'gasPrice': hex(self.args.gas_price_wei)}
        return {'type': '0x2', 'maxFeePerGas': hex(self.args.gas_price_wei),
                'maxPriorityFeePerGas': hex(self.args.priority_fee_wei)}

    def verify_fees(self, tx=None):
        fields = tx or self.fee_fields()
        if 'maxFeePerGas' not in fields:
            return None  # Preserve the existing explicit legacy mode for local tests.
        block = self.rpc('eth_getBlockByNumber', ['latest', False])
        base = int(block['baseFeePerGas'], 16)
        suggested = int(self.rpc('eth_maxPriorityFeePerGas'), 16)
        maximum, priority = int(fields['maxFeePerGas'], 16), int(fields['maxPriorityFeePerGas'], 16)
        require(priority >= suggested and maximum >= 2 * base + priority,
                'EIP-1559 fee settings do not cover twice the current base fee and suggested priority fee')
        return {'blockNumber': int(block['number'], 16), 'baseFeePerGas': str(base),
                'suggestedPriorityFeePerGas': str(suggested), 'maxFeePerGas': str(maximum),
                'maxPriorityFeePerGas': str(priority)}

    def preflight(self):
        require(int(self.rpc('eth_chainId'), 16) == CHAIN, 'Expected Ethereum Sepolia chain ID 11155111')
        for key, target in INFRA.items():
            code = self.rpc('eth_getCode', [target, 'latest'])
            require(keccak(code) == CODE_HASHES[key], f'{key}: infrastructure runtime hash mismatch; stop for review')
            if key == 'factory':
                require(code == FACTORY_RUNTIME, 'CREATE2 factory runtime mismatch')
        for sig, expected in [('poolManager()', INFRA['poolManager']), ('permit2()', INFRA['permit2'])]:
            require(address(self.read_words(INFRA['positionManager'], sig)[0]) == expected, f'PositionManager {sig} mismatch')
        print('Verified Sepolia chain, pinned infrastructure hashes, CREATE2 runtime and PositionManager relationships.')

    def artifact(self, name):
        return json.loads((ROOT / ARTIFACTS[name]).read_text())

    def signer(self, role):
        prefix = role.upper()
        path = Path(os.environ.get('CURATOR_KEYSTORE_' + prefix, '')).expanduser()
        password = Path(os.environ.get('CURATOR_PASSWORD_FILE_' + prefix, '')).expanduser()
        for f in (path, password):
            require(f.is_file() and stat.S_IMODE(f.stat().st_mode) & 0o077 == 0, 'Keystore and password files must exist with mode 600')
            require(not f.resolve().is_relative_to(ROOT), 'Keep signer files outside the repository')
        account = cast('wallet', 'address', '--keystore', path, '--password-file', password).lower()
        require(account == self.roles[role], 'Keystore address does not match configured role')
        return ['--keystore', str(path), '--password-file', str(password)]

    def wait(self, tx_hash):
        end = time.monotonic() + self.args.timeout
        while time.monotonic() < end:
            receipt = self.rpc('eth_getTransactionReceipt', [tx_hash])
            if receipt:
                number = int(receipt['blockNumber'], 16)
                if int(self.rpc('eth_blockNumber'), 16) >= number + self.args.confirmations - 1:
                    block = self.rpc('eth_getBlockByNumber', [receipt['blockNumber'], False])
                    if block['hash'] == receipt['blockHash']:
                        return receipt
            time.sleep(self.args.poll_seconds)
        raise RuntimeError(f'Timed out waiting for {tx_hash}; rerun the identical command to resume, do not clear checkpoints')

    def transact(self, label, role, target, build_data, intent):
        require(self.args.broadcast, 'No transaction sent. Execution requires later approval and --broadcast.')
        context = {'role': role, 'to': target, 'intent': intent}
        step = self.checkpoints.get(label)
        if step:
            require(step['context'] == context, 'Checkpoint intent changed; use the original command or a new operation ID')
            if step.get('receipt'):
                receipt = self.rpc('eth_getTransactionReceipt', [step['hash']])
                require(receipt and receipt['blockHash'] == step['receipt']['blockHash'], 'Checkpoint receipt changed; stop for review')
                require(int(receipt['status'], 16) == 1, f"Previously failed transaction {step['hash']}; use a new operation ID after diagnosis")
                return self.wait(step['hash'])
        else:
            # Both fee modes have an explicit maximum and deterministic offline signing.
            gas_price = self.args.gas_price_wei
            fee_check = self.verify_fees()
            tx = {'from': self.roles[role], 'data': build_data(), 'value': '0x0', **self.fee_fields()}
            if target:
                tx['to'] = target
            estimated = int(self.rpc('eth_estimateGas', [tx]), 16)
            gas = (estimated * 120 + 99) // 100
            require(gas <= self.args.max_gas, f'Estimated gas {estimated} plus buffer {gas} exceeds --max-gas {self.args.max_gas}')
            cost = gas * gas_price
            require(cost <= self.args.max_tx_wei, 'Transaction exceeds --max-tx-wei')
            reserved = sum(int(s['reservedWei']) for s in self.checkpoints.values())
            require(reserved + cost <= self.args.max_total_wei, 'Cumulative deployment/initialization spending ceiling exceeded')
            require(int(self.rpc('eth_getBalance', [tx['from'], 'latest']), 16) >= cost, f'Insufficient test ETH for role {role}')
            nonce = self.rpc('eth_getTransactionCount', [tx['from'], 'pending'])
            require(nonce == self.rpc('eth_getTransactionCount', [tx['from'], 'latest']), 'Signer has pending transactions; settle them before continuing')
            tx.update(gas=hex(gas), nonce=nonce)
            step = {'context': context, 'tx': tx, 'estimatedGas': estimated, 'reservedWei': str(cost), 'feeCheck': fee_check}
            self.checkpoints[label] = step
            self.save()  # Persist intent/nonce BEFORE signing or submission.
        tx = step['tx']
        require(tx['from'] == self.roles[role] and tx.get('to') == target, 'Checkpoint sender/target mismatch')
        require(int(tx['gas'], 16) <= self.args.max_gas and int(tx.get('maxFeePerGas', tx.get('gasPrice')), 16) <= self.args.gas_price_wei,
                'Saved transaction exceeds current gas/fee limits')
        require(int(step['reservedWei']) <= self.args.max_tx_wei and
                sum(int(s['reservedWei']) for s in self.checkpoints.values()) <= self.args.max_total_wei,
                'Saved transactions exceed current spending limits')
        receipt = self.rpc('eth_getTransactionReceipt', [step['hash']]) if step.get('hash') else None
        if not receipt:
            known = self.rpc('eth_getTransactionByHash', [step['hash']]) if step.get('hash') else None
            if not known:
                nonce = self.rpc('eth_getTransactionCount', [tx['from'], 'latest'])
                require(int(nonce, 16) == int(tx['nonce'], 16), 'Checkpoint nonce consumed by an unknown transaction; stop for review')
                require(int(self.rpc('eth_getBalance', [tx['from'], 'latest']), 16) >= int(step['reservedWei']), 'Signer balance below reserved cost')
                # Recheck saved calldata/deadline before (re)submission. A stale deadline
                # fails here without spending gas; never silently reprice/rewrite a signed intent.
                simulation = {k: v for k, v in tx.items() if k != 'nonce'}
                step['feeCheck'] = self.verify_fees(tx)
                self.rpc('eth_estimateGas', [simulation])
                fee_args = ['--priority-gas-price', str(int(tx['maxPriorityFeePerGas'], 16))] if 'maxFeePerGas' in tx else ['--legacy']
                params = ['mktx', *fee_args, '--chain', str(CHAIN), '--nonce', str(int(tx['nonce'], 16)),
                          '--gas-limit', str(int(tx['gas'], 16)), '--gas-price', str(int(tx.get('maxFeePerGas', tx.get('gasPrice')), 16)),
                          '--value', '0', *self.signer(role)]
                if target:
                    params += [target, tx['data']]
                else:
                    params += ['--create', tx['data']]
                raw = cast(*params)
                require(re.fullmatch('0x[0-9a-fA-F]+', raw), 'Unexpected signing response')
                tx_hash = keccak(raw)
                require(not step.get('hash') or step['hash'] == tx_hash, 'Resigned transaction hash differs; stop for review')
                step['hash'] = tx_hash; self.save()
                # A lost response can be resumed with this exact hash/nonce, never a new deployment.
                returned = self.rpc('eth_sendRawTransaction', [raw])
                require(returned.lower() == tx_hash, 'RPC transaction hash mismatch')
                print(f'{label}: submitted {tx_hash}', flush=True)
        receipt = self.wait(step['hash'])
        step['receipt'] = receipt; self.save()
        require(int(receipt['status'], 16) == 1, f"Transaction reverted: {label} {step['hash']} (gas was spent)")
        print(f"{label}: confirmed {step['hash']} gas={int(receipt['gasUsed'], 16)}", flush=True)
        return receipt

    def send(self, label, role, target, signature, *args):
        return self.transact(label, role, target, lambda: calldata(signature, *args), [signature, *map(str, args)])

    def verify_runtime(self, key, artifact_name):
        target = self.state['contracts'][key]
        artifact = self.artifact(artifact_name)
        actual = bytearray.fromhex(self.rpc('eth_getCode', [target, 'latest'])[2:])
        expected = bytearray.fromhex(artifact['deployedBytecode']['object'].removeprefix('0x'))
        require(0 < len(actual) == len(expected) <= 24576, f'{key}: runtime size mismatch')
        for refs in artifact['deployedBytecode'].get('immutableReferences', {}).values():
            for ref in refs:
                start, length = ref['start'], ref['length']; actual[start:start + length] = expected[start:start + length]
        require(actual == expected, f'{key}: deployed runtime mismatch')

    def deploy_contract(self, key, artifact_name, signature, *args):
        code = self.artifact(artifact_name)['bytecode']['object'] + encode(signature, *args)[2:]
        planned = next((tx for tx in self.state.get('deploymentPlan', {}).get('transactions', []) if tx['label'] == 'deploy:' + key), None)
        if planned:
            require(keccak(code) == planned['initCodeHash'], 'Deployment differs from reviewed plan')
        receipt = self.transact('deploy:' + key, 'deployer', None, lambda: code, [keccak(code)])
        if planned:
            require(receipt['contractAddress'].lower() == planned['address'], 'Created contract address differs from reviewed plan')
        self.state['contracts'][key] = receipt['contractAddress'].lower(); self.save()
        self.verify_runtime(key, artifact_name)
        return receipt['contractAddress'].lower()

    def plan(self):
        """Prepare final constructor arguments/addresses before ANY public deployment."""
        require(not self.checkpoints, 'Deployment already started; resume checkpoints instead of generating a new plan')
        fee_check = self.verify_fees()
        account = self.roles['deployer']
        nonce = int(self.rpc('eth_getTransactionCount', [account, 'latest']), 16)
        require(int(self.rpc('eth_getTransactionCount', [account, 'pending']), 16) == nonce, 'Deployer has pending transactions')
        transactions = []
        for offset, key, artifact, sig, args in [
            (0, 'passport', 'passport', 'f(address)', [account]),
            (1, 'demoDollar', 'testToken', 'f(string,string,uint8)', ['Curator Passport DEMO Dollar', 'CPDUSD', 18]),
            (2, 'demoEther', 'testToken', 'f(string,string,uint8)', ['Curator Passport DEMO Ether', 'CPDETH', 18]),
        ]:
            predicted = re.search(r'0x[0-9a-fA-F]{40}', cast('compute-address', account, '--nonce', nonce + offset)).group().lower()
            require(self.rpc('eth_getCode', [predicted, 'latest']) == '0x', 'Planned CREATE address occupied')
            code = self.artifact(artifact)['bytecode']['object'] + encode(sig, *args)[2:]
            transactions.append({'label':'deploy:' + key, 'nonce':nonce + offset, 'address':predicted,
                                 'constructorArgs':args, 'initCodeHash':keccak(code), 'data':code})
        passport = transactions[0]['address']
        args = [INFRA['poolManager'], passport, INFRA['positionManager']]
        code = self.artifact('hook')['bytecode']['object'] + encode('f(address,address,address)', *args)[2:]
        mined = cast('create2', '--ends-with', '0f00', '--deployer', INFRA['factory'], '--init-code-hash', keccak(code), '--no-random', '--threads', '1')
        match = re.search(r'(0x[0-9a-fA-F]{40})\s+(0x[0-9a-fA-F]{64})', mined)
        require(match, 'Could not parse planned Hook salt')
        predicted, salt = match.group(1).lower(), match.group(2)
        require(int(predicted, 16) & 0x3fff == 0x0f00 and self.rpc('eth_getCode', [predicted, 'latest']) == '0x', 'Planned Hook address invalid/occupied')
        transactions.append({'label':'deploy:hook', 'nonce':nonce + 3, 'address':predicted,
                             'constructorArgs':args, 'initCodeHash':keccak(code), 'data':salt + code[2:], 'to':INFRA['factory']})
        for tx in transactions:
            if self.loopback or self.args.allow_rpc_bytecode:
                request = {'from':account, 'data':tx['data'], 'value':'0x0', **self.fee_fields()}
                if tx.get('to'): request['to'] = tx['to']
                gas = int(self.rpc('eth_estimateGas', [request]), 16)
                reserved = ((gas * 120 + 99) // 100) * self.args.gas_price_wei
                require(reserved <= self.args.max_tx_wei and (gas * 120 + 99) // 100 <= self.args.max_gas, 'Planned deployment exceeds per-transaction ceiling')
                tx.update(estimatedGas=gas, reservedWei=str(reserved))
            del tx['data']
        total = sum(int(tx.get('reservedWei', '0')) for tx in transactions)
        balance = int(self.rpc('eth_getBalance', [account, 'latest']), 16)
        if total:
            require(total <= self.args.max_total_wei and total <= balance, 'Plan exceeds cumulative ceiling or deployer balance')
        plan = {'chainId':CHAIN, 'deployer':account, 'startNonce':nonce, 'gasPriceWei':str(self.args.gas_price_wei),
                'maxTotalWei':str(self.args.max_total_wei), 'balanceWei':str(balance),
                'estimatesComplete':all('estimatedGas' in tx for tx in transactions), 'transactions':transactions}
        plan.update(priorityFeeWei=self.args.priority_fee_wei, feeCheck=fee_check, maxGas=self.args.max_gas)
        prior = self.state.get('deploymentPlan')
        if prior:
            require([(t['address'], t['initCodeHash'], t['nonce']) for t in prior['transactions']] ==
                    [(t['address'], t['initCodeHash'], t['nonce']) for t in transactions],
                    'Refreshed plan changes existing addresses, initcode or nonces; stop for review')
        self.state['deploymentPlan'] = plan
        self.state['hookDeployment'] = {'factory':INFRA['factory'], 'salt':salt, 'address':predicted, 'initCodeHash':keccak(code), 'permissionMask':'0x0f00'}
        self.save(); print(json.dumps(plan, indent=2))
        return plan

    def deploy(self):
        require(self.args.broadcast, 'Deployment requires later approval and --broadcast')
        if not self.checkpoints:
            require(self.state.get('deploymentPlan'), 'Run plan and review final constructors, nonce and Hook salt before deploying')
            require(self.state['deploymentPlan']['estimatesComplete'], 'Review a plan with actual estimates before broadcasting (external estimation requires approval)')
            require(self.state['deploymentPlan']['gasPriceWei'] == str(self.args.gas_price_wei) and
                    self.state['deploymentPlan'].get('priorityFeeWei') == self.args.priority_fee_wei and
                    self.state['deploymentPlan']['maxTotalWei'] == str(self.args.max_total_wei), 'Fee/spending settings differ from reviewed plan; regenerate the plan')
            require(int(self.rpc('eth_getTransactionCount', [self.roles['deployer'], 'latest']), 16) == self.state['deploymentPlan']['startNonce'], 'Deployer nonce changed since reviewed plan')
        # Freeze exact deployable artifacts for safe restarts after partial deployment.
        hashes = {k: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for k, p in ARTIFACTS.items()}
        require(not self.state.get('artifactHashes') or self.state['artifactHashes'] == hashes, 'Compiled artifacts changed since deployment started')
        self.state['artifactHashes'] = hashes
        self.state.setdefault('sourceCommit', subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=ROOT, text=True).strip())
        self.save()
        passport = self.deploy_contract('passport', 'passport', 'f(address)', self.roles['deployer'])
        tokens = []
        for key, name, symbol in [('demoDollar', 'Curator Passport DEMO Dollar', 'CPDUSD'), ('demoEther', 'Curator Passport DEMO Ether', 'CPDETH')]:
            target = self.deploy_contract(key, 'testToken', 'f(string,string,uint8)', name, symbol, 18)
            tokens.append({'address': target, 'name': name, 'symbol': symbol, 'decimals': 18})
        self.state['tokens'] = sorted(tokens, key=lambda t: int(t['address'], 16)); self.save()
        code = self.artifact('hook')['bytecode']['object'] + encode('f(address,address,address)', INFRA['poolManager'], passport, INFRA['positionManager'])[2:]
        if 'hookDeployment' not in self.state:
            mined = cast('create2', '--ends-with', '0f00', '--deployer', INFRA['factory'], '--init-code-hash', keccak(code), '--no-random', '--threads', '1')
            match = re.search(r'(0x[0-9a-fA-F]{40})\s+(0x[0-9a-fA-F]{64})', mined)
            require(match, 'Could not parse Hook salt mining result')
            predicted, salt = match.group(1).lower(), match.group(2)
            require(int(predicted, 16) & 0x3fff == 0x0f00, 'Invalid Hook permission mask')
            require(self.rpc('eth_getCode', [predicted, 'latest']) == '0x', 'Mined Hook address is occupied')
            self.state['hookDeployment'] = {'factory': INFRA['factory'], 'salt': salt, 'address': predicted, 'initCodeHash': keccak(code), 'permissionMask': '0x0f00'}
            self.save()
        h = self.state['hookDeployment']
        require(keccak(code) == h['initCodeHash'], 'Hook initcode changed')
        if 'deploy:hook' not in self.checkpoints:
            require(self.rpc('eth_getCode', [h['address'], 'latest']) == '0x', 'Hook address occupied before submission')
        self.transact('deploy:hook', 'deployer', INFRA['factory'], lambda: h['salt'] + code[2:], [h['initCodeHash'], h['salt']])
        self.state['contracts']['hook'] = h['address']; self.save()
        self.verify_deployment()
        self.export()

    def verify_deployment(self):
        contracts = self.state['contracts']
        require(self.state.get('artifactHashes') ==
                {k: hashlib.sha256((ROOT / p).read_bytes()).hexdigest() for k, p in ARTIFACTS.items()},
                'Compiled artifacts changed since deployment; restore the original build before resuming')
        require('hook' in contracts and len(self.state['tokens']) == 2, 'Deploy first')
        for key in ['passport', 'hook']:
            self.verify_runtime(key, key)
        for key in ['demoDollar', 'demoEther']:
            self.verify_runtime(key, 'testToken')
        for sig, expected in [('poolManager()', INFRA['poolManager']), ('positionManager()', INFRA['positionManager']), ('passport()', contracts['passport'])]:
            require(address(self.read_words(contracts['hook'], sig)[0]) == expected, 'Hook immutable mismatch')
        require(address(self.read_words(contracts['passport'], 'admin()')[0]) == self.roles['deployer'], 'Passport admin mismatch')
        require(uint(self.read_words(contracts['passport'], 'verifiers(address)', self.roles['deployer'])[0]) == 1, 'Initial verifier mismatch')

    def key(self):
        key = self.pool()['key']
        return '(' + ','.join(str(key[k]) for k in ['currency0', 'currency1', 'fee', 'tickSpacing', 'hooks']) + ')'

    def pool(self):
        tokens = self.state['tokens']; require(len(tokens) == 2, 'Deploy first')
        key = {'currency0': tokens[0]['address'], 'currency1': tokens[1]['address'], 'fee': 3000, 'tickSpacing': 60, 'hooks': self.state['contracts']['hook']}
        raw = '(' + ','.join(str(key[k]) for k in ['currency0', 'currency1', 'fee', 'tickSpacing', 'hooks']) + ')'
        return {'key': key, 'poolId': keccak(encode(f'f({POOL_TYPE})', raw)), 'tickLower': -120, 'tickUpper': 120, 'initialSqrtPriceX96': str(2**96)}

    def now(self):
        return int(self.rpc('eth_getBlockByNumber', ['latest', False])['timestamp'], 16)

    def approve_tokens(self, role):
        for token in self.state['tokens']:
            target = token['address']; label = f'allowance:{role}:{target}'
            self.send(label + ':erc20', role, target, 'approve(address,uint256)', INFRA['permit2'], 10**20)
            self.transact(label + ':permit2', role, INFRA['permit2'],
                          lambda: calldata('approve(address,address,uint160,uint48)', target, INFRA['positionManager'], 10**20, self.now() + 7 * 86400),
                          [target, INFRA['positionManager'], str(10**20), '7 days'])

    def curator_id(self, key):
        c = next((c for c in self.state['curators'] if c['key'] == key), None)
        require(c is not None, 'Unknown curator; initialize first')
        return c['curatorId']

    def initialize(self):
        require(self.args.broadcast, 'Initialization requires later approval and --broadcast')
        self.verify_deployment()
        self.send('initialize:pool', 'deployer', INFRA['poolManager'], f'initialize({POOL_TYPE},uint160)', self.key(), 2**96)
        passport = self.state['contracts']['passport']
        self.state['curators'] = []
        for c in self.config['curators']:
            key, identity, manager = c['key'], c['identityRole'], c['managerRole']
            self.send(f'register:{key}', identity, passport, 'registerCurator()')
            curator = self.read(passport, 'walletToCuratorId(address)', self.roles[identity])
            self.send(f'verify:{key}', 'deployer', passport, 'verifyCurator(bytes32)', curator)
            if identity != manager:
                self.send(f'authorize:{key}', identity, passport, 'authorizeWallet(address)', self.roles[manager])
                self.send(f'accept:{key}', manager, passport, 'acceptWalletAuthorization(bytes32)', curator)
            self.state['curators'].append({**c, 'curatorId': curator, 'identityWallet': self.roles[identity], 'presentationMetadataVerified': False})
        self.save()
        payers = sorted({'lp', *(c['managerRole'] for c in self.config['curators'])})
        for role in payers:
            for token in self.state['tokens']:
                self.send(f'fund:{role}:{token["address"]}', 'deployer', token['address'], 'mint(address,uint256)', self.roles[role], 10**21)
            self.approve_tokens(role)
        for c in self.config['curators']:
            key = c['key']; curator = self.curator_id(key)
            self.activity('mint', key, 'lp', 10**18, None)
            token_id = self.state['positions'][key]['tokenId']
            self.send(f'enroll:{key}', 'lp', passport, 'enrollPosition(address,uint256,bytes32)', INFRA['positionManager'], token_id, curator)
            self.send(f'approve-nft:{key}', 'lp', INFRA['positionManager'], 'approve(address,uint256)', self.roles[c['managerRole']], token_id)
            self.activity('add', key, c['managerRole'], 2 * 10**17, curator, operation_id=f'seed-add:{key}')
            self.activity('remove', key, c['managerRole'], 10**17, curator, operation_id=f'seed-remove:{key}')
        self.activity('mint', 'available', 'lp', 10**18, None)
        self.state['initialized'] = True; self.save(); self.export()

    def quote_limits(self, kind, amount):
        # Read actual pool price; principal formulas use Q96 and tick endpoints.
        # This MVP pool uses fixed ticks -120/120 and 18-decimal demo tokens only.
        slot = keccak(encode('f(bytes32,uint256)', self.pool()['poolId'], 6))
        sqrtp = uint(self.read_words(INFRA['poolManager'], 'extsload(bytes32)', slot)[0]) & (2**160 - 1)
        require(sqrtp > 0, 'Pool not initialized')
        # Exact TickMath endpoints, independently checked against Solidity in tests.
        lower, upper = 78754240422856966435523493930, 79704936542881920863903188246
        p = min(max(sqrtp, lower), upper); q96 = 2**96
        n0, d0 = amount * (upper - p) * q96, upper * p
        n1, d1 = amount * (p - lower), q96
        if kind in ('mint', 'add'):
            principal = [(n0 + d0 - 1) // d0, (n1 + d1 - 1) // d1]
            limits = [(v * (10000 + self.args.slippage_bps) + 9999) // 10000 + 2 for v in principal]
        else:
            principal = [n0 // d0, n1 // d1]
            limits = [v * (10000 - self.args.slippage_bps) // 10000 for v in principal]
            require(all(v == 0 or limit > 0 for v, limit in zip(principal, limits)), 'Removal too small for meaningful slippage bounds')
        require(all(0 <= n < 2**128 for n in limits), 'Token amount exceeds uint128')
        return limits

    def activity(self, kind, position, role, amount, curator, operation_id=None):
        require(kind in ('mint', 'add', 'remove') and amount > 0, 'Invalid liquidity action')
        label = 'mint:' + position if kind == 'mint' else operation_id
        require(label, 'A unique --operation-id is required for activity')
        pm = INFRA['positionManager']; token_id = None
        if kind != 'mint':
            require(position in self.state['positions'], 'Unknown position')
            token_id = self.state['positions'][position]['tokenId']
            require(address(self.read_words(pm, 'ownerOf(uint256)', token_id)[0]) == self.roles['lp'], 'LP no longer owns NFT')
            if curator:
                e = self.read_words(self.state['contracts']['passport'], 'getEnrollment(bytes32)', self.position_key(token_id))
                require('0x' + e[0] == curator and address(e[1]) == self.roles['lp'] and uint(e[3]) == 1, 'Invalid current curator enrollment')
        def build():
            limits = self.quote_limits(kind, amount)
            intent = '0x'
            if curator:
                e = self.read_words(self.state['contracts']['passport'], 'getEnrollment(bytes32)', self.position_key(token_id))
                intent = encode('f(bytes32,uint64)', curator, uint(e[2]))
            if kind == 'mint':
                param = encode(f'f({POOL_TYPE},int24,int24,uint256,uint128,uint128,address,bytes)', self.key(), -120, 120, amount, *limits, self.roles['lp'], intent)
                action = '02'
            else:
                param = encode('f(uint256,uint256,uint128,uint128,bytes)', token_id, amount, *limits, intent)
                action = '00' if kind == 'add' else '01'
            params = [param, *[encode('f(address)', t['address']) for t in self.state['tokens']]]
            plan = encode('f(bytes,bytes[])', '0x' + action + '1212', '[' + ','.join(params) + ']')
            return calldata('modifyLiquidities(bytes,uint256)', plan, self.now() + self.args.deadline_seconds)
        receipt = self.transact(label, role, pm, build, [kind, position, str(amount), curator, self.args.slippage_bps])
        if kind == 'mint':
            token_id = extract_mint_id(receipt, pm, self.roles['lp'])
            self.state['positions'][position] = {'tokenId': str(token_id), 'owner': self.roles['lp'], 'curatorId': curator, 'mintTransaction': receipt['transactionHash']}
            self.save()
        expected_kind = 0 if curator else 1
        evidence = self.decode_activity(receipt)
        require(len(evidence) == 1, 'Expected one Hook activity record')
        a = evidence[0]
        require(a['operator'] == self.roles[role] and a['tokenId'] == str(token_id), 'Activity operator/token mismatch')
        require(a['liquidityDelta'] == str(amount if kind in ('mint', 'add') else -amount), 'Activity delta mismatch')
        require(a['activityType'] == (0 if kind in ('mint', 'add') else 1) and a['attributionType'] == expected_kind, 'Activity classification mismatch')
        if curator:
            require(a['curatorId'] == curator and int(a['enrollmentVersion']) > 0, 'Missing strict curator attribution')
            # Read state at the actual execution block, rather than a later enrollment.
            enrollment = self.rpc('eth_call', [{'to': self.state['contracts']['passport'],
                'data': calldata('getEnrollment(bytes32)', self.position_key(token_id))}, receipt['blockNumber']])
            require(int(a['enrollmentVersion']) == uint(words(enrollment)[2]), 'Activity enrollment version mismatch')
        # In this direct-wallet plan all settlement goes to/from the signing EOA.
        # Compare both execution deltas with genuine ERC20 receipt transfers.
        transfer_topic = keccak('Transfer(address,address,uint256)')
        for token, field in zip(self.state['tokens'], ['amount0', 'amount1']):
            net = 0
            for log in receipt['logs']:
                if log['address'].lower() != token['address'] or len(log['topics']) != 3 or log['topics'][0] != transfer_topic:
                    continue
                value = int(log['data'], 16)
                if address(log['topics'][2][2:]) == self.roles[role]: net += value
                if address(log['topics'][1][2:]) == self.roles[role]: net -= value
            require(net == int(a[field]), f'Hook {field} differs from actual token settlement')
        self.checkpoints[label]['activity'] = evidence; self.save()
        return evidence

    def position_key(self, token_id):
        return keccak(encode('f(uint256,address,uint256)', CHAIN, INFRA['positionManager'], token_id))

    def decode_activity(self, receipt):
        names = ['operator', 'activityType', 'liquidityDelta', 'tickLower', 'tickUpper', 'enrollmentVersion', 'poolId', 'amount0', 'amount1', 'feesAccrued0', 'feesAccrued1', 'attributionType']
        bits = {'liquidityDelta': 256, 'tickLower': 24, 'tickUpper': 24, 'amount0': 128, 'amount1': 128, 'feesAccrued0': 128, 'feesAccrued1': 128}
        events = []
        for log in receipt['logs']:
            if log['address'].lower() != self.state['contracts']['hook'] or log['topics'][0] != keccak(EVENT_SIGNATURE):
                continue
            data = words(log['data']); require(len(log['topics']) == 4 and len(data) == 12, 'Unexpected Hook event ABI')
            a = {'curatorId': log['topics'][1], 'positionKey': log['topics'][2], 'tokenId': str(uint(log['topics'][3]))}
            for name, word in zip(names, data):
                a[name] = address(word) if name == 'operator' else '0x' + word if name == 'poolId' else signed(word, bits[name]) if name in bits else uint(word)
                if name in ['liquidityDelta', 'enrollmentVersion', 'amount0', 'amount1', 'feesAccrued0', 'feesAccrued1']:
                    a[name] = str(a[name])
            require(a['positionKey'] == self.position_key(a['tokenId']) and a['poolId'] == self.pool()['poolId'], 'Hook event position/pool mismatch')
            require(a['tickLower'] == -120 and a['tickUpper'] == 120 and int(a['liquidityDelta']) != 0, 'Hook event range/delta mismatch')
            if a['attributionType'] != 0:
                require(a['curatorId'] == ZERO32 and a['enrollmentVersion'] == '0', 'False curator attribution')
            a.update(transactionHash=receipt['transactionHash'], blockHash=receipt['blockHash'], blockNumber=int(receipt['blockNumber'], 16), logIndex=int(log['logIndex'], 16))
            a['eventId'] = f"{CHAIN}:{a['transactionHash']}:{a['logIndex']}"
            events.append(a)
        return events

    def export(self):
        self.verify_deployment()
        require('hook' in self.state['contracts'], 'Deploy first')
        abi_paths, abi_hashes = {}, {}
        for name in [*ARTIFACTS, 'permit2']:
            if name == 'permit2':
                files = sorted((ROOT / 'out/IAllowanceTransfer.sol').glob('IAllowanceTransfer*.json'))
                require(files, 'Permit2 ABI artifact missing'); abi = json.loads(files[0].read_text())['abi']
            else:
                abi = self.artifact(name)['abi']
            path = self.output / 'abis' / (name + '.json'); atomic_json(path, abi)
            abi_paths[name] = 'abis/' + path.name; abi_hashes[name] = hashlib.sha256(path.read_bytes()).hexdigest()
        txs = []
        evidence = []
        for label, step in self.checkpoints.items():
            r = step.get('receipt')
            if not r:
                continue
            txs.append({'label': label, 'hash': r['transactionHash'], 'blockHash': r['blockHash'], 'blockNumber': int(r['blockNumber'], 16), 'status': int(r['status'], 16), 'gasUsed': int(r['gasUsed'], 16)})
            evidence.extend(step.get('activity', []))
        require(txs, 'No confirmed deployment receipts')
        manifest = {'schemaVersion': 1, 'sourceCommit': self.state['sourceCommit'],
                    'network': {'chainId': CHAIN, 'name': 'Ethereum Sepolia', 'rpcUrl': PUBLIC_RPC, 'localOnly': False},
                    'deploymentBlock': min(t['blockNumber'] for t in txs), 'contracts': self.state['contracts'],
                    'roles': self.roles, 'tokens': self.state['tokens'], 'pool': self.pool(), 'curators': self.state['curators'],
                    'positions': self.state['positions'], 'transactions': txs, 'abiPaths': abi_paths, 'abiSha256': abi_hashes,
                    'hookDeployment': self.state['hookDeployment'], 'infrastructureCodeHashes': CODE_HASHES,
                    'initialized': self.state.get('initialized', False)}
        atomic_json(self.output / 'manifest.json', manifest)
        atomic_json(self.output / 'evidence.json', {'chainId': CHAIN, 'events': evidence})
        gas = sum(t['gasUsed'] for t in txs)
        print(f'Public manifest exported; confirmed gas={gas}; reserved ceiling wei={sum(int(s["reservedWei"]) for s in self.checkpoints.values())}')


def extract_mint_id(receipt, pm, owner):
    topic = keccak('Transfer(address,address,uint256)')
    ids = [uint(log['topics'][3]) for log in receipt['logs'] if log['address'].lower() == pm.lower()
           and len(log['topics']) == 4 and log['topics'][0] == topic and log['topics'][1] == ZERO32
           and address(log['topics'][2][2:]) == owner.lower()]
    require(len(ids) == 1 and ids[0] > 0, 'Expected exactly one PositionManager NFT mint to configured LP')
    return ids[0]


def parser():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('command', choices=['preflight', 'plan', 'deploy', 'initialize', 'add', 'remove', 'exit', 'export'])
    p.add_argument('--accounts', required=True, help='Public role/curator JSON, see deployments/sepolia/accounts.example.json')
    p.add_argument('--broadcast', action='store_true', help='Only after explicit L8.2B approval')
    p.add_argument('--allow-rpc-bytecode', action='store_true', help='Explicit approval to send calldata/initcode to external RPC estimation')
    p.add_argument('--gas-price-wei', type=int, default=1_000_000_000, help='Fixed legacy fee; also the fee ceiling')
    p.add_argument('--priority-fee-wei', type=int, help='Use EIP-1559 with this priority fee and --gas-price-wei as maxFeePerGas')
    p.add_argument('--max-gas', type=int, default=3_000_000)
    p.add_argument('--max-tx-wei', type=int, default=10**16)
    p.add_argument('--max-total-wei', type=int, default=10**17, help='Cumulative reserved gas*fee across all checkpoints')
    p.add_argument('--confirmations', type=int, default=2)
    p.add_argument('--timeout', type=int, default=600)
    p.add_argument('--poll-seconds', type=float, default=3)
    p.add_argument('--slippage-bps', type=int, default=100)
    p.add_argument('--deadline-seconds', type=int, default=600)
    p.add_argument('--position', default='atlas')
    p.add_argument('--curator', default='atlas')
    p.add_argument('--amount', type=int, default=10**16, help='Liquidity units, not token units')
    p.add_argument('--operation-id', help='Unique checkpoint name; repeat it to resume the SAME action')
    return p


def main():
    args = parser().parse_args()
    require(all(x > 0 for x in [args.gas_price_wei, args.max_gas, args.max_tx_wei, args.max_total_wei, args.confirmations, args.timeout, args.poll_seconds]), 'Limits/timeouts must be positive')
    require(args.priority_fee_wei is None or 0 <= args.priority_fee_wei <= args.gas_price_wei, 'Invalid EIP-1559 priority fee')
    require(1 <= args.slippage_bps <= 500 and 60 <= args.deadline_seconds <= 1800, 'Slippage must be 1..500 bps; deadline 60..1800 seconds')
    lock_path = ROOT / 'deployments/.sepolia-state/runner.lock'; lock_path.parent.mkdir(parents=True, exist_ok=True)
    with lock_path.open('w') as lock:
        try: fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError: raise RuntimeError('Another Sepolia runner holds the deployment lock') from None
        runner = Runner(args); runner.preflight()
        if args.command == 'preflight':
            return
        if args.command in ('add', 'remove', 'exit'):
            require(args.operation_id and not args.operation_id.startswith(('deploy:', 'mint:', 'seed-', 'register:', 'verify:', 'fund:', 'allowance:', 'enroll:', 'approve-', 'initialize:', 'accept:', 'authorize:')), 'Use a unique activity --operation-id')
            c = next((c for c in runner.config['curators'] if c['key'] == args.curator), None)
            require(c, 'Unknown curator')
            role, curator, amount = c['managerRole'], runner.curator_id(args.curator), args.amount
            if args.command == 'exit':
                role, curator = 'lp', None
                token_id = runner.state['positions'][args.position]['tokenId']
                amount = uint(runner.read_words(INFRA['positionManager'], 'getPositionLiquidity(uint256)', token_id)[0])
                prior = runner.checkpoints.get(args.operation_id)
                if prior: amount = int(prior['context']['intent'][2])
            runner.activity('add' if args.command == 'add' else 'remove', args.position, role, amount, curator, args.operation_id)
            runner.export()
        else:
            getattr(runner, args.command)()


if __name__ == '__main__':
    try: main()
    except (RuntimeError, OSError, ValueError, KeyError):
        # RuntimeErrors are authored/sanitized above; never dump provider/config internals.
        error = sys.exception()
        print('Sepolia runner: ' + (str(error) if isinstance(error, RuntimeError) else 'Local configuration/artifact error; inspect privately'), file=sys.stderr)
        sys.exit(1)
