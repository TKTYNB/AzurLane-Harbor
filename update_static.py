"""Build and validate Harbor's public data in isolation, then publish by file.

The caller serializes update and sync requests. Publishing uses same-volume
replaces and keeps recovery copies if reverting a failed replace also fails.
"""
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import stat
import subprocess
import sys
import tempfile
import time
import re
import threading
from urllib.request import Request, urlopen

import profiles


ROOT = Path(__file__).resolve().parent
BANNER_JOB = ('data/build_banners.py', ('banners',))
# For a pool refresh these are imports only. Neither catalog builder runs.
REGION_SCRIPT = 'data/build_region.py'
BANNER_SCRIPTS = (REGION_SCRIPT, 'data/build_catalog.py', 'data/build_construction.py', BANNER_JOB[0])
EVENT_JOB = ('data/build_events.py', ('event_rules', 'fuel'))
EVENT_SCRIPTS = (REGION_SCRIPT, 'data/build_catalog.py', 'data/build_combat.py',
                 'data/build_construction.py', 'data/build_event_rules.py', 'data/build_fuel.py', EVENT_JOB[0])
PANEL_SCRIPT = 'data/build_panels.py'
PARTS = {
    'ships': {
        'dict': ('ships', 'skills'),
        'catalog': ('ships', 'templates', 'ship_types', 'nations', 'art_assets'),
        'combat': ('ships', 'retro', 'meta', 'metaMilestones', 'blueprints'),
        'event_rules': ('ships', 'retro'),
        'fuel': ('templates', 'ratios', 'updated'),
        'items': None, 'sources': None, 'research': None, 'construction': None, 'campaign': None,
    },
    'equipment': {
        'dict': ('equips', 'spweapons', 'skills'),
        'catalog': ('equips', 'spweapons', 'equip_base', 'spweapon_base', 'equip_types'),
        'combat': ('equipment', 'augments'),
        'event_rules': ('equipment', 'augments'),
        'items': None, 'gear_lab': None,
    }
}
_check_lock = threading.Lock()
_checks = {}
JOBS = (
    ('data/build_dict.py', ('dict',)),
    ('data/build_items.py', ('items', 'skills_en')),
    ('data/build_catalog.py', ('catalog',)),
    ('research_build.py', ('research',)),
    ('data/build_sources.py', ('sources',)),
    ('data/build_combat.py', ('combat',)),
    ('data/build_event_rules.py', ('event_rules',)),
    ('data/build_campaign.py', ('campaign',)),
    ('data/build_fuel.py', ('fuel',)),
    ('data/build_gear_lab.py', ('gear_lab',)),
    ('data/build_cats.py', ('cats',)),
    ('data/build_construction.py', ('construction',)),
    BANNER_JOB,
)
# No globbing: bundled economy presets and all user files are outside this list.
OUTPUTS = tuple(key + '.json' for _, names in JOBS for key in names)
FLAGS = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


class RecoveryNeeded(RuntimeError):
    """The recovery directory must survive cleanup for manual restoration."""


def _stamp(path):
    try:
        info = path.lstat()
    except FileNotFoundError:
        return None
    if (not stat.S_ISREG(info.st_mode) or
            getattr(info, 'st_file_attributes', 0) & stat.FILE_ATTRIBUTE_REPARSE_POINT):
        raise ValueError(f'Unexpected file type: {path.name}')
    return info.st_ino, info.st_size, info.st_mtime_ns


def _build(temp, script, region='JP', args=()):
    exe = Path(sys.executable).with_name('python.exe')
    cmd = [str(exe if exe.is_file() else sys.executable), '-X', 'utf8', '-B']
    # Windows' isolated runtime ignores the script directory in sys.path.
    # Builders import their siblings from the staged tree, never from the live copy.
    if sys.flags.isolated:
        bootstrap = ('import os,runpy,sys; sys.path.insert(0,os.path.dirname(sys.argv[1])); '
                     'sys.argv=sys.argv[1:]; runpy.run_path(sys.argv[0],run_name="__main__")')
        cmd.extend(['-c', bootstrap])
    cmd.append(str(temp / script))
    cmd.extend(args)
    try:
        result = subprocess.run(cmd, cwd=str(temp), capture_output=True, timeout=480,
                                env=dict(os.environ, HARBOR_REGION=region), creationflags=FLAGS)
    except subprocess.TimeoutExpired as error:
        raise RuntimeError(f'{script}: timeout (480s)') from error
    if result.returncode:
        lines = result.stderr.decode('utf8', 'replace').strip().splitlines()
        why = lines[-1][:170] if lines else f'exit {result.returncode}'
        raise RuntimeError(f'{script}: {why}')


