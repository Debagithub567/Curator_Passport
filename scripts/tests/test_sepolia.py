"""Offline safety/recovery tests. No public endpoint or real signing is used."""
import copy
import json
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sepolia as s

EXAMPLE = s.ROOT / 'deployments/sepolia/accounts.example.json'


class SafetyTests(unittest.TestCase):
    def test_membership_invariant(self):
        config = json.loads(EXAMPLE.read_text())
        s.validate_config(config)
        config['curators'][1]['managerRole'] = 'manager'
        with self.assertRaisesRegex(RuntimeError, 'two curators'):
            s.validate_config(config)
        config = json.loads(EXAMPLE.read_text()); config['curators'][0]['key'] = 'available'
        with self.assertRaisesRegex(RuntimeError, 'reserved'):
            s.validate_config(config)

    def test_reject_anvil_accounts_and_secret_config(self):
        config = json.loads(EXAMPLE.read_text())
        config['roles']['lp'] = next(iter(s.ANVIL))
        with self.assertRaisesRegex(RuntimeError, 'Anvil'):
            s.validate_config(config)
        config = json.loads(EXAMPLE.read_text()); config['privateKey'] = 'never'
        with self.assertRaisesRegex(RuntimeError, 'secret fields'):
            s.validate_config(config)

    def test_receipt_token_id_is_not_predicted(self):
        pm, owner = s.INFRA['positionManager'], '0x' + '33' * 20
        log = {'address': pm, 'topics': [s.keccak('Transfer(address,address,uint256)'), s.ZERO32,
                                        '0x' + owner[2:].rjust(64, '0'), '0x' + hex(927345)[2:].rjust(64, '0')]}
        self.assertEqual(s.extract_mint_id({'logs': [log]}, pm, owner), 927345)
        with self.assertRaises(RuntimeError): s.extract_mint_id({'logs': [log, log]}, pm, owner)
        with self.assertRaises(RuntimeError): s.extract_mint_id({'logs': [log]}, pm, s.ZERO)

    def test_factory_identity_hash(self):
        self.assertEqual(s.keccak(s.FACTORY_RUNTIME), s.CODE_HASHES['factory'])

    def test_rpc_methods_and_bytecode_egress_are_guarded(self):
        runner = object.__new__(s.Runner)
        runner.args = s.parser().parse_args(['preflight', '--accounts', str(EXAMPLE)])
        runner.loopback = False
        for method in ['anvil_setCode', 'anvil_setBalance', 'anvil_reset', 'evm_snapshot', 'eth_sendTransaction']:
            with self.assertRaisesRegex(RuntimeError, 'not permitted'): runner.rpc(method)
        with self.assertRaisesRegex(RuntimeError, 'Broadcast disabled'): runner.rpc('eth_sendRawTransaction', ['0x'])
        with self.assertRaisesRegex(RuntimeError, 'explicit'): runner.rpc('eth_estimateGas', [{'data': '0x'}])

    def test_default_never_submits_or_signs(self):
        runner = object.__new__(s.Runner)
        runner.args = s.parser().parse_args(['deploy', '--accounts', str(EXAMPLE)])
        with self.assertRaisesRegex(RuntimeError, 'approval'): runner.deploy()
        with self.assertRaisesRegex(RuntimeError, 'approval'): runner.initialize()
        with self.assertRaisesRegex(RuntimeError, 'approval'): runner.transact('x', 'lp', s.ZERO, lambda: '0x', [])


class RecoveryTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.config = json.loads(EXAMPLE.read_text())
        self.account_file = self.root / 'accounts.json'; self.account_file.write_text(json.dumps(self.config))
        self.patch = patch.object(s, 'ROOT', self.root); self.patch.start(); self.addCleanup(self.patch.stop)
        self.args = s.parser().parse_args(['deploy', '--accounts', str(self.account_file), '--broadcast', '--confirmations', '1'])
        with patch.dict(s.os.environ, {'SEPOLIA_RPC_URL': 'http://127.0.0.1:1'}): self.r = s.Runner(self.args)
        self.sent = []; self.receipts = {}; self.fail_response = False; self.mined = True
        self.original_cast = s.cast
        self.r.rpc = self.rpc
        self.r.signer = lambda role: []
        self.hash = s.keccak('0xcafe')
        self.cast_patch = patch.object(s, 'cast', return_value='0xcafe'); self.cast_patch.start(); self.addCleanup(self.cast_patch.stop)

    def rpc(self, method, params=None):
        if method == 'eth_getCode': return '0x'
        if method == 'eth_estimateGas': return hex(100000)
        if method == 'eth_getBalance': return hex(10**20)
        if method == 'eth_getTransactionCount': return '0x0'
        if method == 'eth_getTransactionReceipt': return self.receipts.get(params[0])
        if method == 'eth_getTransactionByHash': return None
        if method == 'eth_sendRawTransaction':
            # The hash MUST already be durable when the provider receives submission.
            saved = json.loads(self.r.state_path.read_text())
            self.assertEqual(saved['steps']['test']['hash'], self.hash)
            self.sent.append(params[0])
            if self.mined:
                self.receipts[self.hash] = {'transactionHash': self.hash, 'blockHash': '0x' + 'ab'*32,
                                            'blockNumber': '0x1', 'gasUsed': hex(90000), 'status': '0x1'}
            if self.fail_response: raise RuntimeError('lost RPC response')
            return self.hash
        if method == 'eth_blockNumber': return '0x2'
        if method == 'eth_getBlockByNumber': return {'hash': '0x' + 'ab'*32, 'number': '0x2', 'baseFeePerGas': hex(100)}
        if method == 'eth_maxPriorityFeePerGas': return hex(10)
        raise AssertionError(method)

    def transact(self, intent='same'):
        return self.r.transact('test', 'lp', s.INFRA['positionManager'], lambda: '0x1234', intent)

    def test_resume_mined_after_lost_response_never_duplicates(self):
        self.fail_response = True
        with self.assertRaisesRegex(RuntimeError, 'lost'): self.transact()
        self.fail_response = False
        receipt = self.transact()
        self.assertEqual(receipt['status'], '0x1'); self.assertEqual(len(self.sent), 1)
        self.transact(); self.assertEqual(len(self.sent), 1)
        self.assertEqual(self.r.state_path.stat().st_mode & 0o777, 0o600)

    def test_missing_submission_reuses_exact_hash_and_nonce(self):
        self.mined = False; self.fail_response = True
        with self.assertRaises(RuntimeError): self.transact()
        self.mined = True; self.fail_response = False
        self.transact(); self.assertEqual(self.sent, ['0xcafe', '0xcafe'])
        with self.assertRaisesRegex(RuntimeError, 'intent changed'): self.transact('different')

    def test_caps_stop_before_signing_or_send(self):
        self.args.max_tx_wei = 1
        with self.assertRaisesRegex(RuntimeError, 'max-tx'): self.transact()
        self.assertEqual(self.sent, [])
        self.args.max_tx_wei = 10**16; self.args.max_total_wei = 1
        with self.assertRaisesRegex(RuntimeError, 'Cumulative'): self.transact()
        self.assertEqual(self.sent, [])

    def test_eip1559_insufficient_base_or_priority_stops_before_signing(self):
        self.args.priority_fee_wei = 20; self.args.gas_price_wei = 219
        with self.assertRaisesRegex(RuntimeError, 'current base fee'): self.transact()
        self.args.gas_price_wei = 250; self.args.priority_fee_wei = 9
        with self.assertRaisesRegex(RuntimeError, 'priority fee'): self.transact()
        self.assertEqual(self.sent, []); self.assertEqual(self.r.checkpoints, {})

    def test_eip1559_signing_and_reservation_use_maximum_fee(self):
        self.args.priority_fee_wei = 20; self.args.gas_price_wei = 250
        self.transact()
        step = self.r.checkpoints['test']
        self.assertEqual(step['reservedWei'], str(120000 * 250))
        self.assertEqual(step['tx']['type'], '0x2'); self.assertNotIn('gasPrice', step['tx'])
        args = s.cast.call_args.args
        self.assertIn('--priority-gas-price', args); self.assertNotIn('--legacy', args)
        self.assertEqual(step['feeCheck']['baseFeePerGas'], '100')

    def test_saved_eip1559_fees_rechecked_before_resubmission(self):
        self.args.priority_fee_wei = 20; self.args.gas_price_wei = 250
        self.mined = False; self.fail_response = True
        with self.assertRaisesRegex(RuntimeError, 'lost'): self.transact()
        original_rpc = self.r.rpc
        def higher_base(method, params=None):
            if method == 'eth_getBlockByNumber': return {'baseFeePerGas': hex(1000), 'number': '0x3'}
            return original_rpc(method, params)
        self.r.rpc = higher_base
        with self.assertRaisesRegex(RuntimeError, 'current base fee'): self.transact()
        self.assertEqual(len(self.sent), 1)

    def test_plan_mines_final_hook_and_estimates_without_signing(self):
        original = Path(__file__).resolve().parents[2]
        (self.root / 'out').symlink_to(original / 'out')
        with patch.object(s, 'cast', self.original_cast):
            plan = self.r.plan()
        self.assertTrue(plan['estimatesComplete'])
        self.assertEqual([tx['nonce'] for tx in plan['transactions']], [0, 1, 2, 3])
        hook = plan['transactions'][3]
        self.assertEqual(int(hook['address'], 16) & 0x3fff, 0x0f00)
        self.assertEqual(hook['constructorArgs'][1], plan['transactions'][0]['address'])
        self.assertTrue(all('data' not in tx for tx in plan['transactions']))
        self.assertEqual(self.sent, [])

    def test_failed_receipt_stops_without_duplicate(self):
        self.transact(); self.receipts[self.hash]['status'] = '0x0'
        self.r.checkpoints['test'].pop('receipt')
        with self.assertRaisesRegex(RuntimeError, 'reverted'): self.transact()
        with self.assertRaisesRegex(RuntimeError, 'Previously failed'): self.transact()
        self.assertEqual(len(self.sent), 1)

    def test_public_export_excludes_operational_state(self):
        # Real ABI exports and manifest field allowlisting; public URL is fixed.
        original = Path(__file__).resolve().parents[2]
        (self.root / 'out').symlink_to(original / 'out')
        self.r.verify_deployment = lambda: None
        self.r.state.update(sourceCommit='abc', tokens=[{'address': '0x'+'11'*20}, {'address': '0x'+'22'*20}],
                            hookDeployment={'salt': s.ZERO32})
        self.r.state['contracts']['hook'] = '0x'+'66'*20
        self.transact()
        self.r.export()
        manifest = (self.r.output / 'manifest.json').read_text()
        for forbidden in ['password', 'keystore', 'reservedWei', 'estimatedGas', '127.0.0.1', 'secret']:
            self.assertNotIn(forbidden, manifest)
        data = json.loads(manifest)
        self.assertEqual(data['network']['rpcUrl'], s.PUBLIC_RPC)
        for key, path in data['abiPaths'].items():
            self.assertEqual(s.hashlib.sha256((self.r.output / path).read_bytes()).hexdigest(), data['abiSha256'][key])


if __name__ == '__main__': unittest.main()
