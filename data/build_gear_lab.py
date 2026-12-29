"""Refresh JP Gear Lab routes, gear designs and Research Academy series.

Reads public table literals and public icon URLs only. No account data, game
connection, third-party code execution, or downloaded image files.
"""
from build_region import REGION
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone, timedelta
from html import unescape
import json
from pathlib import Path
import re
import time
from urllib.parse import quote
from urllib.request import Request, urlopen

HERE = Path(__file__).resolve().parent
TARGET = HERE / 'gear_lab.json'
JP = f'https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/{REGION}/'
ICONS = 'https://wiki.biligame.com/blhx/' + quote('装备研发')
LAB = 'equip_upgrade_data'
TREE = 'equip_upgrade_template'
PRINTS = 'compose_data_template'
PROJECT = 'technology_data_template'
BOX = 'item_virtual_data_statistics'
REF = {name: JP + ('sharecfgdata/' if name == BOX else 'sharecfg/') + name + '.lua'
       for name in (LAB, TREE, PRINTS, PROJECT, BOX)}


def fetch(url):
    for attempt in range(3):
        try:
            request = Request(url, headers={'User-Agent': 'Harbor-reference/2.2'})
            with urlopen(request, timeout=25) as response:
                return response.read().decode('utf-8').replace('\r', '')
        except OSError:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def records(name):
    text = fetch(REF[name])
    chunks = re.split(r'(?m)^\t?(?:_G\.)?pg\.base\.' + name + r'\[(\d+)\] = \{\n', text)
    if len(chunks) < 3:
        raise ValueError('Missing JP table ' + name)
    return name, {int(k): row for k, row in zip(chunks[1::2], chunks[2::2])}


def number(row, key):
    found = re.search(r'(?m)^\t{1,2}' + key + r' = (\d+),?$', row)
    if not found:
        raise ValueError('Missing ' + key)
    return int(found[1])


def array(row, key):
    found = re.search(r'(?m)^\t{1,2}' + key + r' = (\{[{}\d\s,]*\})', row)
    if not found:
        return []
    return json.JSONDecoder().raw_decode(found[1].replace('{', '[').replace('}', ']'))[0]


def icons(ids, labels):
    """Only accept known material names and exact HTTPS thumbnail hosts."""
    previous = json.loads(TARGET.read_text(encoding='utf8')).get('icons', {}) if TARGET.exists() else {}
    names = {labels[str(i)]['cn']: i for i in ids}
    images = {i: previous[str(i)] for i in ids if str(i) in previous}
    try:
        text = fetch(ICONS)
    except (OSError, UnicodeError):
        return images
    for alt, url in re.findall(r'<img alt="([^"]+)" src="([^"]+)"', text):
        item = names.get(re.sub(r'\.(jpg|png)$', '', unescape(alt)))
        if item is None:
            continue
        m = re.match(r'https://patchwiki\.biligame\.com/images/blhx/(?:thumb/)?'
                     r'([a-z0-9]/[a-z0-9]{2}/[a-z0-9]+\.(?:jpg|png))(?=/|$)', url)
        if m:
            images[item] = 'https://patchwiki.biligame.com/images/blhx/' + m[1]
    return images


def validate_graph(routes):
    done = set()

    def visit(target, path):
        if target in path:
            raise ValueError('Cycle in JP Gear Lab routes')
        if target in done:
            return
        for recipe in routes.get(target, []):
            visit(recipe['from'], path | {target})
        done.add(target)

    for key in routes:
        visit(key, set())


def build(tables, gear, labels):
    visible = {int(i) for text in tables[TREE].values() for i in re.findall(
        r'\{\s*\d+,\s*\d+,\s*(\d+),\s*(?:true|false)\s*\}', text.split('links =')[0])}
    routes, blueprints, materials = {}, {}, set()
    for recipe_id, text in tables[LAB].items():
        source, target = number(text, 'upgrade_from'), number(text, 'target_id')
        coins = number(text, 'coin_consume')
        needs = array(text, 'material_consume')
        if any(k not in visible or str(k) not in gear for k in (source, target)):
            raise ValueError(f'Unknown equipment in JP Gear Lab recipe {recipe_id}')
        if not needs or any(str(i) not in labels or count < 1 for i, count in needs):
            raise ValueError(f'Invalid materials in JP Gear Lab recipe {recipe_id}')
        materials.update(i for i, _ in needs)
        routes.setdefault(target, []).append({'id': recipe_id, 'from': source,
                                             'coins': coins, 'items': needs})
    validate_graph(routes)
    for text in tables[PRINTS].values():
        item, target = number(text, 'material_id'), number(text, 'equip_id')
        needed = number(text, 'material_num')
        if target in blueprints or str(target) not in gear or str(item) not in labels or not needed:
            raise ValueError(f'Invalid JP gear design {item}')
        blueprints[target] = dict(item=item, count=needed, coins=number(text, 'gold_num'))

    # A printed design is associated with a series only if that series displays
    # the exact design item in a project reward or its displayed reward pool.
    periods = {}
    for row in tables[PROJECT].values():
        period = number(row, 'blueprint_version')
        for kind, reward, _ in array(row, 'drop_client'):
            if kind != 2:
                continue
            for t, i, _ in array(tables[BOX].get(reward, ''), 'display_icon') + [[2, reward, 1]]:
                if t == 2:
                    periods.setdefault(i, set()).add(period)
    for entry in blueprints.values():
        entry['series'] = sorted(periods.get(entry['item'], []))
    if (len(routes) < 292 or len(blueprints) < 315 or len(materials) < 27 or
            sum(bool(d['series']) for d in blueprints.values()) < 86):
        raise ValueError('Incomplete JP upgrade, blueprint, or project references')
    return dict(schema=1, region=REGION, routes=routes, blueprints=blueprints,
                icons=icons(materials, labels), sources={**REF, 'icons': ICONS},
                updated=datetime.now(timezone(timedelta(hours=9))).date().isoformat())


def main():
    gear = json.loads((HERE / 'catalog.json').read_text(encoding='utf8'))['equips']
    labels = json.loads((HERE / 'items.json').read_text(encoding='utf8'))
    with ThreadPoolExecutor(max_workers=5) as pool:
        result = build(dict(pool.map(records, REF)), gear, labels)
    pending = TARGET.with_suffix('.pending')
    try:
        pending.write_text(json.dumps(result, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
        pending.replace(TARGET)
    finally:
        pending.unlink(missing_ok=True)
    print('Gear Lab recipes:', sum(map(len, result['routes'].values())),
          'targets:', len(result['routes']), 'designs:', len(result['blueprints']),
          'research:', sum(bool(x['series']) for x in result['blueprints'].values()),
          'icons:', len(result['icons']))


if __name__ == '__main__':
    main()
