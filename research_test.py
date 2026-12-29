"""Offline R&D tests. Run with python -B research_test.py.

For a full replay, set HARBOR_RESEARCH_SAMPLE to an existing JP downstream
sample that matches the currently exported account files. No device calls.
"""
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import research
import sync
import sync_data


CONFIG = json.loads(research.CONFIG.read_text(encoding='utf8'))
SAMPLE = os.getenv('HARBOR_RESEARCH_SAMPLE')


def read(name):
    return json.loads((sync.ACCOUNT / (name + '.json')).read_text(encoding='utf8'))


class DormTest(unittest.TestCase):
    # SC_19001 embeds SHIPINFO_IN_DORM rows. Synthetic values fit one byte.
    stamp = '1970-01-01T00:03:40+00:00'
    by_id = {i: dict(template_id=i + 10, npc=i == 4) for i in range(1, 5)}

    def dorm(self, members=(), floors=2, capacity=2):
        data = bytes([56, floors, 64, capacity])
        for ship_id, floor, template in members:
            data += bytes([42, 6, 8, ship_id, 16, floor, 40, template])
        return data

    def test_floor_and_tick(self):
        # Previous tick 100, login 200, capture 220. Next tick is at 460.
        parts = {19001: [self.dorm([(2, 2, 12), (1, 1, 11)])],
                 12031: [b'\x08\x64'], 11002: [b'\x08\xc8\x01']}
        self.assertEqual(sync_data.dorm_data(parts, self.by_id, self.stamp),
                         dict(floors=2, capacity=2, ships=[dict(id=2, floor=2), dict(id=1, floor=1)],
                              next_tick_seconds=240))
        for stamp in ('bad', '1970-01-01T00:03:10+00:00', '1970-01-01T00:07:40+00:00'):
            self.assertIsNone(sync_data.dorm_data(parts, self.by_id, stamp)['next_tick_seconds'])
        for bad in ({12031: []}, {11002: []}, {11002: [b'\x08']}, {12031: [b'\x08\xd2\x01']}):
            self.assertIsNone(sync_data.dorm_data(parts | bad, self.by_id, self.stamp)['next_tick_seconds'])

    def test_empty_and_unverified_dorms(self):
        empty = self.dorm(floors=1)
        self.assertEqual(sync_data.dorm_data({19001: [empty]}, self.by_id, self.stamp),
                         dict(floors=1, capacity=2, ships=[], next_tick_seconds=None))
        invalid = [
            self.dorm(floors=3), self.dorm(capacity=1), self.dorm(capacity=7),
            self.dorm([(1, 2, 11)], floors=1), self.dorm([(1, 1, 12)]),
            self.dorm([(1, 1, 11), (1, 2, 11)]),
            self.dorm([(1, 1, 11), (2, 1, 12), (3, 1, 13)]),
            self.dorm([(4, 1, 14)]), self.dorm([(5, 1, 15)]), empty + b'\x2a\x01\x08'
        ]
        for rows in ([], [empty, empty], *([row] for row in invalid)):
            self.assertIsNone(sync_data.dorm_data({19001: rows}, self.by_id, self.stamp))


