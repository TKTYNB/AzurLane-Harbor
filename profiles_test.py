"""Offline profile and save isolation checks. All files are synthetic and disposable."""
from contextlib import nullcontext
import json
import os
from pathlib import Path
from types import SimpleNamespace
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import profiles
import sync
import sync_data


def snapshot(region='JP', stamp='2026-01-02T10:02:03', level=44, offset=0):
    data = {name:dict(region=region, capture_end_local=stamp) for name in profiles.CORE}
    data['extra']['player'] = dict(level=level)
    data['dock']['ships'] = [dict(id=offset+i, group=10000+i, npc=False) for i in range(1, 41)]
    return data


class Profiles(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.enterContext(patch.object(profiles, 'ROOT', self.root))
        self.old = self.root / 'account'

    def store(self, data, player=10):
        digest = profiles.identity(data['dock']['region'], player, 101)
        folder, metadata = profiles.destination(data, digest)
        sync._save(data, folder, metadata)
        return metadata['id']

    def test_login_fields_required(self):
        parts = {11003: [b'\x08\x01\xb0\x01\x02']}
        self.assertEqual(sync_data.account_key(parts, 'EN'), profiles.identity('EN', 1, 2))
        self.assertNotEqual(sync_data.account_key(parts, 'EN'), sync_data.account_key(parts, 'CN'))
        for values in ([], [b'\x08\x01'], [b'\xb0\x01\x02'], parts[11003] * 2, [b'\x08\x00\xb0\x01\x02']):
            with self.assertRaises(ValueError):
                sync_data.account_key({11003:values}, 'JP')
        self.assertEqual(list(self.root.iterdir()), [])

    def test_legacy_read_only(self):
        sync._save(snapshot(), self.old)
        before = {p.name:p.read_bytes() for p in self.old.iterdir()}
        self.assertEqual(profiles.context(), ('legacy-jp', 'JP', self.old))
        self.assertEqual(self.store(snapshot(level=45)), 'legacy-jp')
        self.assertEqual(profiles.context()[2], self.root / 'profiles' / 'legacy-jp')
        self.assertEqual(profiles.list_profiles()[0]['level'], 45)
        self.assertEqual(before, {p.name:p.read_bytes() for p in self.old.iterdir()})
        self.assertNotEqual(self.store(snapshot(level=46), 11), 'legacy-jp')
        self.assertEqual(self.store(snapshot(level=47, offset=99)), 'legacy-jp')
        self.assertEqual(len(profiles.list_profiles()), 2)
        self.assertNotIn('identity', profiles.list_profiles()[0])

    def test_legacy_ambiguous(self):
        sync._save(snapshot(), self.old)
        for i,other in enumerate((snapshot(level=43),snapshot(offset=9),snapshot('CN'),snapshot('EN'))):
            self.assertNotEqual(self.store(other, i+20), 'legacy-jp')
        self.assertEqual(profiles.context()[2], self.old)
        self.assertEqual(len(profiles.list_profiles()), 5)

    def test_region_and_player_isolation(self):
        self.assertEqual(profiles.context(), ('new-JP','JP',None))
        ids = {self.store(snapshot(region), player) for region in profiles.REGIONS for player in (1,2)}
        self.assertEqual(len(ids), 6)
        cn = self.store(snapshot('CN', level=50), 1)
        profiles.rename(cn, '测试港')
        self.assertEqual(self.store(snapshot('CN', level=52), 1),cn)
        rows = profiles.list_profiles()
        self.assertEqual(len(rows),6)
        self.assertEqual([r['id'] for r in rows if r['level']==52 or r['name']=='测试港'],[cn])
        self.assertFalse(self.old.exists())
        for key in ('new-EN', 'new-JP', 'new-CN'):
            self.assertIsNone(profiles.context(key)[2])

    def test_fail_closed(self):
        for key in ('../account', 'jp-../../../x', 'new-RU', 'new-En', 'en-' + 'a'*20):
            with self.assertRaises(ValueError):
                profiles.context(key)
        data = snapshot()
        data['extra']['region'] = 'CN'
        with self.assertRaises(ValueError):
            self.store(data)
        key = self.store(snapshot())
        for name in ('', ' ', 'abc\n', 'a'*41, True):
            with self.assertRaises(ValueError):
                profiles.rename(key, name)
        path = profiles.context(key)[2]
        (path/'profile.json').write_text('{}')
        with self.assertRaises(ValueError):
            self.store(snapshot())
        self.assertEqual(profiles.list_profiles(), [])

    def test_synthetic_save_path(self):
        # Replace every device interaction and the login with local fakes.
        folder = profiles.data_dir('CN')
        folder.mkdir(parents=True)
        catalog = dict(region='CN', ships={str(10000+i):{} for i in range(1,41)})
        (folder / 'catalog.json').write_text(json.dumps(catalog))
        (folder / 'dict.json').write_text(json.dumps(catalog))
        device = SimpleNamespace(region='CN', connection=nullcontext)
        parts = {11003: [bytes([8,1,176,1,2])]}
        self.enterContext(patch.object(sync_data, 'ROOT',self.root))
        self.enterContext(patch.dict(os.environ,HARBOR_TEST=''))
        self.enterContext(patch.object(sync, 'resolve',return_value=device))
        self.enterContext(patch.object(sync, '_capture',return_value=b'fake'))
        self.enterContext(patch.object(sync, 'packets',return_value=parts))
        decode = self.enterContext(patch.object(sync,'decode_parts',return_value=snapshot('CN')))
        job = sync.sync(lambda message:None,'synthetic-target')
        self.assertEqual(decode.call_args.args[-1],'CN')
        self.assertEqual(job['region'],'CN')
        self.assertEqual(profiles.context(job['profile'])[1],'CN')
        parts.clear()
        with self.assertRaises(RuntimeError):
            sync.sync(lambda message:None,'synthetic-target')
        self.assertEqual(len(profiles.list_profiles()),1)
        self.assertFalse(self.old.exists())

    def test_metadata_failure_rolls_back_core(self):
        key = self.store(snapshot('EN'))
        path = profiles.context(key)[2]
        before = {p.name:p.read_bytes() for p in path.iterdir()}
        original = Path.replace
        def fail_profile(p, dst):
            if p.name == 'profile.json':
                raise PermissionError('locked')
            return original(p, dst)
        with patch.object(Path, 'replace', fail_profile), self.assertRaises(PermissionError):
            self.store(snapshot('EN', level=88))
        self.assertEqual(before, {p.name:p.read_bytes() for p in path.iterdir()})


if __name__ == '__main__':
    unittest.main()
