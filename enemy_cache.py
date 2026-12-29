"""Fetch public enemy samples on demand, isolated by region, revision and stage."""
import json
import re
from pathlib import Path
from tempfile import TemporaryDirectory
import shutil

import profiles
from update_static import ROOT, _build, _stamp

SCRIPTS = ('build_region', 'build_catalog', 'build_combat', 'build_event_rules',
           'build_construction', 'build_campaign', 'build_enemy_weapons', 'build_enemies')


def campaign(region, stage_id):
    folder = profiles.data_dir(region, ROOT)
    config = json.loads((folder / 'campaign.json').read_text('utf8'))
    if (config.get('region') != region or type(stage_id) is not int
            or not re.fullmatch('[0-9a-f]{40}', config.get('revision', ''))
            or not any(row['id'] == stage_id for row in config['stages'])):
        raise ValueError('Update the current regional campaign data first.')
    return folder, config


def validate(data, config, stage_id):
    stage = data.get('stages', {}).get(str(stage_id))
    if (data.get('version') != 1 or data.get('region') != config['region']
            or data.get('revision') != config['revision'] or not isinstance(stage, dict)
            or stage.get('id') != stage_id or not isinstance(data.get('weapons'), dict)
            or not all(isinstance(stage.get(k), list) for k in ('mob','boss'))
            or not (stage['mob'] or stage['boss'])):
        raise ValueError('No matching enemy samples for this stage.')
    return data


def read_stage(region, stage_id):
    folder, config = campaign(region, stage_id)
    path = folder / f'enemies_{stage_id}.json'
    if _stamp(path) is None:
        return {}
    return validate(json.loads(path.read_text('utf8')), config, stage_id)


def refresh(region, stage_id, progress):
    folder, config = campaign(region, stage_id)
    if folder.resolve() != folder:
        raise ValueError('Unexpected regional directory')
    revision = config['revision']
    cache = ROOT / 'build' / 'enemy-samples'
    cache.mkdir(parents=True, exist_ok=True)
    if cache.resolve() != cache:
        raise ValueError('Unexpected cache directory')
    output = folder / f'enemies_{stage_id}.json'
    before = _stamp(output)
    with TemporaryDirectory(prefix='.harbor-enemies-', dir=ROOT) as temp:
        staged = Path(temp) / 'data'
        staged.mkdir()
        for script in SCRIPTS:
            shutil.copy2(ROOT / 'data' / (script + '.py'), staged)
        progress(f'{region} · {stage_id} · {revision[:8]}')
        args = ['--stage',str(stage_id),'--revision',revision,'--cache-dir',str(cache),
                '--version-name',config.get('versionName') or revision[:12]]
        _build(Path(temp), 'data/build_enemies.py', region, args)
        path = staged / 'enemies.json'
        validate(json.loads(path.read_text('utf8')),config,stage_id)
        if _stamp(output) != before or campaign(region, stage_id)[1]['revision'] != revision:
            raise RuntimeError('Campaign data changed during update. Please retry.')
        path.replace(output)
