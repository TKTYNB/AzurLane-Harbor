"""Refresh public R&D reference data. No device access or account data.

Usage: python -X utf8 -B research_build.py
Only literal fields of the public JP game tables are read. CN and EN provide
labels. No downloaded code is executed.
"""
from data.build_region import REGION
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen

SOURCE = 'https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/'
TARGET = Path(__file__).resolve().parent / 'data' / 'research.json'
LANG = ('jp', 'cn', 'en')
BP = 'ship_data_blueprint'
PROJECT = 'technology_data_template'
TASK = 'task_data_template'
GROWTH = 'ship_strengthen_blueprint'
ITEM = 'item_data_statistics'
CATCHUP = 'technology_catchup_template'
PROJECT_LABELS = {
    '認識指向研究': ('定向研发', 'Cognition Research'),
    '艤装解析': ('舰装解析', 'Rigging Analysis'),
    'データ収集': ('数据收集', 'Data Collection'),
    '新装備試案作成': ('装备研发', 'Equipment Development'),
    '基礎研究': ('基础研究', 'Basic Research'),
    '費用寄付': ('费用募集', 'Grant Donation'),
    'キューブ構造解析': ('魔方解析', 'Cube Analysis'),
    '緊急：認識指向研究': ('紧急定向研发', 'Urgent Cognition Research'),
    '緊急：艤装解析': ('紧急舰装解析', 'Urgent Rigging Analysis'),
    '研究委託': ('研究委托', 'Research Commission'),
    'サンプル調達': ('样本收集', 'Sample Collection'),
    '緊急：人格補完': ('紧急人格补完', 'Urgent Soul Formation'),
}


def load(pair):
    lang, key = pair
    folder = 'sharecfgdata' if key in (ITEM, TASK) else 'sharecfg'
    url = f'{SOURCE}{lang.upper()}/{folder}/{key}.lua'
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={'User-Agent': 'Harbor-RD/2'}), timeout=20) as f:
                text = f.read().decode('utf-8').replace('\r', '')
            break
        except OSError:
            if attempt == 2:
                raise
            time.sleep(1 + attempt)
    pieces = re.split(r'(?m)^\t?(?:_G\.)?pg\.base\.' + key + r'\[(\d+)\] = \{\n', text)
    table = {int(k): v for k, v in zip(pieces[1::2], pieces[2::2])}
    if not table:
        raise ValueError('No public data for ' + key)
    return pair, table


def value(row, key, default=None):
    """Read a number, quoted string, long string, or nested integer list."""
    m = re.search(r'(?m)^\t{1,2}' + key +
                  r' = ("(?:[^"\\]|\\.)*"|\[\[[\s\S]*?\]\]|\d+|\{[\d\s,{}]*\})', row)
    if not m:
        return default
    literal = m[1]
    if literal.startswith('[['):
        return literal[2:-2].strip()
    if literal.startswith('{'):
        literal = literal.replace('{', '[').replace('}', ']')
        return json.JSONDecoder().raw_decode(literal)[0]
    if literal.startswith('"'):
        try:
            return json.loads(literal).strip()
        except ValueError:
            return literal[1:-1].strip()
    return int(literal)


