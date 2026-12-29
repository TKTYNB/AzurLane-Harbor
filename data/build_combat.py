"""Build an offline weapon reference from public JP tables. No account access.
Run after build_catalog.py. Tables are parsed as literals, never evaluated.
"""
from build_region import REGION
from concurrent.futures import ThreadPoolExecutor
import collections
import functools
import gc
import json
from pathlib import Path
import re
import time
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
JP = f'https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/{REGION}/'
SHARDS = ('weapon_property', 'barrage_template', 'bullet_template')
DATA = ('ship_data_statistics', 'ship_data_template', 'equip_data_statistics',
        'equip_data_template', 'spweapon_data_statistics', 'aircraft_template')
CONFIG = ('ship_data_strengthen', 'ship_data_blueprint', 'ship_strengthen_blueprint',
          'transform_data_template', 'ship_meta_repair', 'ship_strengthen_meta', 'ship_meta_repair_effect')
ATTRS = ('cannon', 'torpedo', 'air', 'reload', 'hit', 'luck')
SLOTS = (1, 2, 4, 5, 7, 10)
ATTACK = {1, 2, 3, 4, 5, 7, 8, 9, 11, 12}
AIR = {7, 8, 9, 12}


def fetch(name):
    directory = 'sharecfg' if name in CONFIG else 'sharecfgdata'
    req = Request(JP + directory + '/' + name + '.lua', headers={'User-Agent': 'Harbor-reference/2'})
    for attempt in range(3):
        try:
            with urlopen(req, timeout=55) as resp:
                raw = resp.read().decode('utf-8').replace('\r', '')
            break
        except OSError:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)
    chunks = re.split(r'(?m)^\t?(?:_G\.)?pg\.base\.' + name + r'\[(\d+)\] = \{\n', raw)
    if len(chunks) < 3:
        raise ValueError('Public table changed: ' + name)
    return name, {int(i): row for i, row in zip(chunks[1::2], chunks[2::2])}


def project(items):
    return [items[k] if len(items) > k else 0 for k in SLOTS]


@functools.lru_cache(maxsize=None)
def pattern(key):
    return re.compile(r'(?m)^\t{1,2}' + key + r' = ("[^"\n]*"|[-\d.]+|\{[\d\s,.\-]*\})')


def read(row, key, default=None):
    m = pattern(key).search(row)
    if not m:
        return default
    text = m[1]
    if text.startswith('"'):
        return text[1:-1]
    if text.startswith('{'):
        return json.loads(text.replace('{', '[').replace('}', ']'))
    return float(text) if '.' in text else int(text)


def getter(rows):
    @functools.lru_cache(maxsize=None)
    def value(i, key):
        row = rows.get(i, '')
        val = read(row, key)
        if val is None and (parent := read(row, 'base')) and parent != i:
            return value(parent, key)
        return val
    return value


