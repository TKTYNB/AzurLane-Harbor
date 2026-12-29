"""Local commands for one MuMu instance resolved from the official manager."""
from contextlib import contextmanager
from dataclasses import dataclass
import ipaddress
import os
from pathlib import Path
import re
import struct
import subprocess


PACKAGE = 'com.YoStarJP.AzurLane'
PACKAGES = {'JP': PACKAGE, 'CN': 'com.bilibili.azurlane', 'EN': 'com.YoStarEN.AzurLane'}
TRACE_FREE = 'Trace: off (file: none)'


def call(*args):
    # Never inherit a remote ADB server or another program's target selection.
    env = os.environ.copy()
    for key in ('ADB_SERVER_SOCKET', 'ANDROID_ADB_SERVER_ADDRESS', 'ANDROID_ADB_SERVER_PORT',
                'ADB_SERVER_PORT', 'ANDROID_SERIAL'):
        env.pop(key, None)
    raw = subprocess.check_output(args, timeout=6, env=env, stderr=subprocess.DEVNULL,
                                  creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    try:
        return raw.decode('utf-8-sig')
    except UnicodeDecodeError:
        return raw.decode('gb18030', errors='replace')


@dataclass(frozen=True)
class Device:
    adb: Path
    vbox: Path
    vm: str
    port: int
    region: str = 'JP'

    @property
    def package(self):
        return PACKAGES[self.region]

    @property
    def serial(self):
        return f'127.0.0.1:{self.port}'

    def connect(self):
        call(self.adb, 'connect', self.serial)
        if call(self.adb, '-s', self.serial, 'get-state').strip() != 'device':
            raise RuntimeError('无法连接所选 MuMu 实例的 ADB')

    @contextmanager
    def connection(self):
        # Keep pre-existing ADB sessions intact, including offline entries.
        existing = any(line.split()[:1] == [self.serial] for line in call(self.adb, 'devices').splitlines())
        try:
            self.connect()
            yield
        finally:
            if not existing:
                try:
                    call(self.adb, 'disconnect', self.serial)
                except (OSError, subprocess.SubprocessError):
                    pass

    def shell(self, *args):
        return call(self.adb, '-s', self.serial, 'shell', *args)

    def game_status(self):
        packages = self.shell('pm', 'list', 'packages', '-U', self.package)
        found = re.search(r'(?m)^package:' + re.escape(self.package) + r'\s+uid:(\d+)\s*$', packages)
        if not found:
            if packages.strip() and not packages.strip().startswith('package:'):
                raise RuntimeError('无法读取游戏安装状态')
            return 'no_app', None
        try:
            pid = self.shell('pidof', self.package).strip()
        except subprocess.CalledProcessError as exc:
            # Android pidof exits 1 when the installed game isn't running.
            if exc.returncode != 1 or call(self.adb, '-s', self.serial, 'get-state').strip() != 'device':
                raise
            pid = ''
        if not pid:
            return 'installed', None
        if not re.fullmatch(r'[1-9]\d*(?:\s+[1-9]\d*)*', pid):
            raise RuntimeError('无法确认游戏运行状态')
        return 'ready', found[1]

    def trace_state(self):
        lines = call(self.vbox, 'showvminfo', self.vm).splitlines()
        name = next(line.partition(':')[2].strip() for line in lines if line.startswith('Name:'))
        if name != self.vm:
            raise RuntimeError('MuMu 实例名称与管理器不一致，请重新检测')
        return next(line.strip() for line in lines if line.startswith('NIC 1:'))

    def control(self, option, value):
        call(self.vbox, 'controlvm', self.vm, option, value)

    def endpoints(self, uid):
        out = set()
        for line in self.shell('ss', '-ntpe').splitlines():
            if not re.search(r'\buid:' + uid + r'\b', line):
                continue
            cols = line.split()
            if cols[0] not in ('ESTAB', 'SYN-SENT', 'CLOSE-WAIT', 'FIN-WAIT-1'):
                continue
            pair = []
            for addr in cols[3:5]:
                ip, port = addr.rsplit(':', 1)
                ip = ipaddress.ip_address(ip.strip('[]'))
                pair.extend((getattr(ip, 'ipv4_mapped', None) or ip, int(port)))
            out.add(tuple(pair))
        return out


def downstream(frame,sockets):
    if len(frame)<54: return
    if frame[12:14]==b'\x08\x00' and frame[23]==6:
        src,dst=frame[26:30],frame[30:34]
        offset=14+(frame[14]&15)*4
        end=14+int.from_bytes(frame[16:18],'big')
    elif frame[12:14]==b'\x86\xdd' and frame[20]==6:
        src,dst=frame[22:38],frame[38:54]
        offset=54
        end=54+int.from_bytes(frame[18:20],'big')
    else: return
    if offset+20>len(frame): return
    sport,dport,seq=struct.unpack_from('!HHI',frame,offset)
    flow=(ipaddress.ip_address(dst),dport,ipaddress.ip_address(src),sport)
    if flow not in sockets: return
    payload=frame[offset+(frame[offset+12]>>4)*4:end]
    if payload: return flow,seq,payload