def _validate_banners(folder, region='JP'):
    # New ships can appear in a pool before a local catalog update.
    data = json.loads((folder / 'banners.json').read_text(encoding='utf8'))
    pools = data.get('pools')
    if (data.get('region') != region or data.get('schema') != 1 or not isinstance(pools, list)
            or data.get('status') != ('verified' if pools else 'unknown')):
        raise ValueError('Invalid pool index')
    if len({p['id'] for p in pools}) != len(pools):
        raise ValueError('Duplicate pool')
    for pool in pools:
        start, end = (datetime.fromisoformat(pool[key]) for key in ('start', 'end'))
        if not start.tzinfo or not end.tzinfo or start >= end or pool.get('verified') is not True:
            raise ValueError('Invalid pool interval')
        ships = pool['ships']
        if (not ships or not isinstance(ships, list) or len({s['group'] for s in ships}) != len(ships)
                or not all(type(s['group']) is int and s['group'] > 0 and s.get('name') for s in ships)):
            raise ValueError('Invalid pool roster')


def _validate(folder, region='JP'):
    def require(test, name):
        if not test:
            raise ValueError('Static data validation failed: ' + name)

    def read(name, *fields):
        try:
            obj = json.loads((folder / (name + '.json')).read_text(encoding='utf8'))
        except (ValueError, OSError) as exc:
            raise ValueError(f'{name}.json: {exc}') from exc
        require(isinstance(obj, dict) and obj and all(
            isinstance(obj.get(k), dict) and obj[k] for k in fields), name)
        return obj

    db = read('dict', 'ships', 'equips', 'skills', 'spweapons')
    items = read('items')
    skills = read('skills_en')
    require(len(items) >= 1000 and len(skills) >= 1000, 'items / skills_en')
    cat = read('catalog', 'ships', 'templates', 'equips', 'spweapons', 'equip_base', 'spweapon_base')
    require(cat.get('region', 'JP') == region, 'catalog region')
    ships, templates, gear = cat['ships'], cat['templates'], cat['equips']
    require(len(ships) >= 800 and len(templates) >= 3500 and
            all(str(v['template_id']) in templates for v in ships.values()), 'catalog ships')
    require(templates.keys() <= db['ships'].keys(), 'dict ships')
    for key in ('equip', 'spweapon'):
        base = cat[key + '_base']
        require(base.keys() <= db[key + 's'].keys() and
                all(str(value) in cat[key + 's'] for value in base.values()), key + ' mapping')
    research = read('research', 'ships', 'projects')
    require(research.get('schema') == 1 and research.get('region') == region and
            research['ships'].keys() <= ships.keys() and all(str(v['blueprint_id']) in items
            and v['tasks'] for v in research['ships'].values()), 'research')
    sources = read('sources', 'ships', 'tables')
    require(sources['ships'].keys() == ships.keys() and all(
        row.get('region', 'JP') == region and row.get('tags') and set(row['boss_maps'] + row['mob_maps']) <= set(row['maps'])
        for row in sources['ships'].values()), 'sources')
    combat = read('combat', 'ships', 'retro', 'meta', 'metaMilestones', 'blueprints', 'equipment', 'augments')
    require(combat.get('schema') == 2 and combat.get('region') == region, 'combat schema 2')
    require(all(len(node) == 3 for node in combat['meta'].values()) and
            all(len(step) == 6 for chain in combat['blueprints'].values() for step in chain),
            'combat enhancement data')
    require(combat['equipment'].keys() == gear.keys() and
            combat['augments'].keys() == cat['spweapons'].keys() and
            combat['blueprints'].keys() == research['ships'].keys(), 'combat references')
    require(combat['ships'].keys() == templates.keys() and all(
        row['type'] == templates[tid]['type'] and row['group'] == db['ships'][tid]['group']
        and len(row['base']) == len(row['gain']) == 6
        for tid, row in combat['ships'].items()), 'combat ships')
    fuel = read('fuel', 'templates')
    surface = {k for k, v in templates.items() if v['type'] not in (8, 17, 22)}
    require(fuel.get('version') == 1 and fuel.get('region') == region and fuel.get('scope') == 'surface'
            and len(fuel['ratios']) >= 126 and fuel['templates'].keys() == surface
            and all(len(row) == 3 and row[2] == db['ships'][k]['group'] for k, row in fuel['templates'].items())
            and any(m['id'] == 1204 and m['boss'] and m['mob'] for m in fuel['stages']), 'fuel')
    # Wiki thumbnails are optional. The client falls back to a local glyph.
    lab = read('gear_lab', 'routes', 'blueprints')
    require(isinstance(lab.get('icons'), dict), 'gear_lab icons')
    require(lab.get('schema') == 1 and lab.get('region') == region
            and lab['routes'].keys() <= gear.keys() and lab['blueprints'].keys() <= gear.keys()
            and all(str(v['from']) in gear for group in lab['routes'].values() for v in group)
            and all(str(v['item']) in items for v in lab['blueprints'].values()), 'gear_lab')
    cats = read('cats', 'cats', 'talents', 'skills', 'levels', 'rates', 'formula')
    require(cats.get('version') == 1 and cats.get('region') == region
            and all(str(c['skill_id']) in cats['skills'] for c in cats['cats'].values()), 'cats')
    construction = read('construction', 'pools')
    require(construction.get('region', 'JP') == region, 'construction region')
    pools = construction['pools']
    require(all(pools[k]['coins'] > 0 and pools[k]['cubes'] > 0 and pools[k]['groups']
                and all(str(g) in ships for g in pools[k]['groups'])
                for k in ('light', 'heavy', 'special')), 'construction')
    events = read('event_rules', 'regions')
    require(events.get('version') == 1 and events.get('region', region) == region
            and isinstance(events['regions'].get(region), list), 'event_rules')
    _validate_banners(folder, region)


