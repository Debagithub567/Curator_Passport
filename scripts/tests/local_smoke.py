#!/usr/bin/env python3
"""Run the unchanged local workflow on a NEW disposable node and temporary artifacts.

Never connects to port 8545 or overwrites deployments/local in the user's workspace.
"""
import json
import argparse
import os
import shutil
import uuid
import urllib.request
from pathlib import Path
import socket
import subprocess
import sys
import tempfile
import time
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import local_demo as demo


def main():
    options = argparse.ArgumentParser()
    options.add_argument('--acceptance', action='store_true', help='Also run root integration and all frontend browser checks')
    args = options.parse_args()
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
    with tempfile.TemporaryDirectory(prefix='curator-local-smoke-') as temporary:
        root = Path(temporary); output = root / 'deployments/local'
        original_root = demo.ROOT
        if args.acceptance:
            output = original_root / 'deployments/.acceptance-local' / uuid.uuid4().hex
        runtime_root = original_root if args.acceptance else root
        for name in ['src', 'test', 'lib', 'out', 'cache', 'foundry.toml', 'foundry.lock', '.git']:
            (root / name).symlink_to(demo.ROOT / name)
        log = (root / 'anvil.log').open('w')
        node = subprocess.Popen(['anvil', '--host', '127.0.0.1', '--port', str(port), '--chain-id', '31337', '--hardfork', 'cancun', '--accounts', '10', '--silent'], stdout=log, stderr=log)
        original_run = demo.run
        def run(*args):
            # Build at the real repository root so dependency-context remappings
            # retain their normal meaning; deployments and manifests stay temporary.
            if args == ('forge', 'build'):
                result = subprocess.run(['forge', 'build'], cwd=original_root, capture_output=True, text=True)
                if result.returncode: raise RuntimeError(result.stderr)
                return result.stdout
            return original_run(*args)
        try:
            with patch.object(demo, 'ROOT', runtime_root), patch.object(demo, 'OUTPUT', output), patch.object(demo, 'MANIFEST', output / 'manifest.json'), patch.object(demo, 'run', run):
                d = demo.Demo(f'http://127.0.0.1:{port}')
                for _ in range(80):
                    try: d.guard(); break
                    except Exception: time.sleep(0.1)
                else: raise RuntimeError('Disposable local node did not start')
                d.deploy(); d.seed(); d.verify()
                print(json.dumps({'localWorkflow':'passed', 'transactions':len(d.manifest['transactions']), 'verification':d.manifest['verification']}))
                if args.acceptance:
                    wrapper = root / 'demo_wrapper.py'
                    wrapper.write_text('import sys\nfrom pathlib import Path\n' +
                        f'sys.path.insert(0, {str(original_root / "scripts")!r})\nimport local_demo as d\n' +
                        f'd.OUTPUT=Path({str(output)!r})\nd.MANIFEST=d.OUTPUT / "manifest.json"\nd.main()\n')
                    env = {**os.environ, 'CURATOR_NETWORK':'local', 'CURATOR_RPC_URL':d.rpc_url,
                           'CURATOR_MANIFEST_PATH':str(output / 'manifest.json'), 'CURATOR_DEMO_SCRIPT':str(wrapper),
                           'NEXT_PUBLIC_CHAIN_ID':'31337', 'NEXT_PUBLIC_RPC_URL':d.rpc_url,
                           'E2E_REPORT_PATH':str(output / 'browser-verification.json')}
                    subprocess.run(['npm','run','test:integration'],cwd=original_root,env=env,check=True)
                    with socket.socket() as sock:
                        sock.bind(('127.0.0.1',0)); app_port=sock.getsockname()[1]
                    app_log=(root / 'frontend.log').open('w')
                    app=subprocess.Popen(['node','node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port',str(app_port)],cwd=original_root / 'frontend',env=env,stdout=app_log,stderr=app_log)
                    try:
                        env['E2E_BASE_URL']=f'http://127.0.0.1:{app_port}'
                        for _ in range(120):
                            try:
                                with urllib.request.urlopen(env['E2E_BASE_URL']+'/api/passport',timeout=10) as response:
                                    if response.status==200:break
                            except Exception:time.sleep(0.5)
                        else:raise RuntimeError('Acceptance API did not start')
                        subprocess.run(['npm','run','test:browser'],cwd=original_root / 'frontend',env=env,check=True)
                    finally:
                        app.terminate()
                        try:app.wait(timeout=10)
                        except subprocess.TimeoutExpired:app.kill();app.wait()
                        app_log.close()
        finally:
            node.terminate()
            try: node.wait(timeout=10)
            except subprocess.TimeoutExpired: node.kill(); node.wait()
            log.close()
            if args.acceptance: shutil.rmtree(output,ignore_errors=True)


if __name__ == '__main__': main()