class ResearchTest(unittest.TestCase):
    def test_public_tables(self):
        self.assertGreaterEqual(len(CONFIG['ships']), 47)
        for ship in CONFIG['ships'].values():
            self.assertIn(ship['max_level'], (30, 35))
            self.assertEqual(len(ship['tasks']), 8)
            for task in ship['tasks']:
                for lang in ('cn', 'jp', 'en'):
                    self.assertTrue(task[lang])
                    self.assertTrue(task['desc'][lang])
                if task['subtype'] == 1041:
                    self.assertTrue(task['pairs'])
                    self.assertEqual(sorted({n for n, t in task['pairs']}), task['nations'])
                    self.assertEqual(sorted({t for n, t in task['pairs']}), task['types'])
        # Same French vanguard requirement for both phases of Orage.
        tasks = CONFIG['ships']['89905']['tasks']
        self.assertEqual(tasks[0]['nations'], [8, 9])
        self.assertEqual(tasks[0]['types'], [1, 2, 3, 18, 19, 20])
        self.assertEqual(tasks[3]['open_need'], [tasks[0]['id']])

    def test_blueprint_math(self):
        def calc(group, level, exp, stock):
            info = {2: [12], 4: [level], 5: [exp]}
            cfg = CONFIG['ships'][str(group)]
            return research.ship_status(cfg, info, {}, {cfg['blueprint_id']: stock},
                                        {12: {'group': group}}, 0)
        pr = calc(29901, 0, 0, 400)
        self.assertEqual((pr['need_dev'], pr['need_fate']), (343, 165))
        self.assertEqual((pr['gap_dev'], pr['gap_fate'], pr['gap_total']), (0, 108, 108))
        dr = calc(49902, 30, 90, 1)
        self.assertEqual((dr['need_dev'], dr['need_fate'], dr['gap_total']), (0, 206, 205))
        self.assertEqual(dr['next_exp'], 200)
        self.assertEqual(calc(49902, 35, 0, 999)['gap_total'], 0)
        self.assertIsNone(calc(49902, 35, 0, 999)['next_exp'])
        self.assertEqual(calc(19904, 22, 200, 1)['gap_dev'], 248)
        with self.assertRaises(ValueError):
            calc(49902, 31, 99999, 0)

    def test_task_receipts(self):
        task = {'id': 3, 'target': 10}
        row = {2: [0], 3: [9], 4: [0]}
        self.assertIsNone(research.task_status(task, {}, 'locked')['progress'])
        self.assertEqual(research.task_status(task, {3: row})['status'], 'in_progress')
        row[2] = [10]
        self.assertEqual(research.task_status(task, {3: row})['status'], 'ready')
        row[4] = [20]
        self.assertEqual(research.task_status(task, {3: row})['status'], 'claimed')

    def test_no_stale_snapshot(self):
        result = {'dock': {'capture_end_local': 'now'}, 'warehouse': {}, 'extra': {},
                  'research': {'available': True, 'capture_end_local': 'old'}}
        with tempfile.TemporaryDirectory() as folder:
            root = Path(folder)
            sync._save(result, root)
            item = json.loads((root / 'research.json').read_text(encoding='utf8'))
            self.assertFalse(item['available'])
            self.assertEqual(item['capture_end_local'], 'now')
            result['dock']['capture_end_local'] = 'new'
            result['research'] = {'capture_end_local': 'new', 'invalid': object()}
            sync._save(result, root)
            self.assertFalse((root / 'research.json').exists())
            self.assertEqual(json.loads((root / 'dock.json').read_text()), result['dock'])

    def test_optional_commander_packet(self):
        dock = read('dock')
        with self.assertRaises(ValueError):
            sync_data.commander_data({})
        extra = read('extra')
        if extra.get('commanders') is None:
            self.skipTest('Snapshot predates optional Meowfficers')
        self.assertEqual(extra['capture_end_local'], dock['capture_end_local'])
        known = {row['id'] for row in extra['commanders']}
        self.assertEqual(len(known), len(extra['commanders']))
        for fleet in extra['fleets']:
            positions = fleet['commanders']
            self.assertLessEqual(len(positions), 2)
            self.assertTrue(all(row['id'] in known and row['pos'] in (1, 2) for row in positions))

    @unittest.skipUnless(SAMPLE, 'No matching offline sample requested')
    def test_replay_and_missing_research(self):
        if not Path(SAMPLE).is_file():
            self.skipTest('HARBOR_RESEARCH_SAMPLE file not found')
        raw = Path(SAMPLE).read_bytes()
        stamp = read('dock')['capture_end_local']
        db = sync_data.database()
        result = sync_data.decode(raw, stamp, db)
        self.assertTrue(result['research']['available'])
        # JSON normalizes integer dictionary keys to strings.
        for name, output in result.items():
            expected = read(name)
            if name == 'extra' and 'dorm' not in expected:
                # Compare all pre-existing fields when replaying a pre-dorm snapshot.
                output = dict(output)
                del output['dorm']
                output['references'] = [url for url in output['references'] if url != sync_data.PROTO + 'p19_pb.lua']
            self.assertEqual(json.loads(json.dumps(output)), expected)
        parts = sync_data.packets(raw)
        if 19001 in parts:
            dorm = result['extra']['dorm']
            self.assertIsNotNone(dorm)
            ids = [ship['id'] for ship in dorm['ships']]
            self.assertEqual(len(ids), len(set(ids)))
            self.assertLessEqual(len(ids), dorm['floors'] * dorm['capacity'])
            del parts[19001]
            self.assertIsNone(sync_data.extra_data(parts, result['dock'], db)['dorm'])
        no_cats = sync_data.packets(raw)
        no_cats.pop(25001, None)
        with patch.object(sync_data, 'packets', return_value=no_cats):
            missing = sync_data.decode(raw, stamp, db)['extra']
            self.assertIsNone(missing['commanders'])
            self.assertTrue(all('commanders' not in f for f in missing['fleets']))
        for code in [63100, 20001, 63000]:
            parts = sync_data.packets(raw)
            del parts[code]
            with patch.object(sync_data, 'packets', return_value=parts):
                failed = sync_data.decode(raw, stamp, db)
            self.assertFalse(failed['research']['available'])
            self.assertNotIn('ships', failed['research'])
            for name in ('dock', 'warehouse', 'extra'):
                self.assertEqual(failed[name], result[name])


if __name__ == '__main__':
    unittest.main()
