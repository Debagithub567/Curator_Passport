#!/usr/bin/env python3
"""Opt-in signed-runner smoke test on a NEW disposable Anvil fork, never the demo node.

The upstream proxy permits only public reads. All signing, estimates, funding and
transactions stay inside the child Anvil process. Temporary random keystores are deleted.
"""
import collections
import contextlib
import http.server
import json
import os
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import threading
import time
import shutil
import urllib.request
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import sepolia as s


def port():
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0)); return sock.getsockname()[1]


def main():
    upstream = os.environ.get('SEPOLIA_RPC_URL', '')
    s.require(upstream.startswith('https://'), 'Provide an HTTPS SEPOLIA_RPC_URL for public state reads')
    upstream_methods = collections.Counter()
    class Proxy(http.server.BaseHTTPRequestHandler):
        def log_message(self, *_): pass
        def do_POST(self):
            body = self.rfile.read(int(self.headers['Content-Length']))
            payload = json.loads(body)
            calls = payload if isinstance(payload, list) else [payload]
            for call in calls:
                method = call['method']
                if not (method.startswith('eth_get') or method in {'eth_chainId', 'eth_blockNumber', 'net_version', 'web3_clientVersion'}):
                    self.send_error(403); return
                upstream_methods[method] += 1
            for attempt in range(3):
                try:
                    request = urllib.request.Request(upstream, body, {'Content-Type': 'application/json'})
                    with urllib.request.urlopen(request, timeout=45) as response: data = response.read()
                    self.send_response(200); self.end_headers(); self.wfile.write(data)
                    return
                except (BrokenPipeError, ConnectionResetError): return
                except Exception:
                    if attempt < 2: time.sleep(0.3 * 2**attempt)
            try: self.send_error(502)
            except (BrokenPipeError, ConnectionResetError): pass
    proxy = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Proxy)
    threading.Thread(target=proxy.serve_forever, daemon=True).start()
    fork_port = port(); local = f'http://127.0.0.1:{fork_port}'
    with tempfile.TemporaryDirectory(prefix='curator-sepolia-fork-') as temporary:
        temp = Path(temporary); root = temp / 'repo'; root.mkdir()
        (root / 'out').symlink_to(s.ROOT / 'out')
        (root / '.git').symlink_to(s.ROOT / '.git')
        node_log = (temp / 'anvil.log').open('w')
        block_args = [] if os.environ.get('SEPOLIA_FORK_BLOCK') == 'latest' else ['--fork-block-number', os.environ.get('SEPOLIA_FORK_BLOCK', '12262297')]
        process = subprocess.Popen(['anvil', '--host', '127.0.0.1', '--port', str(fork_port), '--accounts', '0',
                                    '--chain-id', str(s.CHAIN), '--hardfork', 'cancun', '--fork-url', f'http://127.0.0.1:{proxy.server_port}',
                                    *block_args, '--silent'], stdout=node_log, stderr=node_log)
        def rpc(method, params=None):
            for attempt in range(3):
                request = urllib.request.Request(local, json.dumps({'jsonrpc':'2.0','id':1,'method':method,'params':params or []}).encode(), {'Content-Type':'application/json'})
                result = json.load(urllib.request.urlopen(request, timeout=60))
                if 'error' not in result: return result['result']
                time.sleep(0.3 * 2**attempt)
            raise RuntimeError(f'Isolated fork RPC failed: {method} code={result["error"].get("code")}')
        try:
            for _ in range(120):
                try:
                    if int(rpc('eth_chainId'), 16) == s.CHAIN: break
                except Exception: time.sleep(0.5)
            else: raise RuntimeError('Disposable fork did not start')
            print('Disposable fork started; upstream proxy blocks submissions, estimates and eth_call.', flush=True)
            fork_block = int(rpc('eth_blockNumber'), 16)
            config = json.loads((s.ROOT / 'deployments/sepolia/accounts.example.json').read_text())
            env = {'SEPOLIA_RPC_URL': local}
            for role in config['roles']:
                keydir = temp / ('key-' + role); keydir.mkdir(mode=0o700)
                secret = os.urandom(24).hex(); password_file = temp / ('pass-' + role)
                password_file.write_text(secret); password_file.chmod(0o600)
                child_env = {k: v for k, v in os.environ.items() if not k.startswith(('ETH_', 'CAST_', 'TEMPO_'))}
                child_env['CAST_PASSWORD'] = secret
                result = subprocess.run(['cast', 'wallet', 'new', str(keydir), role, '--eoa'], env=child_env, capture_output=True, text=True)
                s.require(result.returncode == 0, 'Temporary keystore creation failed')
                key = keydir / role; key.chmod(0o600)
                account = s.cast('wallet', 'address', '--keystore', key, '--password-file', password_file).lower()
                config['roles'][role] = account
                env['CURATOR_KEYSTORE_' + role.upper()] = str(key)
                env['CURATOR_PASSWORD_FILE_' + role.upper()] = str(password_file)
                # Only the ephemeral child fork URL is accessible here; never use the public endpoint.
                rpc('anvil_setBalance', [account, hex(10**19)])
            accounts = temp / 'accounts.json'; accounts.write_text(json.dumps(config))
            def runner(command, *options):
                args = s.parser().parse_args([command, '--accounts', str(accounts), '--broadcast', '--confirmations', '1', '--poll-seconds', '0.1', '--max-gas', '6000000', *options])
                r = s.Runner(args); r.preflight(); return r
            with patch.object(s, 'ROOT', root), patch.dict(os.environ, env):
                r = runner('deploy'); r.plan(); r.deploy()
                deployment_gas = sum(int(t['receipt']['gasUsed'], 16) for t in r.checkpoints.values())
                r = runner('initialize'); r.initialize()
                before = {a: rpc('eth_getTransactionCount', [a, 'latest']) for a in config['roles'].values()}
                r = runner('initialize'); r.initialize()  # Must not duplicate mints/registrations/activity.
                assert before == {a: rpc('eth_getTransactionCount', [a, 'latest']) for a in before}
                assert len(r.state['curators']) == 2 and len(r.state['positions']) == 3
                available = r.state['positions']['available']['tokenId']
                enrollment = r.read_words(r.state['contracts']['passport'], 'getEnrollment(bytes32)', r.position_key(available))
                assert s.uint(enrollment[3]) == 0
                init_gas = sum(int(t['receipt']['gasUsed'], 16) for t in r.checkpoints.values()) - deployment_gas
                # Signed live activity and full owner exit, both resumable.
                r.activity('add', 'atlas', 'manager', 10**16, r.curator_id('atlas'), 'demo-add')
                r.activity('remove', 'atlas', 'manager', 10**16, r.curator_id('atlas'), 'demo-remove')
                r.send('demo-revoke', 'identity', r.state['contracts']['passport'], 'revokeWallet(address)', r.roles['manager'])
                token_id = r.state['positions']['atlas']['tokenId']
                amount = s.uint(r.read_words(s.INFRA['positionManager'], 'getPositionLiquidity(uint256)', token_id)[0])
                r.activity('remove', 'atlas', 'lp', amount, None, 'demo-exit'); r.export()
                assert s.uint(r.read_words(s.INFRA['positionManager'], 'getPositionLiquidity(uint256)', token_id)[0]) == 0
                assert s.address(r.read_words(s.INFRA['positionManager'], 'getApproved(uint256)', token_id)[0]) == r.roles['manager']
                total = sum(int(t['receipt']['gasUsed'], 16) for t in r.checkpoints.values())
                by_role = collections.Counter()
                for step in r.checkpoints.values(): by_role[step['context']['role']] += int(step['receipt']['gasUsed'], 16)
                print(json.dumps({'deploymentGas':deployment_gas, 'initializationGas':init_gas, 'demonstrationGas':total-deployment_gas-init_gas,
                                  'totalGas':total, 'gasByRole':dict(by_role), 'steps':len(r.checkpoints),
                                  'tokenIds':{k:v['tokenId'] for k,v in r.state['positions'].items()},
                                  'upstreamMethods':dict(upstream_methods)}, indent=2), flush=True)
                # Optional packaging fixture: explicitly marked and restricted to
                # the ignored acceptance directory, never deployments/sepolia.
                if os.environ.get('CURATOR_FORK_ARTIFACT_DIR'):
                    destination = Path(os.environ['CURATOR_FORK_ARTIFACT_DIR']).resolve()
                    source_root = Path(__file__).resolve().parents[2]
                    s.require(destination.is_relative_to(source_root / 'deployments/.acceptance-sepolia'), 'Fork artifacts must stay in ignored acceptance directory')
                    shutil.copytree(r.output, destination)
                    path = destination / 'manifest.json'; manifest = json.loads(path.read_text())
                    manifest['network']['localOnly'] = True
                    manifest['simulation'] = {'isolatedFork': True, 'forkBlock': fork_block, 'publicDeployment': False}
                    path.write_text(json.dumps(manifest, indent=2)+'\n')
                    env = {**os.environ, 'CURATOR_MANIFEST_PATH':str(path), 'CURATOR_RPC_URL':local}
                    subprocess.run(['node','--import','tsx','data/test/sepolia-smoke.ts'], cwd=source_root, env=env, check=True)
        finally:
            process.terminate()
            try: process.wait(timeout=10)
            except subprocess.TimeoutExpired: process.kill(); process.wait()
            node_log.close(); proxy.shutdown(); proxy.server_close()


if __name__ == '__main__': main()
