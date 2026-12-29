"""Run the local Windows event simulation. No payload is written to disk."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import threading

ROOT = Path(__file__).resolve().parent
LIMIT = 12 * 1024 * 1024
HIDDEN = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
_lock = threading.Lock()


def compile_engine(source, output):
    compiler = Path(os.environ.get('SystemRoot', r'C:\Windows')) / 'Microsoft.NET' / 'Framework64' / 'v4.0.30319' / 'csc.exe'
    output.parent.mkdir(parents=True, exist_ok=True)
    result = subprocess.run([compiler, '/nologo', '/optimize+', '/r:System.Web.Extensions.dll',
                             '/out:' + str(output), str(source)], capture_output=True,
                            creationflags=HIDDEN, timeout=45)
    if result.returncode:
        raise RuntimeError('C# build failed. Check .NET Framework and BattleTrials.cs.')


def engine():
    embedded = ROOT / 'runtime' / 'BattleTrials.exe'
    if embedded.is_file():
        return embedded
    source = ROOT / 'BattleTrials.cs'
    key = hashlib.sha256(source.read_bytes()).hexdigest()[:16]
    output = ROOT / 'build' / 'trials' / key / 'BattleTrials.exe'
    if not output.is_file():
        compile_engine(source, output)
    return output


def simulate(payload):
    if not _lock.acquire(blocking=False):
        return {'error': 'busy'}
    try:
        result = subprocess.run([str(engine())], input=payload, capture_output=True,
                                creationflags=HIDDEN, timeout=75)
        data = json.loads(result.stdout.decode('utf-8-sig'))
        if not isinstance(data, dict) or (result.returncode and 'error' not in data):
            raise ValueError('Invalid trial result')
        return data
    finally:
        _lock.release()
