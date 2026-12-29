"""A single, explicitly confirmed synchronization. Importing does no I/O on MuMu.

Uses the existing MuMu instance and the same short-lived tracing controls as
check_jp.py. Only the selected app's matching plaintext server replies are decoded.
No protocol requests, secret extraction, raw sample export or background timer.
"""
import collections
import datetime
import json
import os
from pathlib import Path
import re
import shutil
import struct
import subprocess
import tempfile
import time

from mumu_discovery import discover, resolve
from mumu_local import TRACE_FREE, downstream
from sync_data import ROOT, account_key, database, decode_parts, packets
import profiles

ACCOUNT = ROOT / 'account'
LIMIT = 48 * 1024 * 1024
SECONDS = 90


def _ready(device):
    if TRACE_FREE not in device.trace_state():
        raise RuntimeError('MuMu 网络记录已被占用，请在结束其他记录后重试')
    status, uid = device.game_status()
    if status == 'no_app':
        raise RuntimeError('当前模拟器中未找到所选区服客户端')
    if status != 'ready' or not uid:
        raise RuntimeError('请在游戏所在的模拟器中打开所选区服客户端')
    activity = device.shell('cmd', 'package', 'resolve-activity', '--brief',
                            device.package).strip().splitlines()
    if not activity or not re.fullmatch(re.escape(device.package) + r'/[\w.$]+', activity[-1]):
        raise RuntimeError('无法定位所选区服客户端的启动入口')
    return uid, activity[-1]


def _connect(device):
    for _ in range(6):
        time.sleep(.6)
        try:
            device.connect()
            return
        except (RuntimeError, subprocess.SubprocessError):
            continue
    raise RuntimeError('与 MuMu 的连接中断，请检查模拟器后重试')


def _stop(device):
    for _ in range(3):
        try:
            device.control('nictrace1', 'off')
            if 'Trace: off' in device.trace_state():
                device.control('nictracefile1', '')
                if TRACE_FREE in device.trace_state():
                    return
        except (OSError, subprocess.SubprocessError, StopIteration, RuntimeError):
            pass
        time.sleep(.3)
    raise RuntimeError('无法确认 MuMu 已停止临时记录，请立即关闭该模拟器实例并检查临时目录')


def _read(path, sockets):
    """Read complete Ethernet frames only, including while the writer is active."""
    ports = {flow for flow in sockets if flow[3] == 80}
    if not ports:
        return
    streams = collections.defaultdict(dict)
    with path.open('rb') as stream:
        header = stream.read(24)
        if len(header) < 24:
            return
        order = {b'\xd4\xc3\xb2\xa1': '<', b'\xa1\xb2\xc3\xd4': '>'}.get(header[:4])
        if not order or struct.unpack_from(order + 'I', header, 20)[0] != 1:
            raise RuntimeError('MuMu 输出格式与当前版本不兼容')
        while stream.tell() < LIMIT and len(h := stream.read(16)) == 16:
            size = struct.unpack_from(order + 'I', h, 8)[0]
            if size > 1048576:
                break
            frame = stream.read(size)
            if len(frame) != size:
                break
            hit = downstream(frame, ports)
            if hit:
                flow, seq, chunk = hit
                if len(chunk) > len(streams[flow].get(seq, b'')):
                    streams[flow][seq] = chunk
    for segments in streams.values():
        block = bytearray()
        prev = None
        for seq, chunk in sorted(segments.items()):
            if prev is not None and seq > prev:
                yield bytes(block)
                block.clear()
            block.extend(chunk[max(0, (prev or seq) - seq):])
            prev = max(prev or 0, seq + len(chunk))
        if block:
            yield bytes(block)


def _find(path, sockets):
    for block in _read(path, sockets):
        try:
            packets(block)
        except ValueError:
            continue
        return block
    return None


def _wait(device, path, uid, deadline, sockets, progress):
    previous = None
    scanned = None
    while time.monotonic() < deadline:
        remaining = int(deadline - time.monotonic()) + 1
        if remaining != previous:
            progress(f'请点进港区 · 剩余 {remaining} 秒')
            previous = remaining
        try:
            sockets.update(device.endpoints(uid))
        except subprocess.SubprocessError:
            device.connect()
        try:
            size = path.stat().st_size
            if size >= LIMIT:
                break
            if (size, len(sockets)) != scanned and size >= 1024:
                scanned = (size, len(sockets))
                if _find(path, sockets):
                    break
        except (FileNotFoundError, PermissionError):
            # Some builds of the hypervisor only make the file readable after stop.
            pass
        time.sleep(.25)