def _replace(src, dest):
    # A local HTTP reader or virus scanner can briefly hold a Windows handle.
    for wait in (0.05, 0.15, 0.4, None):
        try:
            os.replace(src, dest)
            return
        except PermissionError:
            if wait is None:
                raise
            time.sleep(wait)


def _publish(live, staged, backup, before):
    # Backup is completed before the first write. No live file is ever moved
    # out of the way, so readers see only a complete old or new JSON file.
    backup.mkdir()
    for name in before:
        if before[name] is not None:
            shutil.copy2(live / name, backup / name)
    if any(_stamp(live / name) != before[name] for name in before):
        raise RuntimeError('Static files changed during the build. Retry the update.')
    changed = []
    try:
        for name in before:
            _replace(staged / name, live / name)
            changed.append(name)
    except BaseException as exc:
        failed = []
        for name in reversed(changed):
            try:
                if before[name] is None:
                    (live / name).unlink(missing_ok=True)
                else:
                    _replace(backup / name, live / name)
            except OSError:
                failed.append(name)
        if failed:
            raise RecoveryNeeded(f'Restore from {backup}: {", ".join(failed)}') from exc
        raise


def _read(folder, name):
    return json.loads((folder / (name + '.json')).read_text(encoding='utf8'))


def _write(folder, name, value):
    (folder / (name + '.json')).write_text(
        json.dumps(value, ensure_ascii=False, separators=(',', ':')), encoding='utf8')


