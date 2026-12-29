"""Derive an offline R&D snapshot from three public gameplay message types.

SC_63000 / SC_63100 from p63_pb.lua, SC_20001 / TASKINFO from p20_pb.lua
and common_pb.lua. No file outside the local data directory is accessed here.
"""
from datetime import datetime
import json
from pathlib import Path

from ships_jp import message, scalar
import profiles

CONFIG = Path(__file__).resolve().parent / 'data' / 'research.json'


def require(ok, text):
    if not ok:
        raise ValueError(text)


def single(parts, code):
    require(len(parts.get(code, [])) == 1, f'缺少或重复的科研数据段 SC_{code}')
    return message(parts[code][0])


def task_status(definition, records, missing='unknown'):
    task = records.get(definition['id'])
    status = missing
    progress = accepted = submitted = None
    if task:
        progress = scalar(task, 2)
        accepted = scalar(task, 3)
        submitted = scalar(task, 4)
        if submitted:
            status = 'claimed'
        elif progress is not None:
            status = 'ready' if progress >= definition['target'] else 'in_progress'
    return dict(definition, status=status, progress=progress,
                accepted_at=accepted, submitted_at=submitted)


def ship_status(cfg, info, records, inventory, owned, capture_epoch):
    group = cfg['group']
    ship_id = scalar(info, 2, 0)
    start_time = scalar(info, 3, 0)
    duration = scalar(info, 6, 0)
    level = scalar(info, 4, 0)
    exp = scalar(info, 5, 0)
    if ship_id:
        require(ship_id in owned and owned[ship_id]['group'] == group, '科研舰船与船坞不匹配')
        state = 'built'
    elif start_time:
        state = 'active'
    elif info:
        state = 'paused'
    else:
        state = 'unstarted'
    costs = cfg['exp_costs']
    unit = cfg['exp_per_unit']
    require(0 <= level <= len(costs), '强化等级超出资料库范围')
    next_exp = costs[level] if level < len(costs) else None
    require((next_exp and 0 <= exp < next_exp) or not exp, '强化经验超出资料库范围')
    # Costs per level are denominated in EXP, inventory counts individual units.
    dev_exp = sum(costs[level:30]) - (exp if level < 30 else 0)
    fate_exp = sum(costs[max(level, 30):]) - (exp if level >= 30 else 0)
    need_dev = (dev_exp + unit - 1) // unit
    need_fate = (fate_exp + unit - 1) // unit
    stock = inventory.get(cfg['blueprint_id'], 0)
    gap_dev = max(0, need_dev - stock)
    gap_total = max(0, need_dev + need_fate - stock)
    elapsed = duration + (max(0, capture_epoch - start_time) if state == 'active' else 0)
    unlock_records = [records.get(tid) for tid in cfg['unlock_tasks']]
    unlocked = None
    if state != 'unstarted':
        unlocked = True
    elif all(unlock_records):
        unlocked = all(scalar(record, 4) for record in unlock_records)
    tasks = []
    for definition in cfg['tasks']:
        # Submitted task rows can disappear after a ship has been built.
        # Do not manufacture exact progress or submission times for absent rows.
        missing = 'unknown'
        if state != 'built':
            before_time = definition['unlock_hours'] * 3600 > elapsed
            unmet = any(not scalar(records.get(i, {}), 4) for i in definition['open_need'])
            if before_time or unmet or state == 'unstarted':
                missing = 'locked'
        tasks.append(task_status(definition, records, missing))
    result = {k: v for k, v in cfg.items() if k not in ('exp_costs', 'tasks')}
    result.update(state=state, ship_id=ship_id, start_time=start_time, start_duration=duration,
                  unlocked=unlocked, tasks=tasks, level=level, exp=exp, next_exp=next_exp,
                  stock=stock, need_dev=need_dev, need_fate=need_fate, gap_dev=gap_dev,
                  gap_fate=gap_total - gap_dev, gap_total=gap_total)
    return result