def _capture(device, path, progress):
    uid, activity = _ready(device)
    sockets = set()
    progress('正在重启游戏')
    device.shell('am', 'force-stop', device.package)
    try:
        device.control('nictracefile1', str(path))
        deadline = time.monotonic() + SECONDS
        device.control('nictrace1', 'on')
        _connect(device)
        device.shell('am', 'start', '-n', activity)
        _wait(device, path, uid, deadline, sockets, progress)
    finally:
        _stop(device)
        try:
            device.connect()
        except (OSError, RuntimeError, subprocess.SubprocessError):
            pass
    if not path.is_file():
        raise RuntimeError('MuMu 没有生成临时记录，请检查模拟器版本')
    data = _find(path, sockets)
    if not data:
        if path.stat().st_size >= LIMIT:
            raise RuntimeError('已达到 48 MB 临时记录上限，请完成游戏资源下载后重试')
        raise RuntimeError('未收到完整登录数据，请在 90 秒内进入港区并保持网络稳定')
    return data


def _save(result, account, metadata=None):
    """Commit core files together. Optional research failures cannot block them."""
    account.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=account, prefix='.harbor-') as temp:
        root = Path(temp)
        targets = []
        core = {name: result[name] for name in profiles.CORE}
        if metadata is not None:
            core['profile'] = metadata
        for name, value in core.items():
            target = account / (name + '.json')
            pending, backup = root / target.name, root / (name + '.previous')
            pending.write_text(json.dumps(value, ensure_ascii=False, indent=2),
                               encoding='utf-8')
            if target.exists():
                shutil.copy2(target, backup)
            targets.append((target, pending, backup))
        changed = []
        try:
            for target, pending, backup in targets:
                pending.replace(target)
                changed.append((target, backup))
        except BaseException:
            for target, backup in reversed(changed):
                if backup.exists():
                    backup.replace(target)
                else:
                    target.unlink(missing_ok=True)
            raise
        target = account / 'research.json'
        stamp = result['dock'].get('capture_end_local')
        fallback = dict(available=False, region=result['dock'].get('region', 'JP'),
                        capture_end_local=stamp, error='科研数据不可用')
        research = result.get('research') or fallback
        if (not isinstance(research, dict) or research.get('capture_end_local') != stamp
                or research.get('region', fallback['region']) != fallback['region']):
            research = fallback
        try:
            pending = root / target.name
            pending.write_text(json.dumps(research, ensure_ascii=False, separators=(',', ':')),
                               encoding='utf-8')
            pending.replace(target)
        except (OSError, TypeError, ValueError):
            # A reader must also reject a record whose timestamp differs from dock.
            result['research'] = fallback
            try:
                target.unlink(missing_ok=True)
            except OSError:
                pass


def sync(progress, target_id):
    """Called only by the worker after explicit user confirmation in the GUI."""
    if os.environ.get('HARBOR_TEST'):
        raise RuntimeError('预览模式已禁用设备连接')
    progress('准备同步')
    device = resolve(target_id)
    region = device.region
    try:
        folder = profiles.data_dir(region)
        db = database(region)
        catalog = json.loads((folder / 'catalog.json').read_text(encoding='utf-8'))
        if not db.get('ships') or not catalog.get('ships') or catalog.get('region', 'JP') != region:
            raise ValueError('资料库区服不匹配')
    except (OSError, ValueError, AttributeError) as exc:
        raise RuntimeError(f'本地 {region} 资料库缺失或损坏，请先更新对应区服的资料库') from exc
    try:
        with device.connection():
            with tempfile.TemporaryDirectory(prefix='harbor_sync_') as temp:
                data = _capture(device, Path(temp) / 'traffic.pcap', progress)
    except (subprocess.SubprocessError, StopIteration, FileNotFoundError) as exc:
        raise RuntimeError('请先启动游戏所在的模拟器，打开所选区服客户端，并确认 ADB 连接正常') from exc
    except OSError as exc:
        raise RuntimeError('临时目录读写失败，请检查磁盘及 MuMu 网络记录状态') from exc
    progress('正在校验数据')
    stamp = datetime.datetime.now().isoformat(timespec='seconds')
    try:
        parts = packets(data)
        digest = account_key(parts, region)
        result = decode_parts(parts, stamp, db, region)
        if any(str(s['group']) not in catalog['ships'] for s in result['dock']['ships'] if not s['npc']):
            raise ValueError('有未收录的舰船，请先更新图鉴')
    except (ValueError, IndexError, KeyError, TypeError) as exc:
        reason = str(exc) if isinstance(exc, ValueError) and str(exc) else '数据格式异常'
        raise RuntimeError(reason + '，已保留上次同步结果') from exc
    finally:
        del data
    progress('正在保存')
    try:
        account, metadata = profiles.destination(result, digest)
        _save(result, account, metadata)
    except OSError as exc:
        raise RuntimeError('无法写入本地数据，请检查磁盘空间或文件占用') from exc
    return dict(profile=metadata['id'], region=region)
