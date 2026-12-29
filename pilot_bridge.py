"""A narrow, local adapter to an existing AzurPilot installation.

No AzurPilot code is imported. Only explicit user changes to existing, editable
fields are allowed. The caller retains the old values to offer a reverse patch.
"""
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import tempfile
import threading
import time


def _installation():
    configured = os.getenv("HARBOR_AZURPILOT_DIR")
    if configured:
        return Path(configured).expanduser().absolute()
    # Only offer automatic detection when exactly one installation matches.
    base = Path.home() / "Documents"
    matches = [p for p in base.glob("*/plugins/azurpilot")
               if (p / "module/config/argument/args.json").is_file()]
    return matches[0] if len(matches) == 1 else None


ROOT = _installation()
PACKAGES = {'JP':'com.YoStarJP.AzurLane', 'CN':'com.bilibili.azurlane', 'EN':'com.YoStarEN.AzurLane'}
MAX_BYTES = 4 * 1024 * 1024
LOCK_TIMEOUT = 15
_GATE = threading.Lock()

# Mirror AzurPilot module/api/config_service.py's instance naming rules.
_LETTERS = r'A-Za-z0-9\u3041-\u3096\u30a1-\u30fa\u30fc\u31f0-\u31ff\uff66-\uff9f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff'
_NAME = re.compile(fr'[{_LETTERS}][{_LETTERS}_. \-]{{0,63}}')
_RESERVED = {'template', 'backup', 'deploy', 'con', 'prn', 'aux', 'nul',
             *(f'com{i}' for i in range(1, 10)), *(f'lpt{i}' for i in range(1, 10))}

EXPLORE = 'OpsiExplore.Scheduler.Enable'
SMART = 'OpsiScheduling.OpsiSmartExplore.Enable'
FILTER = 'OpsiMonthBoss.OpsiFleetFilter.Filter'
PRESET = 'Research.Research.PresetFilter'
READ_ONLY = {SMART, 'Meowfficer.MeowfficerTrain.Enable', 'Shipyard.Scheduler.Enable'}
SWITCHES = (
    'Research.Scheduler.Enable', 'Research.Research.AllowDelay', 'Research.Research.AllowGenreT',
    EXPLORE, 'OpsiExplore.OpsiFleet.Submarine', 'OpsiExplore.OpsiExplore.ForceRun',
    'OpsiExplore.OpsiExplore.SpecialRadar', 'OpsiExplore.OpsiExplore.AllowHazard1Leveling',
    'OpsiExploreCleanup.Scheduler.Enable', 'OpsiCrossMonth.Scheduler.Enable',
    'OpsiMonthBoss.Scheduler.Enable', 'OpsiMonthBoss.OpsiMonthBoss.CheckAdaptability',
)
_RESOURCES = ('always_use', 'only_05_hour', 'only_no_project', 'do_not_use')
CHOICES = {
    'Research.Research.UseCube': _RESOURCES,
    'Research.Research.UseCoin': _RESOURCES,
    'Research.Research.UsePart': _RESOURCES,
    'OpsiExplore.OpsiFleet.Fleet': (1, 2, 3, 4),
    'OpsiGeneral.OpsiGeneral.BuyActionPointLimit': (0, 1, 2, 3, 4, 5),
    'OpsiMonthBoss.OpsiMonthBoss.Mode': ('normal', 'normal_hard'),
}
WRITABLE = (*SWITCHES, *CHOICES, PRESET, FILTER)
_CONFLICT = 'AzurPilot 配置已变化，请刷新后重新确认'


def _valid_name(name):
    return (isinstance(name, str) and _NAME.fullmatch(name) and name == name.rstrip(' .')
            and name.partition('.')[0].lower() not in _RESERVED)


