"""Offline snapshot builder. Only the listed gameplay records are consumed.

Public data definitions: https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP
net/protocol/{common,p11,p12,p14,p15,p17,p19,p25}_pb.lua and
sharecfg/{player_resource,ship_data_by_type}.lua
"""
import collections
from datetime import datetime
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent
if str(ROOT) not in sys.path:
    sys.path.append(str(ROOT))
from ships_jp import message, scalar, unpack_ship
import profiles

SOURCE = 'https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/main/JP/'
PROTO = SOURCE + 'net/protocol/'
TEAMS = {'main': (4, 5, 6, 7, 10, 12, 13, 21, 24),
         'vanguard': (1, 2, 3, 18, 19, 20, 23), 'submarine': (8, 17, 22)}


def database(region='JP'):
    return json.loads((profiles.data_dir(region, ROOT) / 'dict.json').read_text(encoding='utf-8'))


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def packets(data):
    """Start at SC_11003. Require a contiguous series up to the login completion.

    No searches for arbitrary protobufs in the stream, no handling of credentials
    or chat. Ignore incomplete unrelated traffic after the required messages.
    """
    for hit in re.finditer(rb'\x00\x2a\xfb..\x08', data, re.S):
        offset = hit.start() - 2
        result = collections.defaultdict(list)
        while 0 <= offset <= len(data) - 7 and not data[offset + 2]:
            end = offset + 2 + int.from_bytes(data[offset:offset + 2], 'big')
            if end < offset + 7 or end > len(data):
                break
            code = int.from_bytes(data[offset + 3:offset + 5], 'big')
            if code == 11002:
                if result[12001]:
                    result[code].append(data[offset + 7:end])
                    return result
                break
            if code in (11003, 12001, 12010, 12031, 12101, 14001, 14200, 15001, 17001, 19001,
                        20001, 25001, 63000, 63100):
                result[code].append(data[offset + 7:end])
            offset = end
    raise ValueError('未收到完整的登录数据')


def single(parts, code):
    require(len(parts.get(code, [])) == 1, f'缺少或重复的数据段 SC_{code}')
    return message(parts[code][0])


def unique(rows, key, title):
    ids = [r[key] for r in rows]
    require(all(ids) and len(ids) == len(set(ids)), title + '编号缺失或重复')