def weapon_tables(data, catalog):
    weapon, barrage, bullet = (getter(data[t]) for t in SHARDS)
    aircraft = getter(data['aircraft_template'])
    equips = getter(data['equip_data_statistics'])
    eq_level = getter(data['equip_data_template'])
    sp = getter(data['spweapon_data_statistics'])

    def benefits(source, item):
        stats = [0] * len(ATTRS)
        for j in ('1', '2', '3'):
            attr = source(item, 'attribute_' + j)
            if attr in ATTRS:
                stats[ATTRS.index(attr)] += int(source(item, 'value_' + j) or 0)
        return stats

    def shots(i, stat):
        if weapon(i, 'attack_attribute') != stat:
            return []
        ids, arcs = weapon(i, 'bullet_ID'), weapon(i, 'barrage_ID')
        dmg, corr = weapon(i, 'damage'), weapon(i, 'corrected')
        ratio = weapon(i, 'attack_attribute_ratio')
        if not ids or not arcs or len(ids) != len(arcs) or not dmg or not corr or ratio is None:
            return []
        result = []
        for j, k in zip(ids, arcs):
            armor = bullet(j, 'damage_type')
            first, second = barrage(k, 'primal_repeat'), barrage(k, 'senior_repeat')
            if (not armor or len(armor) != 3 or first is None or second is None
                    or first < 0 or second < 0 or barrage(k, 'trans_ID') not in (-1, 0)):
                return []
            result.append([dmg, (1 + first) * (1 + second), corr, ratio, *armor])
        return result

    def payload(item, tp, wid):
        if tp in AIR:
            ids = aircraft(wid, 'weapon_ID')
            if not ids or weapon(wid, 'type') != 10:
                return None
            result = []
            for i in ids:
                if weapon(i, 'type') == 4:  # Machine guns engage air targets.
                    continue
                parts = shots(i, 4)
                if weapon(i, 'type') not in (2, 3) or not parts:
                    return None
                result.extend(parts)
            return result
        parts = shots(wid, 2 if tp == 5 else 1)
        label = str(equips(item, 'damage') or '')
        match = re.fullmatch(r'(\d+)\s*[x×]\s*(\d+)', label)
        # Reject charge weapons and configurations whose advertised shot count
        # does not agree with the decoded burst.
        if (not parts or not match or int(match[1]) != parts[0][0]
                or int(match[2]) != sum(p[1] for p in parts)):
            return None
        return parts

    catalog_eq, catalog_sp = catalog['equips'], catalog['spweapons']
    equipment, augments = {}, {}
    for key, base in catalog['equip_base'].items():
        if str(base) not in catalog_eq:
            continue
        i = int(key)
        level = eq_level(i, 'level')
        if not level:
            continue
        row = {'stats': benefits(equips, i)}
        tp = catalog_eq[str(base)]['type']
        if tp in ATTACK:
            ids = equips(i, 'weapon_id')
            if ids:
                row.update(reload=weapon(ids[0], 'reload_max'), shots=payload(i, tp, ids[0]))
        equipment.setdefault(base, {})[level - 1] = row
    for key, base in catalog['spweapon_base'].items():
        if str(base) in catalog_sp and (level := sp(int(key), 'level')):
            values = benefits(sp, int(key))
            indices = [ATTRS.index(a) if a in ATTRS else -1
                       for a in (sp(int(key), 'attribute_1'), sp(int(key), 'attribute_2'))]
            augments.setdefault(base, {})[level - 1] = [values, indices]
    return equipment, augments


