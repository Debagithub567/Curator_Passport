#!/usr/bin/env python3
"""Run the unchanged local workflow on a NEW disposable node and temporary artifacts.

Never connects to port 8545 or overwrites deployments/local in the user's workspace.
"""
import json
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
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
    with tempfile.TemporaryDirectory(prefix='curator-local-smoke-') as temporary:
        root = Path(temporary); output = root / 'deployments/local'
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
        original_root = demo.ROOT
        try:
            with patch.object(demo, 'ROOT', root), patch.object(demo, 'OUTPUT', output), patch.object(demo, 'MANIFEST', output / 'manifest.json'), patch.object(demo, 'run', run):
                d = demo.Demo(f'http://127.0.0.1:{port}')
                for _ in range(80):
                    try: d.guard(); break
                    except Exception: time.sleep(0.1)
                else: raise RuntimeError('Disposable local node did not start')
                d.deploy(); d.seed(); d.verify()
                print(json.dumps({'localWorkflow':'passed', 'transactions':len(d.manifest['transactions']), 'verification':d.manifest['verification']}))
        finally:
            node.terminate()
            try: node.wait(timeout=10)
            except subprocess.TimeoutExpired: node.kill(); node.wait()
            log.close()


if __name__ == '__main__': main()