def _historical(live, staged, region):
    """Keep closed windows that disappear upstream. Never revive a removed future event."""
    try:
        old = _read(live, 'event_rules')
    except (FileNotFoundError, ValueError):
        return
    if not isinstance(old, dict) or old.get('region') != region:
        return
    current = _read(staged, 'event_rules')
    now = datetime.now(timezone.utc)
    def identity(row):
        return row['activity'], row['id'], row['start']
    seen = {identity(row) for row in current['regions'][region]}
    past = []
    for field in ('regions', 'archive'):
        previous = old.get(field)
        rows = previous.get(region) if isinstance(previous, dict) else None
        if not isinstance(rows, list):
            continue
        for row in rows:
            try:
                if identity(row) in seen or datetime.fromisoformat(row['end']) > now:
                    continue
                _validate_stage(row)
            except (KeyError, TypeError, ValueError, AttributeError):
                continue
            seen.add(identity(row))
            past.append(row)
    if past:
        current['archive'] = {region: sorted(past, key=lambda row: (row['start'], row['id']))}
    else:
        current.pop('archive', None)
    if past or 'archive' in old:
        _write(staged, 'event_rules', current)


def _validate_stage(stage):
    start, end = (datetime.fromisoformat(stage[k]) for k in ('start', 'end'))
    if not (start.tzinfo and end.tzinfo and end > start and stage['stage'] and stage['name']
            and all(type(stage[k]) is int and stage[k] > 0 for k in ('id','activity'))
            and all(type(stage[k]) is int and stage[k] >= 0 for k in ('entry','mobs'))
            and len(stage['caps']) == 3 and all(type(n) is int and n >= 0 for n in stage['caps'])
            and len(stage['limits']) == 12 and all(isinstance(row, list) for row in stage['limits'])
            and isinstance(stage['props'], list) and all(len(row) >= 3 for row in stage['props'])):
        raise ValueError('Invalid event stage')


def _validate_campaign(folder, region):
    data = _read(folder, 'campaign')
    rows = data.get('stages')
    if (data.get('version') != 1 or data.get('region') != region or not isinstance(rows, list)
            or not re.fullmatch('[0-9a-f]{40}', data.get('revision', ''))
            or not datetime.fromisoformat(data['checkedAt']).tzinfo):
        raise ValueError('Invalid regional campaign data')

    def natural(n):
        return type(n) is int and n >= 0

    seen = set()
    for row in rows:
        key, chapter, hard = row['id'], row['chapter'], row['hard']
        if (not natural(key) or key in seen or not natural(chapter) or type(hard) is not bool
                or not 1 <= chapter < 100 or key // 100 != chapter + (100 if hard else 0)
                or not 1 <= key % 100 <= 4 or row['stage'] != f'{chapter}-{key % 100}'
                or not row['name']):
            raise ValueError('Invalid campaign stage identity')
        seen.add(key)
        waves = row['bossWaves']
        if (not waves or not all(natural(n) for n in waves) or row['mobs'] != sum(waves)
                or row['bossCount'] != len(waves) or row['battles'] != sum(waves) + len(waves)
                or len(row['caps']) != 3 or not all(natural(n) for n in row['caps'])
                or not all(natural(row[k]) for k in ('entry', 'air', 'bestAir', 'unlockLevel', 'ammo'))):
            raise ValueError(f'Invalid campaign stage data: {key}')
        for side in ('mob', 'boss'):
            value, bounds = row[side + 'Level'], row[side + 'Levels']
            if value is None and bounds == []:
                continue
            if (len(bounds) != 2 or not all(natural(n) for n in bounds)
                    or not 0 < bounds[0] <= bounds[1] or bounds[1] != value):
                raise ValueError(f'Invalid campaign enemy level: {key}')
        if (row['fleets'] not in (1, 2) or row['submarines'] not in (0, 1)
                or row['support'] not in (0, 1) or bool(row['support']) != bool(row['supportTypes'])
                or row['supportKind'] not in (('carrier', 'submarine') if row['support'] else (None,))
                or len(row['limits']) != 12 or any(row['limits'][row['fleets'] * 6:])
                or any(not isinstance(slot, list) or not all(natural(n) and n > 0 for n in slot)
                       for slot in row['limits'])
                or not isinstance(row['props'], list)
                or any(len(prop) < 3 or not prop[0] or prop[1] not in (-2, -1, 0, 1, 2)
                       or not natural(prop[2]) for prop in row['props'])):
            raise ValueError(f'Invalid campaign fleet requirements: {key}')
    for offset, minimum in ((0, 16), (10000, 14)):
        last = max((row['chapter'] for row in rows if row['hard'] == bool(offset)), default=0)
        if last < minimum or any(offset + 100*c + i not in seen
                                 for c in range(1, last + 1) for i in range(1, 5)):
            raise ValueError('Incomplete campaign chapter list')


