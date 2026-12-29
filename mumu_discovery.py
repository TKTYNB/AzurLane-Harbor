"""Read MuMu's inventory without starting an instance or probing arbitrary ports."""
from collections import Counter
from dataclasses import dataclass, replace
import hmac
import json
import os
from pathlib import Path
import re
import secrets
import subprocess
import threading

import mumu_local as local

# An ID is valid only for this process and the same manager-reported instance.
_KEY = secrets.token_bytes(32)
_LOCK = threading.Lock()
_ENGINES = {
    '15.0': ('MuMuNxVbox', 'VBoxManage.exe', 'MuMuNxSup'),
    '12.0': ('MuMuVMMVbox', 'MuMuVMMManage.exe', 'MuMuVMMDrv'),
}


def _local_path(value):
    """Reject relative, UNC, device and mapped network paths before probing files."""
    if os.name != 'nt' or not isinstance(value, str):
        return None
    import ctypes
    path = Path(os.path.expandvars(value.strip().strip('"')))
    if not path.is_absolute() or not re.fullmatch(r'[A-Za-z]:', path.drive) or '..' in path.parts:
        return None
    if ctypes.windll.kernel32.GetDriveTypeW(path.anchor) not in (2, 3):
        return None
    return path


def _registry_paths(key, field, machine_only=False):
    if os.name != 'nt':
        return
    import winreg
    roots = (winreg.HKEY_LOCAL_MACHINE,) if machine_only else (winreg.HKEY_LOCAL_MACHINE, winreg.HKEY_CURRENT_USER)
    for root in roots:
        for view in (winreg.KEY_WOW64_64KEY, winreg.KEY_WOW64_32KEY):
            try:
                with winreg.OpenKey(root, key, 0, winreg.KEY_READ | view) as handle:
                    value, kind = winreg.QueryValueEx(handle, field)
                if kind in (winreg.REG_SZ, winreg.REG_EXPAND_SZ):
                    path = _local_path(value.removeprefix('\\??\\'))
                    if path:
                        yield path
            except OSError:
                continue


def _program_files():
    for env in ('ProgramW6432', 'ProgramFiles', 'ProgramFiles(x86)'):
        root = _local_path(os.environ.get(env))
        if root:
            yield root


def _install_roots():
    uninstall = r'SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
    for product in ('MuMuPlayer', 'MuMuPlayer-12.0', 'MuMuPlayerGlobal'):
        yield from _registry_paths(uninstall + '\\' + product, 'InstallLocation')
    for root in _program_files():
        for folder in ('Netease/MuMu', 'Netease/MuMuPlayer', 'Netease/MuMuPlayer-12.0', 'MuMuPlayer'):
            yield root / folder


def _managers():
    for root in dict.fromkeys(_install_roots()):
        main = root if root.name.lower() == 'nx_main' else root / 'nx_main'
        for name in ('MuMuManager.exe', 'mumu-cli.exe'):
            exe = main / name
            if exe.is_file():
                yield exe
                break


def _hypervisor(manager, version):
    if version not in _ENGINES:
        return None
    folder, binary, driver = _ENGINES[version]
    locations = []
    for sysfile in _registry_paths(r'SYSTEM\CurrentControlSet\Services' + '\\' + driver, 'ImagePath', True):
        if sysfile.name.lower() == driver.lower() + '.sys' and sysfile.parent.parent.name.lower() == folder.lower():
            locations.append(sysfile.parent.parent / 'Hypervisor')
    locations.extend(root / folder / 'Hypervisor' for root in _program_files())
    locations.append(manager.parent.parent / 'nx_device' / version / 'hypervisor')
    return next((root / binary for root in locations if (root / binary).is_file()), None)


def _records(text):
    data = json.loads(text)
    if isinstance(data, dict):
        data = [data] if 'index' in data else list(data.values())
    if not isinstance(data, list) or not all(isinstance(r, dict) for r in data):
        raise ValueError('Invalid MuMu inventory')
    return data


def _local_port(info):
    # MuMu versions without an explicit host still use literal loopback here.
    if info.get('adb_host_ip', '127.0.0.1') not in ('127.0.0.1', 'localhost'):
        return None
    raw = str(info.get('adb_port', ''))
    if not re.fullmatch(r'[0-9]{1,5}', raw):
        return None
    port = int(raw)
    return port if 0 < port <= 65535 else None


