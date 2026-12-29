"""Offline main campaign checks. Local API and updater use disposable roots."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

import profiles
import server_test
import update_static as update
import updates_test

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT / 'data'))
try:
    import build_campaign as campaign
finally:
    sys.path.pop(0)


def campaign_regions():
    for region in profiles.REGIONS:
        source = profiles.data_dir(region, ROOT) / 'campaign.json'
        if region != 'JP' and not source.is_file():
            print(f'SKIP {region} campaign data (campaign.json not built).')
            continue
        yield region


class Campaign(unittest.TestCase):
    def test_regional_files(self):
        titles = set()
        regions = list(campaign_regions())
        for region in regions:
            folder = profiles.data_dir(region, ROOT)
            update._validate_campaign(folder, region)
            data = update._read(folder, 'campaign')
            for url in data['sources'].values():
                self.assertIn(f"/{data['revision']}/{region}/", url)
            stages = {stage['id']: stage for stage in data['stages']}
            titles.add(stages[101]['name'])
            for key in (101, 10101):
                self.assertEqual(stages[key]['fleets'], 1)
                self.assertFalse(any(stages[key]['limits'][6:]))
            self.assertEqual(stages[10101]['limits'][:4], [[6], [], [], [1, 20]])
            self.assertEqual(stages[10104]['mobLevels'], [28, 29])
            self.assertEqual(stages[1304]['caps'], [46, 60, 18])
            self.assertEqual(stages[11304]['caps'], [0, 63, 0])
            self.assertEqual(stages[11304]['props'],
                             [['level', 1, 118], ['dodge', 1, 1250], ['antiaircraft', 1, 4500]])
            self.assertEqual(stages[1503]['bossWaves'], [3, 2])
            self.assertEqual(stages[1504]['bossWaves'], [3, 2, 1])
            self.assertEqual(stages[1504]['battles'], 9)
            self.assertEqual(stages[1504]['supportKind'], 'carrier')
            self.assertEqual(stages[1601]['supportKind'], 'submarine')
            self.assertEqual(stages[1601]['submarines'], 1)
            self.assertTrue(stages[1604]['fog'])
            self.assertEqual(stages[1604]['bossLevel'], 132)
            self.assertEqual(stages[1604]['air'], 4200)
            self.assertEqual(stages[1604]['bestAir'], 5460)
        self.assertEqual(len(titles), len(regions))

    def test_event_supply_and_invalid_maps(self):
        body = ('\n\ttype = 1,\n\tact_id = 0,\n\tmap = 1,\n\tid = 101,'
                '\n\tchapter_name = "1–1",\n\tname = "fixture",')
        self.assertEqual(campaign.main_stage(101, body)['stage'], '1-1')
        self.assertIsNone(campaign.main_stage(101, body.replace('act_id = 0', 'act_id = 123')))
        self.assertIsNone(campaign.main_stage(20001, body.replace('map = 1', 'map = 70000')))
        with self.assertRaises(ValueError):
            campaign.main_stage(102, body)

    def test_multistage_and_unknown_enemies(self):
        body = ('\n\texpedition_id_weight_list = {\n\t\t{\n\t\t\t4,\n\t\t\t8\n\t\t},'
                '\n\t\t{\n\t\t\t5,\n\t\t\t0\n\t\t}\n\t},\n\tboss_refresh = 7,\n\tboss_expedition_id = {}')
        raw = ('\tpg.base.chapter_model_multistageboss[1503] = {\n\t\tboss_refresh = {'
               '\n\t\t\t3,\n\t\t\t2\n\t\t},\n\t\tboss_expedition_id = {\n\t\t\t7,\n\t\t\t8\n\t\t}\n\t}')
        multi = dict(campaign.records(raw, 'chapter_model_multistageboss'))
        row = campaign.battles(1503, body, {4: 127, 5: 150, 7: 129}, multi)
        self.assertEqual((row['mobs'], row['bossCount'], row['battles']), (5, 2, 7))
        self.assertEqual(row['mobLevels'], [127, 127])
        self.assertIsNone(row['bossLevel'])
        self.assertEqual(row['bossLevels'], [])
        with self.assertRaises(ValueError):
            campaign.battles(1503, body, {}, {})

    def test_api_uses_selected_region(self):
        api = server_test.LocalAPI()
        self.addCleanup(api.doCleanups)
        api.setUp()
        for region in profiles.REGIONS:
            key = 'new-' + region
            self.assertEqual(api.request('GET', 'campaign', key=key)[0], 404)
            folder = profiles.data_dir(region)
            folder.mkdir(parents=True, exist_ok=True)
            source = profiles.data_dir(region, ROOT)
            if region != 'JP' and not (source / 'campaign.json').is_file():
                print(f'SKIP {region} campaign API with data (campaign.json not built).')
                continue
            model = update._read(source, 'campaign')
            update._write(folder, 'campaign', model)
            self.assertEqual(api.request('GET', 'campaign', key=key), (200, model))

    def test_campaign_update_boundaries(self):
        for scope in ('update', 'ships', 'events', 'banners', 'equipment'):
            jobs, scripts = update._plan(scope)
            included = scope in ('update', 'ships')
            self.assertEqual('data/build_campaign.py' in scripts, included)
            self.assertEqual(('data/build_campaign.py', ('campaign',)) in jobs, included)
            if included:
                for dep in ('region', 'catalog', 'combat', 'construction', 'event_rules'):
                    self.assertIn('data/build_' + dep + '.py', scripts)

    def test_create_index_and_reject_incomplete_replacement(self):
        case = updates_test.Scopes()
        self.addCleanup(case.doCleanups)
        case.setUp()
        case.install(names=[name for name in update.OUTPUTS if name != 'campaign.json'])
        jobs = dict(update._plan('ships')[0])
        data = update._read(ROOT / 'data', 'campaign')

        def build(temp, script, region):
            for name in jobs[script]:
                if name == 'campaign':
                    update._write(temp / 'data', name, data)
                else:
                    path = temp / 'data' / (name + '.json')
                    path.write_bytes(path.read_bytes() + b'\n')

        with patch.object(update, '_build', build):
            update.run(case.notes.append, scope='ships')
            self.assertEqual(update._read(case.live, 'campaign'), data)
            original = {k: (case.live / k).read_bytes() for k in update.OUTPUTS}
            data['stages'].pop(0)
            with self.assertRaisesRegex(ValueError, 'Incomplete campaign'):
                update.run(case.notes.append, scope='ships')
            self.assertTrue(all((case.live / k).read_bytes() == original[k] for k in update.OUTPUTS))


if __name__ == '__main__':
    unittest.main()