def _validate_events(folder, region, live=None):
    events, fuel = _read(folder, 'event_rules'), _read(folder, 'fuel')
    if (events.get('region') != region or events.get('version') != 1
            or fuel.get('region') != region or fuel.get('version') != 1 or fuel.get('scope') != 'surface'):
        raise ValueError('Incorrect regional stage data')
    rows = events['regions'].get(region)
    if not isinstance(rows, list) or len({row['id'] for row in rows}) != len(rows):
        raise ValueError('Invalid regional event rules')
    for row in rows:
        _validate_stage(row)
    stages = fuel['stages']
    indexed = {stage['id']: stage for stage in stages}
    if len(stages) != len(indexed) or any(100*c+i not in indexed for c in range(9,14) for i in range(1,5)):
        raise ValueError('Invalid stage list')
    for stage in stages:
        if any(type(stage[k]) is not int or stage[k] <= 0 for k in ('mob', 'boss', 'battles')):
            raise ValueError('Invalid clearing-mode cap')
    if live is None:
        return
    # A standalone stage refresh cannot replace ship attributes, ratios or templates.
    previous = _read(live, 'event_rules')
    old_fuel = _read(live, 'fuel')
    if (not events.get('stats', {}).get('ships') or events['stats'] != previous.get('stats')
            or any(not fuel.get(k) or fuel[k] != old_fuel.get(k) for k in ('templates', 'ratios'))):
        raise ValueError('Missing or changed panel data. Run a full update.')
    checked = datetime.fromisoformat(events['checkedAt'])
    if not checked.tzinfo or fuel.get('stagesCheckedAt') != events['checkedAt']:
        raise ValueError('Inconsistent event schedules')
    for row in rows:
        if min(row['caps'][:2]) <= 0 or datetime.fromisoformat(row['end']) <= checked:
            continue
        stage = indexed.get(row['id'])
        if (not stage or row['caps'][:2] != [stage['mob'], stage['boss']]
                or row['start'] != stage.get('start') or row['end'] != stage.get('end')
                or row['activity'] != stage.get('act_id') or row['entry'] != stage['entry']
                or row['mobs'] + 1 != stage['battles']):
            raise ValueError('Event stages and clearing-mode caps disagree')


def _plan(scope):
    if scope == 'banners':
        return (BANNER_JOB,), BANNER_SCRIPTS
    if scope == 'events':
        return (EVENT_JOB,), EVENT_SCRIPTS
    scripts = (REGION_SCRIPT,) + tuple(script for script, _ in JOBS)
    if scope == 'update':
        return JOBS, scripts
    if scope not in PARTS:
        raise ValueError('Unsupported update scope')
    jobs = []
    for script, outputs in JOBS:
        if outputs[0] in PARTS[scope]:
            jobs.append((PANEL_SCRIPT if outputs == ('event_rules',) else script, outputs))
    imports = (REGION_SCRIPT, 'data/build_event_rules.py', 'data/build_construction.py')
    return tuple(jobs), tuple(dict.fromkeys(imports + tuple(script for script, _ in jobs)))


def _merge(live, staged, scope):
    """Ship and gear builders share inputs. Publish only the selected sections."""
    for name, fields in PARTS[scope].items():
        if fields is None:
            continue
        old, new = _read(live, name), _read(staged, name)
        before, after = (old['stats'], new['stats']) if name == 'event_rules' else (old, new)
        for field in fields:
            before[field] = after[field]
        if name == 'catalog':
            old[scope + 'Updated'] = new['updated']
        _write(staged, name, old)


def info(region):
    """Local data dates only. A table's source date need not be today's date."""
    live = profiles.data_dir(region, ROOT)
    result = {'region': region}
    def local(name):
        try:
            if _stamp(live / (name + '.json')) is None:
                return {}
            data = _read(live, name)
            return data if isinstance(data, dict) else {}
        except (ValueError, OSError):
            return {}
    events, banners, catalog = local('event_rules'), local('banners'), local('catalog')
    for key, row in (('events', events), ('banners', banners)):
        result[key] = dict(date=row.get('checkedAt') or row.get('built'),
                           version=row.get('versionName') if key == 'events' else row.get('version'),
                           revision=row.get('revision'))
    for key in ('ships', 'equipment'):
        result[key] = dict(date=catalog.get(key + 'Updated') or catalog.get('updated'))
    return result