def dock_data(parts, db, stamp, region='JP'):
    batches = [single(parts, 12001)] + [message(x) for x in parts.get(12010, [])]
    require(all(set(b) == {1} for b in batches), '舰船数据不完整')
    ships = [unpack_ship(row) for batch in batches for row in batch[1]]
    require(ships, '没有舰船数据')
    unique(ships, 'id', '舰船')
    missing = dict(ships=0, skills=0, equips=0, spweapons=0)

    def lookup(category, key):
        row = db[category].get(str(key), {})
        if not row:
            missing[category] += 1
        return row

    for s in ships:
        t = s['template_id']
        d = lookup('ships', t)
        s['married'] = bool(s.pop('propose'))
        s['affinity_display'] = min(s['intimacy'] // 100, 200 if s['married'] else 100)
        s['npc'] = bool(s['activity_npc'])
        s['name_jp'] = d.get('jp')
        s['name_cn'] = d.get('cn')
        s['ship_type'] = d.get('type_cn')
        s['group'] = d.get('group')
        s['stars'] = d.get('star')
        s['breakout'] = d.get('breakout') if t not in (100001, 100011, 100021) else None
        s['modernized'] = bool(d.get('retrofit') or any(
            x['id'] == d.get('retrofit_node') and x['level'] for x in s['transform']
        )) if d else None
        for key, category, idkey in [('skills', 'skills', 'id'), ('equip', 'equips', 'id'),
                                     ('spweapon', 'spweapons', 'template_id')]:
            for i, v in enumerate(s[key], 1):
                if key == 'equip':
                    v['slot'] = i
                if not v[idkey]:
                    continue
                definition = lookup(category, v[idkey])
                v['name_cn'] = definition.get('cn')
                v['name_jp'] = definition.get('jp')
                if key == 'skills':
                    v['max_level'] = definition.get('max_level')
                else:
                    v['enhancement'] = definition.get('level')
        require(s['max_level'] and s['level'] <= s['max_level'] and 0 <= s['energy'] <= 150,
                '舰船等级或心情数值异常')
        require(all(sk['level'] and 1 <= sk['level'] <= 10 for sk in s['skills']), '技能等级异常')
    ships.sort(key=lambda s: (s['npc'], -s['level'], -s['intimacy'], s['id']))
    owned = [s for s in ships if not s['npc']]
    require(owned, '没有常驻舰船')
    summary = dict(owned=len(owned), npc=len(ships) - len(owned),
                   lv125=sum(s['level'] == 125 for s in owned),
                   lv120_plus=sum(s['level'] >= 120 for s in owned),
                   married=sum(s['married'] for s in owned),
                   lv1=sum(s['level'] == 1 for s in owned),
                   skills=sum(len(s['skills']) for s in owned),
                   equipped=sum(bool(v['id']) for s in owned for v in s['equip']),
                   augments=sum(len(s['spweapon']) for s in owned))
    return dict(region=region, capture_end_local=stamp, source=f'MuMu {region} / SC_12001 + SC_12010',
                batch_sizes=[len(b[1]) for b in batches], summary=summary, unmapped_rows=missing,
                references=[f'https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/{region}/net/protocol',
                            'https://github.com/AzurLaneTools/AzurLaneData'], ships=ships)


def warehouse_data(parts, dock, db):
    inv = single(parts, 14001)
    stock = {}
    for v in inv.get(1, []):
        info = message(v)
        k, n = scalar(info, 1), scalar(info, 2)
        require(k and k not in stock and n and n > 0, '仓库装备条目异常')
        stock[k] = n
    augments = []
    keys = ('id', 'template_id', 'attr_1', 'attr_2', 'attr_temp_1', 'attr_temp_2', 'effect', 'pt')
    for v in inv.get(3, []) + [v for p in parts.get(14200, []) for v in message(p)[1]]:
        obj = message(v)
        augments.append({k: scalar(obj, i) for i, k in enumerate(keys, 1)})
    owned = [s for s in dock['ships'] if not s['npc']]
    worn = collections.Counter(v['id'] for s in owned for v in s['equip'] if v['id'])
    worn_sp = [v for s in owned for v in s['spweapon']]
    unique(augments + worn_sp, 'id', '特殊兵装')
    aug_inventory = collections.Counter(x['template_id'] for x in augments)
    aug_worn = collections.Counter(x['template_id'] for x in worn_sp)

    def summarize(category, inventory, equipped):
        rows = []
        for k, count in inventory.items():
            meta = db[category].get(str(k))
            require(meta, '仓库中有新版装备，请先更新本服资料库')
            rows.append(dict(template_id=k, **meta, idle=count, equipped_same_id=equipped[k]))
        return sorted(rows, key=lambda r: (-(r['level'] or 0), -(r.get('rarity') or 0),
                                            -r['idle'], r['template_id']))

    region = dock['region']
    return dict(region=region, capture_end_local=dock['capture_end_local'],
                equipment=summarize('equips', stock, worn),
                augments=summarize('spweapons', aug_inventory, aug_worn),
                augment_instances=augments, source=PROTO.replace('/JP/', f'/{region}/') + 'p14_pb.lua',
                equipped_scope='Non-NPC ships, same template ID including enhancement level')


def _commander(raw):
    # Only gameplay attributes are needed. Ignore names and timestamps.
    rec = message(raw)
    skills = []
    for data in rec.get(9, []):
        skill = message(data)
        skills.append(dict(id=scalar(skill, 1), exp=scalar(skill, 2, 0)))

    abilities = rec.get(6, [])
    level, template = scalar(rec, 3), scalar(rec, 2)
    require(template and level and 1 <= level <= 100
            and all(type(n) is int for n in abilities)
            and all(s['id'] for s in skills), '指挥喵字段不完整')
    return dict(id=scalar(rec, 1), template_id=template, level=level,
                abilities=abilities, skills=skills)


def _commander_seats(fleet, commander_ids):
    seats = []
    for data in fleet.get(4, []):
        seat = message(data)
        pos, cid = scalar(seat, 1), scalar(seat, 2)
        if not cid:
            continue
        require(pos in (1, 2) and cid in commander_ids, '指挥喵派遣信息不完整')
        seats.append(dict(pos=pos, id=cid))
    unique(seats, 'pos', '派遣位置')
    unique(seats, 'id', '派遣指挥喵')
    return sorted(seats, key=lambda s: s['pos'])


def commander_data(parts):
    # A missing roster must not look like a verified empty cattery.
    roster = single(parts, 25001)
    cats = [_commander(raw) for raw in roster.get(1, [])]
    unique(cats, 'id', '指挥喵')
    ids = {c['id'] for c in cats}
    assignments = {}
    for raw in single(parts, 12101).get(1, []):
        fleet = message(raw)
        seats = _commander_seats(fleet, ids)
        assignments[scalar(fleet, 1)] = seats
    return cats, assignments


def _next_tick_seconds(parts, stamp):
    # JP BayProxy schedules all ships from SC_12031, not the dorm EXP timer.
    try:
        previous = scalar(single(parts, 12031), 1)
        login = scalar(single(parts, 11002), 1)
        captured = int(datetime.fromisoformat(stamp).timestamp())
    except (ValueError, TypeError, IndexError, OverflowError, OSError):
        return None
    # Don't advance the recorded mood or extrapolate across a stale capture.
    if previous and login and previous <= login <= captured < previous + 360:
        return previous + 360 - captured
    return None


def dorm_data(parts, by_id, stamp):
    # Dorm.exp_pos applies to both floors. The list gives floors, not seat indices.
    try:
        dorm = single(parts, 19001)
        floors, capacity = scalar(dorm, 7), scalar(dorm, 8)
        if floors not in (1, 2) or capacity not in range(2, 7):
            return None
        ships = []
        counts = collections.Counter()
        for raw in dorm.get(5, []):
            row = message(raw)
            ship_id, floor, template = scalar(row, 1), scalar(row, 2), scalar(row, 5)
            ship = by_id.get(ship_id)
            if not ship or ship['npc'] or not template or template != ship['template_id']:
                return None
            if floor not in range(1, floors + 1) or counts[floor] >= capacity:
                return None
            counts[floor] += 1
            ships.append(dict(id=ship_id, floor=floor))
        unique(ships, 'id', '后宅舰船')
    except (ValueError, TypeError, IndexError, KeyError):
        return None
    return dict(floors=floors, capacity=capacity, ships=ships,
                next_tick_seconds=_next_tick_seconds(parts, stamp))


def extra_data(parts, dock, db):
    stats = single(parts, 17001)
    retrofits = set(stats.get(6, []))
    groups = []
    for row in stats.get(3, []):
        rec = message(row)
        group = scalar(rec, 1)
        lv = scalar(rec, 7)
        require(group and lv and 1 <= lv <= 150, '图鉴记录异常')
        groups.append(dict(id=group, star=scalar(rec, 2), married=bool(scalar(rec, 5)),
                           intimacy_max=scalar(rec, 6), lv_max=lv, modernized=group in retrofits))
    unique(groups, 'id', '图鉴')
    unlocked = {g['id'] for g in groups}
    current = {s['group'] for s in dock['ships'] if not s['npc'] and s['group']}
    require(current <= unlocked and retrofits <= unlocked and unlocked, '图鉴与船坞数据不一致')
    by_id = {s['id']: s for s in dock['ships']}
    fleets = []
    for row in single(parts, 12101).get(1, []):
        rec = message(row)
        ids = rec.get(3, [])
        require(len(ids) == len(set(ids)), '编队舰船重复')
        fleet = dict(id=scalar(rec, 1), ship_ids=ids, main=[], vanguard=[], submarine=[], unknown=[])
        for ship_id in ids:
            template = by_id.get(ship_id, {}).get('template_id')
            ship_type = db['ships'].get(str(template), {}).get('type')
            team = next((k for k, types in TEAMS.items() if ship_type in types), 'unknown')
            fleet[team].append(ship_id)
        fleets.append(fleet)
    unique(fleets, 'id', '编队')
    player_info = single(parts, 11003)
    player = {k: scalar(player_info, i) for i, k in
              [(3, 'level'), (4, 'exp'), (10, 'ship_bag_max'), (11, 'equip_bag_max')]}
    for raw in player_info.get(5, []):
        item = message(raw)
        name = {1: 'gold', 2: 'oil'}.get(scalar(item, 1))
        if name:
            player[name] = scalar(item, 2)
    require(all(player.get(k) is not None for k in ('level', 'gold', 'oil')), '指挥官资源缺失')
    items = []
    for row in single(parts, 15001).get(1, []):
        rec = message(row)
        items.append(dict(id=scalar(rec, 1), count=scalar(rec, 2)))
    unique(items, 'id', '道具')
    try:
        cats, assignments = commander_data(parts)
        for fleet in fleets:
            fleet['commanders'] = assignments[fleet['id']]
    except (ValueError, TypeError, IndexError, KeyError):
        cats = None
    region = dock['region']
    source = SOURCE.replace('/JP/', f'/{region}/')
    return dict(region=region, capture_end_local=dock['capture_end_local'], player=player, commanders=cats,
                dorm=dorm_data(parts, by_id, dock['capture_end_local']),
                groups=sorted(groups, key=lambda g: g['id']),
                fleets=sorted(fleets, key=lambda f: f['id']),
                items=sorted(items, key=lambda i: i['id']),
                references=[source + 'net/protocol/' + p + '_pb.lua'
                            for p in ('p11', 'p12', 'p15', 'p17', 'p19', 'p25', 'common')] +
                [source + 'sharecfg/' + p + '.lua' for p in ('player_resource', 'ship_data_by_type')])


def account_key(parts, region):
    # Public SC_11003.id and register_time are both required. Never save the raw values.
    player = single(parts, 11003)
    return profiles.identity(region, scalar(player, 1), scalar(player, 22))


def decode(data, stamp, db, region='JP'):
    return decode_parts(packets(data), stamp, db, region)


def decode_parts(parts, stamp, db, region):
    require(region in profiles.REGIONS, '区服无效')
    dock = dock_data(parts, db, stamp, region)
    warehouse = warehouse_data(parts, dock, db)
    extra = extra_data(parts, dock, db)
    try:
        from research import snapshot
        research = snapshot(parts, dock, extra)
    except Exception as exc:
        # Research is optional. Replace an older snapshot with an explicit
        # unavailable record, never a stale set of tasks from another sync.
        error = str(exc) if type(exc) is ValueError and str(exc) else '科研数据不可用，请更新资料后重新同步'
        research = dict(available=False, region=region, capture_end_local=stamp, error=error)
    return dict(dock=dock, warehouse=warehouse, extra=extra, research=research)