def ship_tables(data, catalog):
    ship = getter(data['ship_data_statistics'])
    tmp = getter(data['ship_data_template'])
    blue = data['ship_data_blueprint']
    normal = data['ship_data_strengthen']
    ships = {}
    for k in catalog['templates']:
        i = int(k)
        base = ship(i, 'attrs')
        growth = ship(i, 'attrs_growth')
        mounts, eff = ship(i, 'base_list'), ship(i, 'equipment_proficiency')
        if not (base and growth and mounts and eff):
            continue
        group = tmp(i, 'group_type')
        row = dict(base=project(base), gain=project(growth), mounts=mounts, eff=eff,
                   type=ship(i, 'type'), armor=ship(i, 'armor_type'), group=group,
                   preload=ship(i, 'preload_count') or [])
        extra = project(ship(i, 'attrs_growth_extra') or [0]*6)
        if any(extra):
            row['extra'] = extra
        if row['type'] in (4, 5, 10, 13):
            # Main battery firing waves, distinct from stored shots.
            hidden = tmp(i, 'hide_buff_list') or []
            row['waves'] = next((n for tag, n in ((20002, 4), (20001, 3), (2, 3),
                                                   (20000, 2), (1, 2)) if tag in hidden), 1)
        if row['type'] in (6, 7):
            row['planeSlots'] = [j for j in range(3) if
                                 AIR.intersection(tmp(i, 'equip_' + str(j + 1)) or [])]
        strengthen = tmp(i, 'strengthen_id')
        if strengthen in normal:
            row['cost'] = project([0] + read(normal[strengthen], 'level_exp'))
            row['maximum'] = project([0] + read(normal[strengthen], 'durability'))
        ships[i] = row
    nodes = {}
    for i, row in data['transform_data_template'].items():
        part = row.split('\n\t\teffect = ', 1)[-1].split('\n\t\tship_id =', 1)[0]
        levels = []
        for step in re.findall(r'\{([^{}]*)\}', part):
            values = {k: float(x) for k, x in re.findall(r'(\w+) = (-?[\d.]+)', step)}
            levels.append([values.get(name, 0) for name in
                           ATTRS + tuple('equipment_proficiency_' + str(n) for n in (1, 2, 3))])
        if any(any(step) for step in levels):
            nodes[i] = levels
    meta = {}
    for i, row in data['ship_meta_repair'].items():
        field = re.search(r'effect_attr = \{\s*"(\w+)",\s*(\d+)', row)
        exp = read(row, 'repair_exp')
        if not field or not exp:
            raise ValueError(f'Unexpected META repair node {i}')
        # All completed nodes contribute XP, even when their stat is outside the model.
        meta[i] = [ATTRS.index(field[1]) if field[1] in ATTRS else -1, int(field[2]), exp]
    milestones = {}
    for group, row in data['ship_strengthen_meta'].items():
        total = read(row, 'repair_total_exp')
        section = row.partition('\n\t\trepair_effect = {')[2].partition('\n\t\t}')[0]
        steps = re.findall(r'\{\s*(\d+),\s*(\d+)\s*\}', section)
        if not total or not steps or steps[-1][0] != '100':
            raise ValueError(f'Unexpected META repair thresholds for {group}')
        milestones[group] = []
        for percent, key in steps:
            effect = data['ship_meta_repair_effect'][int(key)]
            attrs = effect.partition('\n\t\teffect_attr = {')[2].partition('\n\t\t}')[0]
            changes = dict(re.findall(r'"(\w+)",\s*(-?\d+)', attrs))
            if not changes:
                raise ValueError(f'Missing META repair effect {key}')
            bonus = [int(changes.get(attr, 0)) for attr in ATTRS]
            # Equivalent to 100 * earned / total >= percent for integer XP.
            required = (total * int(percent) + 99) // 100
            milestones[group].append([required, bonus])
    bp = {}
    for group, row in blue.items():
        steps = []
        if any(v!=100 for v in read(row,'attr_exp')):
            raise ValueError('Recheck PR stat unit conversion')
        for idx in read(row, 'strengthen_effect') + (read(row,'fate_strengthen') or []):
            effect = data['ship_strengthen_blueprint'][idx]
            steps.append([project([0]+read(effect, 'effect')),
                          read(effect, 'effect_equipment_proficiency') or [],
                          read(effect, 'effect_base') or [],
                          read(effect, 'effect_preload') or [],
                          sum(map(int, re.findall(r'"luck",\s*(-?\d+)',effect))), read(effect,'need_exp')])
        bp[group] = steps
    return ships, nodes, meta, milestones, bp


def main():
    catalog = json.loads((HERE / 'catalog.json').read_text(encoding='utf-8'))
    tables = DATA + CONFIG + tuple(k + ext for k in SHARDS for ext in ('_1', '_2'))
    with ThreadPoolExecutor(max_workers=5) as pool:
        data = dict(pool.map(fetch, tables))
    for name in SHARDS:
        data[name] = data.pop(name + '_1') | data.pop(name + '_2')
    ships, retro, meta, milestones, blueprints = ship_tables(data, catalog)
    equipment, augments = weapon_tables(data, catalog)
    del data
    gc.collect()
    supported = collections.Counter()
    for base, levels in equipment.items():
        tp = catalog['equips'][str(base)]['type']
        for entry in levels.values():
            if tp in ATTACK:
                supported['supported' if entry.get('shots') is not None else 'excluded'] += 1
    if len(ships) < 3500 or supported['supported'] < 3000:
        raise ValueError('Incomplete JP combat data')
    result = dict(schema=2, region=REGION, ships=ships, retro=retro, meta=meta, metaMilestones=milestones,
                  blueprints=blueprints, equipment=equipment, augments=augments)
    target = HERE / 'combat.json'
    pending = target.with_suffix('.pending')
    try:
        pending.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)
    print('Templates:', len(ships), 'equipment:', len(equipment), 'augments:', len(augments), dict(supported))


if __name__ == '__main__':
    main()