def lab_status(lab, config, records):
    def project(data):
        info = message(data)
        idx = scalar(info, 1)
        row = config['projects'].get(str(idx))
        require(row, f'项目 {idx} 不在资料库，请更新科研资料')
        condition = row.get('condition')
        return dict(row, time=scalar(info, 2),
                    condition=task_status(condition, records) if condition else None)

    projects = []
    for raw in lab.get(1, []):
        pool = message(raw)
        for entry in pool.get(3, []):
            projects.append(dict(project(entry), pool_id=scalar(pool, 1),
                                 pool_target=scalar(pool, 2)))
    queue = [project(raw) for raw in lab.get(4, [])]
    catchup = dict(version=0, target=0, max_pr=None, max_dr=None, pr_count=None, dr_count=None)
    history = []
    for raw in lab.get(3, []):
        record = message(raw)
        version, target = scalar(record, 1), scalar(record, 2)
        catchup.update(version=version, target=target)
        for value in record.get(3, []):
            series = message(value)
            n = scalar(series, 1)
            dr = {}
            for item in series.get(3, []):
                entry = message(item)
                dr[scalar(entry, 1)] = scalar(entry, 2)
            history.append(dict(version=n, pr_count=scalar(series, 2), dr_counts=dr))
            if n == version:
                catchup.update(pr_count=scalar(series, 2), dr_count=dr.get(target, 0))
        limits = config.get('catchup', {}).get(str(version), {})
        catchup.update(max_pr=limits.get('max_pr'), max_dr=limits.get('max_dr'))
    catchup['history'] = history
    return dict(projects=projects, queue=queue, refresh_flag=scalar(lab, 2), catchup=catchup)


def snapshot(parts, dock, extra, config=None):
    region = dock.get('region', 'JP')
    require(region in profiles.REGIONS and extra.get('region', region) == region, '科研区服不匹配')
    if config is None:
        path = CONFIG if region == 'JP' else profiles.data_dir(region) / 'research.json'
        config = json.loads(path.read_text(encoding='utf-8'))
    require(config.get('schema') == 1 and config['region'] == region, '科研资料版本不匹配')
    stamp = dock['capture_end_local']
    require(stamp == extra['capture_end_local'], '科研与仓库的时间不一致')
    epoch = int(datetime.fromisoformat(stamp).timestamp())
    player = single(parts, 63100)
    lab = single(parts, 63000)
    tasks = single(parts, 20001)
    require(tasks.get(1), '任务列表为空')
    inventory = {item['id']: item['count'] for item in extra['items']}
    owned = {s['id']: s for s in dock['ships'] if not s['npc']}
    unlock_ids = {i for row in config['ships'].values() for i in row['unlock_tasks']}
    ids = {task['id'] for row in config['ships'].values() for task in row['tasks']}
    ids.update(unlock_ids)
    ids.update(p['condition']['id'] for p in config['projects'].values() if p['condition'])
    records = {}
    for raw in tasks[1]:
        rec = message(raw)
        key = scalar(rec, 1)
        if key in ids:
            require(key not in records, '科研任务重复')
            records[key] = rec
    blueprints = {}
    for raw in player.get(1, []):
        row = message(raw)
        group = scalar(row, 1)
        require(str(group) in config['ships'], f'科研舰船 {group} 未收录，请更新科研资料')
        require(group not in blueprints, '科研开发记录重复')
        blueprints[group] = row
    ships = [ship_status(row, blueprints.get(row['group'], {}), records, inventory, owned, epoch)
             for row in config['ships'].values()]
    ships.sort(key=lambda r: (r['series'], r['group']))
    active = [s['group'] for s in ships if s['state'] == 'active']
    require(len(active) <= 1, '出现多个正在开发的舰船')
    expected = {s['group'] for s in owned.values() if str(s['group']) in config['ships']}
    require(expected == {s['group'] for s in ships if s['state'] == 'built'}, '科研与船坞记录不完整')
    return dict(available=True, region=region, capture_end_local=stamp, capture_epoch=epoch,
                active=active[0] if active else None, cold_time=scalar(player, 2), ships=ships,
                daily_catchup_strengthen=scalar(player, 3),
                daily_catchup_strengthen_ur=scalar(player, 4),
                source='SC_63100 + SC_20001 + SC_63000 + SC_15001',
                **lab_status(lab, config, records))