def build(data):
    jp = {key: v for (lang, key), v in data.items() if lang == REGION.lower()}
    codes = {n: value(row, 'name') for n, row in data['cn', 'name_code'].items()}

    def labels(table, idx, key):
        result = {}
        for lang in LANG:
            text = value(data[lang, table].get(idx, ''), key, '')
            text = re.sub(r'\{namecode:(\d+)\}', lambda m: codes.get(int(m[1])) or m[0], text)
            text = re.sub(r'<[^>]+>', '', text)
            if key == 'desc':
                # Keep the actual requirement without the paragraph of story text.
                text = re.split(r'\n\s*\n', text)[-1].strip().lstrip('—―–-').strip()
            result[lang] = text
        return result

    def task(idx, delay=0):
        row = jp[TASK][idx]
        subtype = value(row, 'sub_type')
        target = value(row, 'target_num')
        ref = value(row, 'target_id')
        pairs = ref if subtype == 1041 else []
        types = sorted({tp for _, tp in pairs})
        nations = sorted({nation for nation, _ in pairs})
        side = None
        if pairs:
            if set(types) <= {1, 2, 3, 18, 19, 20, 23}:
                side = 'vanguard'
            elif set(types) <= {4, 5, 6, 7, 9, 10, 12, 13, 21, 24}:
                side = 'main'
        if not target or (subtype == 1041 and not pairs):
            raise ValueError('Missing task target ' + str(idx))
        return dict(id=idx, **labels(TASK, idx, 'name'), desc=labels(TASK, idx, 'desc'),
                    target=target, subtype=subtype, pairs=pairs, types=types, nations=nations,
                    side=side, open_need=value(row, 'open_need', []), unlock_hours=delay // 3600,
                    item_id=int(ref) if subtype == 1000 else None,
                    resource_id=int(ref) if subtype == 1002 else None)

    ships = {}
    blueprint_groups = {}
    for group, row in jp[BP].items():
        item_id = value(row, 'strengthen_item')
        blueprint_groups[item_id] = group
        blueprint = jp[ITEM][item_id]
        unit = value(blueprint, 'usage_arg')[0]
        rank = {4: 'PR', 5: 'DR'}[value(blueprint, 'rarity')]
        levels = value(row, 'strengthen_effect') + value(row, 'fate_strengthen')
        costs = [value(jp[GROWTH][i], 'need_exp') for i in levels]
        requirements = value(row, 'unlock_task_open_condition')
        tasks = [task(idx, delay) for idx, delay in value(row, 'unlock_task')]
        if (len(costs) not in (30, 35) or not unit or any(not n or n % unit for n in costs)
                or len(tasks) != 8 or not requirements):
            raise ValueError('Unexpected blueprint data ' + str(group))
        ships[group] = dict(group=group, series=value(row, 'blueprint_version'), rarity=rank,
                            blueprint_id=item_id, max_level=len(costs), exp_costs=costs,
                            exp_per_unit=unit, tasks=tasks, unlock_tasks=requirements,
                            unlock_desc=labels(BP, group, 'unlock_word'),
                            coin_price=value(row, 'price'), coin_enabled=bool(value(row, 'is_pursuing')))
    projects = {}
    for idx, row in jp[PROJECT].items():
        jp_name = value(data['jp',PROJECT].get(idx, ''), 'name') or value(row, 'name')
        cn, en = PROJECT_LABELS.get(jp_name, (jp_name, jp_name))
        code = value(data['cn', PROJECT].get(idx, ''), 'name') or str(idx)
        targets = [blueprint_groups[i] for t, i, count in value(row, 'drop_client', [])
                   if t == 2 and i in blueprint_groups]
        condition = value(row, 'condition')
        projects[idx] = dict(id=idx, cn=cn, jp=jp_name, en=en, duration=value(row, 'time'),
                             series=value(row, 'blueprint_version'), code=code,
                             consume=value(row, 'consume', []), rarity=value(row, 'rarity'),
                             target_group=targets[0] if len(targets) == 1 else None,
                             condition=task(condition) if condition else None)
    catchup = {version: dict(max_pr=value(row, 'obtain_max'), max_dr=value(row, 'obtain_max_per_ur'),
                             groups=value(row, 'char_choice'), dr_groups=value(row, 'ur_char'))
               for version, row in jp[CATCHUP].items()}
    if len(ships) < 47 or len(projects) < 700:
        raise ValueError('Incomplete research table')
    return dict(schema=1, region=REGION, ships=ships, projects=projects, catchup=catchup,
                source='https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/'+REGION)


def main():
    sources = [(lang, k) for lang in LANG for k in (BP, TASK)] + [
        (REGION.lower(), GROWTH), (REGION.lower(), ITEM), (REGION.lower(), CATCHUP), ('jp', PROJECT), ('en', PROJECT),
        ('cn', PROJECT), ('cn', 'name_code')]
    with ThreadPoolExecutor(max_workers=6) as pool:
        config = build(dict(pool.map(load, sources)))
    pending = TARGET.with_suffix('.pending')
    try:
        pending.write_text(json.dumps(config, separators=(',', ':'), ensure_ascii=False), encoding='utf-8')
        pending.replace(TARGET)
    finally:
        pending.unlink(missing_ok=True)
    print('JP research:', len(config['ships']), 'ships,', len(config['projects']), 'projects')


if __name__ == '__main__':
    main()
