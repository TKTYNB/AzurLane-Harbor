"""Region-scoped data paths and local, pseudonymous save slots.

The original JP account/ folder stays read-only. A confirmed sync writes to
profiles/<id>/ only after identifying the login and validating its snapshot.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import tempfile

ROOT = Path(__file__).resolve().parent
REGIONS = ('JP', 'CN', 'EN')
LEGACY = 'legacy-jp'
CORE = ('dock', 'warehouse', 'extra')
PROFILE_ID = re.compile(r'(?:jp|cn|en)-[0-9a-f]{20}|legacy-jp')
PUBLIC_CORE = ('dict', 'catalog', 'items', 'skills_en', 'sources', 'research', 'combat', 'fuel',
               'gear_lab', 'cats', 'construction', 'banners', 'event_rules')


def _local(path):
    # Reject links or junctions into a different account, region or external path.
    if path.resolve() != path:
        raise ValueError('存档或资料目录不可用')
    return path


def data_dir(region, root=None):
    if region not in REGIONS:
        raise ValueError('未知区服')
    base = (root or ROOT) / 'data'
    return _local(base if region == 'JP' else base / 'regions' / region)


def region_ready(region):
    folder = data_dir(region)
    return all((folder / f'{key}.json').is_file() for key in PUBLIC_CORE)


def _json(path):
    return json.loads(_local(path).read_text(encoding='utf-8'))


def _folder(key):
    if not isinstance(key, str) or not PROFILE_ID.fullmatch(key):
        raise ValueError('未知账号档案')
    return _local(ROOT / 'profiles' / key)


def _complete(folder):
    return all(_local(folder / f'{name}.json').is_file() for name in CORE)


def _metadata(key):
    folder = _folder(key)
    path = folder / 'profile.json'
    if not path.is_file():
        return None
    info = _json(path)
    region = 'JP' if key == LEGACY else key[:2].upper()
    digest = info.get('identity') if isinstance(info, dict) else None
    if (not isinstance(digest, str) or not re.fullmatch('[0-9a-f]{64}', digest)
            or info.get('region') != region or info.get('id') != key
            or (key != LEGACY and key[3:] != digest[:20])):
        raise ValueError('账号标识异常，请检查本地档案')
    return info


def context(key=None):
    """Resolve a request independently. Never mutate the active account of another tab."""
    if key is None:
        key = LEGACY
    if key in ('new-JP', 'new-CN', 'new-EN'):
        return key, key[4:], None
    info = _metadata(key)
    if info and _complete(_folder(key)):
        return key, info['region'], _folder(key)
    if key == LEGACY and not info:
        original = _local(ROOT / 'account')
        if _complete(original):
            return key, 'JP', original
        return 'new-JP', 'JP', None
    raise ValueError('不存在完整的本地档案')


def _aliases():
    path = _local(ROOT / 'profiles' / 'aliases.json')
    if not path.is_file():
        return {}
    names = _json(path)
    if not isinstance(names, dict) or not all(isinstance(name, str) for name in names.values()):
        raise ValueError('账号显示名不可用')
    return names


def list_profiles():
    root = _local(ROOT / 'profiles')
    names = _aliases()
    keys = [LEGACY]
    if root.is_dir():
        keys.extend(sorted(p.name for p in root.iterdir() if p.name != LEGACY and PROFILE_ID.fullmatch(p.name)))
    result = []
    for key in keys:
        try:
            _, region, folder = context(key)
            if not folder:
                continue
            info = _metadata(key)
            if not info:
                extra = _json(folder / 'extra.json')
                info = dict(level=extra['player']['level'], captured=extra['capture_end_local'])
            label = 'JP' if key == LEGACY else f'{region} · {key[-6:].upper()}'
            result.append(dict(id=key, region=region, name=names.get(key, label), level=info['level'],
                               captured=info['captured'], legacy=key == LEGACY))
        except (ValueError, KeyError, TypeError, OSError):
            continue  # One incomplete save must not hide the other accounts.
    return result


def rename(key, name):
    if not isinstance(name, str) or not name.isprintable() or not 1 <= len(name.strip()) <= 40:
        raise ValueError('请输入 1 至 40 个可见字符')
    if not isinstance(key, str) or not context(key)[2]:
        raise ValueError('未知账号档案')
    names = _aliases()
    names[key] = name.strip()
    root = _local(ROOT / 'profiles')
    root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=root, prefix='.alias-') as temp:
        path = Path(temp) / 'aliases.json'
        path.write_text(json.dumps(names, ensure_ascii=False), encoding='utf-8')
        os.replace(path, root / 'aliases.json')


def identity(region, player_id, registered):
    # Keep only a stable digest. No game name, login details or raw identifiers.
    if region not in REGIONS or any(type(v) is not int or v <= 0 for v in (player_id, registered)):
        raise ValueError('无法核实账号身份，未保存快照')
    return hashlib.sha256(f'harbor-v1/{region}/{player_id}/{registered}'.encode('ascii')).hexdigest()


def _matches_original(result):
    """Link the old JP profile only with substantial evidence from both snapshots."""
    original = _local(ROOT / 'account')
    if not _complete(original):
        return False
    try:
        before, dock = _json(original / 'extra.json'), _json(original / 'dock.json')
        warehouse = _json(original / 'warehouse.json')
        if any(row['region'] != 'JP' or row['capture_end_local'] != before['capture_end_local']
               for row in (before, dock, warehouse)):
            return False
        if result['extra']['player']['level'] < before['player']['level']:
            return False
        previous = {(s['id'], s['group']) for s in dock['ships'] if s['group'] and not s['npc']}
        current = {(s['id'], s['group']) for s in result['dock']['ships'] if not s['npc']}
        shared = previous & current
        return len(shared) * 10 >= 9 * len(previous) and len({group for _, group in shared}) >= 20
    except (ValueError, KeyError, TypeError, OSError):
        return False


def destination(result, digest):
    """Choose a slot by verified login identity, never by the currently viewed profile."""
    region = result['dock']['region']
    stamp = result['dock']['capture_end_local']
    if region not in REGIONS or not isinstance(digest, str) or not re.fullmatch('[0-9a-f]{64}', digest):
        raise ValueError('账号身份无效')
    for name in CORE:
        if result[name].get('region') != region or result[name].get('capture_end_local') != stamp:
            raise ValueError('快照区服或时间不一致')
    key = f'{region.lower()}-{digest[:20]}'
    current = _metadata(key)
    if current and current['identity'] != digest:
        raise ValueError('账号标识冲突，未改动本地档案')
    if not current and region == 'JP':
        linked = _metadata(LEGACY)
        if (linked and linked['identity'] == digest) or (not linked and _matches_original(result)):
            key, current = LEGACY, linked
    folder = _folder(key)
    if current and not _complete(folder):
        raise ValueError('目标档案不完整，未覆盖已有数据')
    if not current and folder.exists() and any(folder.iterdir()):
        raise ValueError('目标档案不完整，未覆盖已有数据')
    info = dict(id=key, region=region, identity=digest, level=result['extra']['player']['level'], captured=stamp)
    return folder, info