def _file(path, *, optional=False):
    """Reject links, reparse points, hard links and non-regular files."""
    if path.resolve() != path:
        raise ValueError('配置目录不可用')
    try:
        info = path.lstat()
    except FileNotFoundError:
        if optional:
            return
        raise
    if (not stat.S_ISREG(info.st_mode) or info.st_nlink != 1
            or getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
        raise ValueError('配置文件不可用')


def _unique(items):
    obj = dict(items)
    if len(obj) != len(items):
        raise ValueError('配置包含重复键')
    return obj


def _read(path, limit=MAX_BYTES):
    _file(path)
    with path.open('rb') as stream:
        raw = stream.read(limit + 1)
    if len(raw) > limit:
        raise ValueError('配置过大')
    try:
        data = json.loads(raw.decode('utf-8-sig'), object_pairs_hook=_unique)
    except (ValueError, RecursionError):
        raise ValueError('配置格式不支持') from None
    if not isinstance(data, dict):
        raise ValueError('配置格式不支持')
    return data, hashlib.sha256(raw).hexdigest(), raw


def _lookup(data, path):
    for part in path.split('.'):
        if not isinstance(data, dict):
            return None
        data = data.get(part)
    return data


def _belongs(data, region):
    return _lookup(data, 'Alas.Emulator.PackageName') == PACKAGES[region]


def _valid_filter(value):
    if not isinstance(value, str) or len(value) > 140:
        return False
    tokens = [part.strip(' \t\r\n') for part in value.split('>')]
    fleets = ['Fleet-1', 'Fleet-2', 'Fleet-3', 'Fleet-4']
    return sorted(tokens) in (fleets, ['CallSubmarine', *fleets])


def _same(a, b):
    return type(a) is type(b) and a == b


def _member(value, allowed):
    return any(_same(value, item) for item in allowed)


def _known(path, value):
    if path == FILTER:
        return _valid_filter(value)
    if path == PRESET:
        return isinstance(value, str) and (value == 'custom' or
            re.fullmatch(r'series_[1-9][0-9]?_[a-z0-9_]{1,60}', value) is not None)
    if path in CHOICES:
        return _member(value, CHOICES[path])
    return type(value) is bool


def _options(path, field, current):
    # Intersect the supported values with this installed version's schema.
    if (path in READ_ONLY or field.get('display') in ('hide', 'disabled', 'readonly')
            or field.get('type') in ('storage', 'stored', 'state', 'lock', 'multiselect')
            or type(field.get('value')) is not type(current)):
        return None
    options = field.get('option')
    if path == FILTER:
        return [] if not options else None
    if path in SWITCHES and not options:
        return [False, True]
    if not isinstance(options, list):
        return None
    allowed = [v for v in options if _known(path, v) and v != 'custom']
    # A reverse patch must also be valid. Never offer a switch to custom.
    return allowed if _member(current, allowed) else None


def _summary(name, data, revision, schema):
    values, options = {}, {}
    for path in (*WRITABLE, *sorted(READ_ONLY)):
        field = _lookup(schema, path)
        value = _lookup(data, path)
        if not isinstance(field, dict) or not _known(path, value):
            continue
        values[path] = value
        allowed = _options(path, field, value)
        if allowed is not None:
            options[path] = allowed
    progress = _lookup(data, 'OpsiExplore.OpsiExplore.ExploreProgress')
    if not isinstance(progress, str) or not re.fullmatch(r'(?:已完成百分之)?[0-9]{1,3}(?:\.[0-9]{1,2})?%?', progress):
        progress = ''
    next_run = _lookup(data, 'OpsiCrossMonth.Scheduler.NextRun')
    if not isinstance(next_run, str) or not re.fullmatch(r'[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}', next_run):
        next_run = ''
    return dict(name=name, revision=revision, values=values, options=options, progress=progress, crossNext=next_run)


def _schema(region):
    if not isinstance(region, str) or region not in PACKAGES:
        raise ValueError('未知区服')
    if ROOT is None:
        raise FileNotFoundError('请指定 HARBOR_AZURPILOT_DIR')
    return _read(ROOT / 'module/config/argument/args.json', 16 * 1024 * 1024)[0]


def snapshot(region):
    try:
        schema = _schema(region)
    except FileNotFoundError:
        return {'instances': []}
    directory = ROOT / 'config'
    if directory.resolve() != directory:
        raise ValueError('配置目录不可用')
    instances = []
    for path in sorted(directory.glob('*.json')):
        if not _valid_name(path.stem):
            continue
        try:
            data, revision, _ = _read(path)
        except (OSError, ValueError):
            continue
        if _belongs(data, region):
            instances.append(_summary(path.stem, data, revision, schema))
    return {'instances': instances}


@contextmanager
def _transaction(path):
    """Match deploy/config_transaction.py: a process lock on byte zero of .json.lock."""
    lock = path.with_suffix('.json.lock')
    with _GATE:
        _file(lock, optional=True)
        with lock.open('a+b') as stream:
            if stream.tell() == 0:
                stream.write(b'0')
                stream.flush()
            if os.name == 'nt':
                import msvcrt
                def acquire():
                    stream.seek(0)
                    msvcrt.locking(stream.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                def acquire():
                    fcntl.flock(stream.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            deadline = time.monotonic() + LOCK_TIMEOUT
            while True:
                try:
                    acquire()
                    break
                except OSError:
                    if time.monotonic() >= deadline:
                        raise OSError('AzurPilot 配置正忙，请稍后重试') from None
                    time.sleep(.02)
            try:
                yield
            finally:
                if os.name == 'nt':
                    stream.seek(0)
                    msvcrt.locking(stream.fileno(), msvcrt.LK_UNLCK, 1)
                else:
                    fcntl.flock(stream.fileno(), fcntl.LOCK_UN)


def _validate(payload):
    if not isinstance(payload, dict) or set(payload) != {'name','revision','changes'}:
        raise ValueError('无效的保存请求')
    revision, changes = payload['revision'], payload['changes']
    if not _valid_name(payload['name']) or not isinstance(revision, str) or not re.fullmatch('[a-f0-9]{64}', revision):
        raise ValueError('实例或版本无效')
    if not isinstance(changes, list) or not 1 <= len(changes) <= len(WRITABLE):
        raise ValueError('变更数量无效')
    seen = set()
    for change in changes:
        if not isinstance(change, dict) or set(change) != {'path','expected','value'}:
            raise ValueError('缺少参数或预期值')
        key = change['path']
        if key not in WRITABLE or key in seen or not _known(key, change['value']):
            raise ValueError('参数不可写、重复或取值无效')
        seen.add(key)


def _edit(raw, changes):
    """Find JSON value spans structurally. Keep all other bytes, including BOM and CRLF."""
    text = raw.decode('utf-8')
    decoder = json.JSONDecoder()
    whitespace = re.compile(r'[ \n\r\t]*')
    edits = []
    missing = object()
    branches = {}
    for change in changes:
        task, group, arg = change['path'].split('.')
        branches.setdefault(task, {}).setdefault(group, {})[arg] = change['value']

    def skip(index):
        return whitespace.match(text, index).end()

    def walk(start, targets):
        # _read() already verified the JSON syntax and rejected duplicate keys.
        cursor = skip(start + 1)  # opening brace
        while text[cursor] != '}':
            key, cursor = decoder.raw_decode(text, cursor)
            begin = skip(skip(cursor) + 1)  # colon
            target = targets.pop(key, missing)
            if isinstance(target, dict):
                cursor = walk(begin, target)
            else:
                old, cursor = decoder.raw_decode(text, begin)
                if target is not missing and not _same(old, target):
                    edits.append((begin, cursor, json.dumps(target, ensure_ascii=False)))
            cursor = skip(cursor)
            if text[cursor] == ',':
                cursor = skip(cursor + 1)
        if targets:
            raise ValueError('配置参数缺失')
        return cursor + 1

    walk(skip(int(text.startswith('\ufeff'))), branches)
    for begin, end, replacement in reversed(edits):
        text = text[:begin] + replacement + text[end:]
    return text.encode('utf-8')


def _save(path, raw, revision):
    if len(raw) > MAX_BYTES:
        raise ValueError('配置过大')
    temp = None
    try:
        with tempfile.NamedTemporaryFile(dir=path.parent, prefix='.harbor-', suffix='.tmp', delete=False) as out:
            temp = Path(out.name)
            out.write(raw)
            out.flush()
            os.fsync(out.fileno())
        if _read(path)[1] != revision:
            raise RuntimeError(_CONFLICT)
        os.replace(temp, path)
    finally:
        if temp is not None:
            temp.unlink(missing_ok=True)


def apply(region, payload):
    _validate(payload)
    name = payload['name']
    schema = _schema(region)
    path = ROOT / 'config' / (name + '.json')
    # Avoid creating even a lock file for a different region or unknown target.
    if not path.is_file() or not _belongs(_read(path)[0], region):
        raise ValueError('实例不存在或区服不匹配')
    with _transaction(path):
        data, revision, original = _read(path)
        if not _belongs(data, region) or revision != payload['revision']:
            raise RuntimeError(_CONFLICT)
        summary = _summary(name, data, revision, schema)
        for change in payload['changes']:
            key, value = change['path'], change['value']
            choices = summary['options'].get(key)
            if choices is None or (key != FILTER and not _member(value, choices)):
                raise ValueError('参数不属于当前版本的可写选项')
            if not _same(change['expected'], summary['values'][key]):
                raise RuntimeError(_CONFLICT)
            if key == EXPLORE and value and not change['expected'] and _lookup(data, SMART) is True:
                raise ValueError('请先在 AzurPilot 关闭智能开荒')
        updated = _edit(original, payload['changes'])
        if updated != original:
            _save(path, updated, revision)
        return snapshot(region)