def check(region):
    """Opt-in metadata check. Never send player data, credentials or local file contents."""
    if region not in profiles.REGIONS:
        raise ValueError('Unsupported region')
    with _check_lock:
        last, cached = _checks.get(region, (0, None))
        if cached and time.monotonic() - last < 900:
            return cached
        url = 'https://api.github.com/repos/AzurLaneTools/AzurLaneLuaScripts/commits?path=' + region + '&per_page=1'
        request = Request(url, headers={'User-Agent': 'Harbor-local-update-check'})
        with urlopen(request, timeout=8) as response:
            commit = json.loads(response.read(128 * 1024))[0]
        match = re.search(rf'\[{region}\].*?->\s*([\d.]+)', commit['commit']['message'])
        if not match or not re.fullmatch('[0-9a-f]{40}', commit['sha']):
            raise ValueError('Unrecognized regional release')
        result = dict(region=region, version=match[1], revision=commit['sha'],
                      date=commit['commit']['committer']['date'])
        _checks[region] = time.monotonic(), result
        return result


def run(progress, *, banners_only=False, region='JP', scope='update'):
    """Refresh public files only. Report progress, raise on failure."""
    if banners_only:
        scope = 'banners'
    jobs, scripts = _plan(scope)
    filenames = tuple(key + '.json' for _, names in jobs for key in names)
    inputs = OUTPUTS if scope in PARTS else filenames
    if scope == 'equipment':
        inputs = tuple(name for name in inputs if name != 'campaign.json')
    live = profiles.data_dir(region, ROOT)
    live.mkdir(parents=True, exist_ok=True)
    if live.resolve(strict=True) != live:
        raise RuntimeError('Unexpected public data directory')
    temp = Path(tempfile.mkdtemp(prefix='.harbor-update-', dir=ROOT))
    preserve = False
    try:
        staged = temp / 'data'
        staged.mkdir()
        before = {name: _stamp(live / name) for name in inputs}
        # A ship refresh can create the new campaign index for an older install.
        missing = {name for name, value in before.items() if value is None}
        if scope in ('events', 'ships', 'equipment') and missing - {'campaign.json'}:
            raise ValueError('Missing local reference data. Run a full update first.')
        for script in scripts:
            if _stamp(ROOT / script) is None:
                raise FileNotFoundError(script)
            shutil.copy2(ROOT / script, temp / script)
        # Keep the builders' existing cache behavior for wiki data, artwork
        # indexes and English skill names, without exposing any other files.
        for name in inputs:
            if before[name] is not None:
                shutil.copy2(live / name, staged / name)
        for index, (script, names) in enumerate(jobs, 1):
            progress(f'{index}/{len(jobs)}  {Path(script).name}')
            outputs = {key: staged / (key + '.json') for key in names}
            previous = {key: _stamp(path) for key, path in outputs.items()}
            _build(temp, script, region)
            for key, path in outputs.items():
                now = _stamp(path)
                if now is None or (now == previous[key] and key != 'skills_en'):
                    raise RuntimeError(f'{script}: missing new {path.name}')
        progress('校验静态数据')
        if scope in ('events', 'update'):
            _historical(live, staged, region)
        if scope in PARTS:
            _merge(live, staged, scope)
        if scope == 'banners':
            _validate_banners(staged, region)
        elif scope == 'events':
            _validate_events(staged, region, live)
        else:
            _validate(staged, region)
            _validate_events(staged, region)
            if 'campaign.json' in filenames:
                _validate_campaign(staged, region)
        progress('保存静态数据')
        if any(_stamp(live / name) != before[name] for name in inputs):
            raise RuntimeError('Public files changed during the update. Retry.')
        _publish(live, staged, temp / 'original', {name: before[name] for name in filenames})
    except RecoveryNeeded:
        preserve = True
        raise
    finally:
        if not preserve:
            shutil.rmtree(temp, ignore_errors=True)