@dataclass(frozen=True)
class Instance:
    manager: Path
    index: int
    name: str
    android: str
    generation: tuple
    port: int | None
    device: local.Device | None
    status: str

    def token(self, status, region):
        # Do not expose client paths, process IDs or creation times to the UI.
        identity = (str(self.manager), self.index, self.name, self.android, self.generation, self.port,
                    str(self.device.vbox) if self.device else '', status, region)
        payload = json.dumps(identity, separators=(',', ':')).encode()
        return hmac.digest(_KEY, payload, 'sha256')[:16].hex()

    def public(self, status, region=None):
        return dict(id=self.token(status, region), index=self.index, name=self.name, android=self.android,
                    port=self.port, status=status, region=region, selectable=status == 'ready')


def _instance(manager, info):
    index = str(info.get('index', ''))
    if not re.fullmatch(r'0|[1-9][0-9]{0,5}', index):
        raise ValueError('Invalid MuMu index')
    name = str(info.get('name') or 'MuMu').strip()[:120]
    version = str(info.get('android_version') or '')
    if version in ('12', '15'):
        version += '.0'
    generation = tuple(info.get(k) for k in ('created_timestamp', 'pid', 'process_id'))
    process, android = info.get('is_process_started'), info.get('is_android_started')
    port = device = None
    if info.get('error_code', 0) not in (0, '0'):
        status = 'unsupported'
    elif process is False and android is False:
        status = 'stopped'
    elif process is True and android is False:
        status = 'booting'
    elif process is True and android is True:
        port = _local_port(info)
        vbox = _hypervisor(manager, version)
        adb = manager.parent / 'adb.exe'
        if port is None or not adb.is_file():
            status = 'adb_error'
        elif not vbox:
            status = 'unsupported'
        else:
            device = local.Device(adb, vbox, f'MuMuPlayer-{version}-{index}', port)
            status = 'candidate'
    else:
        status = 'unsupported'
    return Instance(manager, int(index), name, version, generation, port, device, status)


def _inventory():
    managers = list(dict.fromkeys(_managers()))
    if not managers:
        return [], 'not_found'
    rows = []
    for manager in managers:
        try:
            records = _records(local.call(manager, 'info', '-v', 'all'))
            rows.extend(_instance(manager, record) for record in records)
        except (OSError, subprocess.SubprocessError, ValueError, TypeError):
            return [], 'query_failed'
    # Overlapping registrations or a port collision must never pick a default.
    indices = {(item.manager, item.index) for item in rows}
    ports = Counter(item.port for item in rows if item.port)
    vms = Counter(item.device.vm for item in rows if item.device)
    if len(indices) != len(rows) or any(n > 1 for n in ports.values()) or any(n > 1 for n in vms.values()):
        return [], 'query_failed'
    return sorted(rows, key=lambda row: row.index), ''


def _clients(item):
    if not item.device:
        return [item.public(item.status)]
    try:
        if local.TRACE_FREE not in item.device.trace_state():
            return [item.public('busy')]
    except (OSError, subprocess.SubprocessError, StopIteration, RuntimeError):
        return [item.public('unsupported')]
    rows = []
    try:
        with item.device.connection():
            for region in local.PACKAGES:
                status, _ = replace(item.device, region=region).game_status()
                if status != 'no_app':
                    rows.append(item.public(status, region))
    except (OSError, subprocess.SubprocessError, RuntimeError):
        return [item.public('adb_error')]
    return rows or [item.public('no_app')]


def discover():
    """Return public display data. No ADB queries for stopped or booting instances."""
    if os.environ.get('HARBOR_TEST'):
        return dict(instances=[], selected=None, error='preview')
    with _LOCK:
        rows, error = _inventory()
        instances = [client for row in rows for client in _clients(row)]
    active = [item for item in instances if item['status'] != 'stopped']
    selected = active[0]['id'] if len(active) == 1 and active[0]['selectable'] else None
    return dict(instances=instances, selected=selected, error=error)


def resolve(target_id):
    """Resolve only a previously displayed, ready target against a fresh inventory."""
    if os.environ.get('HARBOR_TEST'):
        raise RuntimeError('预览模式已禁用设备连接')
    if not isinstance(target_id, str) or not re.fullmatch(r'[0-9a-f]{32}', target_id):
        raise RuntimeError('请先选择 MuMu 实例和游戏区服')
    with _LOCK:
        rows, error = _inventory()
        matches = [replace(row.device, region=region) for row in rows if row.device
                   for region in local.PACKAGES if hmac.compare_digest(row.token('ready', region), target_id)]
    if error or len(matches) != 1:
        raise RuntimeError('MuMu 实例或端口已变化，请刷新后重新选择')
    return matches[0]
