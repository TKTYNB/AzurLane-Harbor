"""Offline tests. Every write is within a disposable mock Harbor installation."""
from pathlib import Path
import json
import shutil
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import update_static as update


# The mock builders only add valid trailing whitespace. Run real subprocesses
# for the success path so cwd, launch flags and relative imports are exercised.
MOCK = """
from pathlib import Path
import json, os
assert os.environ['HARBOR_REGION'] == 'JP'
root = Path.cwd()
assert (root/'data'/'build_region.py').is_file()
assert root in Path(__file__).resolve().parents
assert (root/'research_build.py').is_file()
assert (root/'data'/'build_catalog.py').is_file()
assert not (root/'data'/'economy.json').exists()
assert not (root/'account').exists()
for key in {outputs!r}:
    path = root/'data'/(key+'.json')
    tmp = path.with_suffix('.pending')
    tmp.write_bytes(path.read_bytes()+b'\\n')
    tmp.replace(path)
"""


class StaticUpdates(unittest.TestCase):
    def setUp(self):
        sandbox = TemporaryDirectory()
        self.addCleanup(sandbox.cleanup)
        self.root = Path(sandbox.name).resolve()
        self.data = self.root / 'data'
        self.data.mkdir()
        # The fixtures are bundled, public reference data only.
        for name in update.OUTPUTS:
            shutil.copyfile(update.ROOT / 'data' / name, self.data / name)
        self.preset = self.data / 'economy.json'
        self.preset.write_bytes(b'bundled test fixture')
        self.before = self.read_data()
        (self.root / update.REGION_SCRIPT).touch()
        for script, names in update.JOBS:
            (self.root / script).write_text(MOCK.format(outputs=names), encoding='utf8')
        switch = patch.object(update, 'ROOT', self.root)
        switch.start()
        self.addCleanup(switch.stop)
        self.log = []

    def read_data(self):
        return {name: (self.data / name).read_bytes() for name in update.OUTPUTS + ('economy.json',)}

    def check_unchanged(self):
        for name, data in self.read_data().items():
            self.assertTrue(self.before[name] == data, name)
        self.assertEqual(list(self.root.glob('.harbor-update-*')), [])

    def mock_build(self, temp, script, region='JP'):
        for key in dict(update.JOBS)[script]:
            if key == 'skills_en':  # test preserving the cached optional translation
                continue
            path = temp / 'data' / (key + '.json')
            path.write_bytes(self.before[path.name] + b'\n')

    def test_success_real_subprocess(self):
        update.run(self.log.append)
        self.assertEqual([line.split()[-1] for line in self.log[:len(update.JOBS)]],
                         [Path(script).name for script, _ in update.JOBS])
        for name in update.OUTPUTS:
            self.assertTrue((self.data / name).read_bytes() == self.before[name] + b'\n', name)
        self.assertEqual(self.preset.read_bytes(), self.before['economy.json'])
        self.assertEqual(list(self.root.glob('.harbor-update-*')), [])

    def test_first_install_without_optional_wiki_thumbnails(self):
        lab = update._read(self.data, 'gear_lab')
        update._write(self.data, 'gear_lab', dict(lab, icons={}))
        update._validate(self.data)
        update._write(self.data, 'gear_lab', dict(lab, icons=[]))
        with self.assertRaisesRegex(ValueError, 'gear_lab icons'):
            update._validate(self.data)

    def test_banners_only(self):
        def isolated(temp, script, region='JP'):
            self.assertEqual(script, 'data/build_banners.py')
            self.assertEqual({p.name for p in (temp / 'data').glob('*.json')}, {'banners.json'})
            self.assertFalse((temp / 'account').exists())
            self.assertTrue(all((temp / s).is_file() for s in update.BANNER_SCRIPTS))
            self.mock_build(temp, script)
        with patch.object(update, '_build', wraps=isolated) as build:
            update.run(self.log.append, banners_only=True)
        build.assert_called_once()
        for name, content in self.read_data().items():
            expected = self.before[name] + (b'\n' if name == 'banners.json' else b'')
            self.assertTrue(content == expected, name)

    def test_regional_banners_only(self):
        (self.root / update.BANNER_JOB[0]).write_text('''
import json, os
from pathlib import Path
root = Path.cwd()
assert (root/'data'/'build_region.py').exists()
assert not (root/'data'/'banners.json').exists()
out = dict(schema=1, region=os.environ['HARBOR_REGION'], pools=[], status='unknown')
(root/'data'/'banners.json').write_text(json.dumps(out))
''')
        update.run(self.log.append, banners_only=True, region='CN')
        banners = self.data / 'regions' / 'CN' / 'banners.json'
        self.assertEqual(json.loads(banners.read_text())['region'], 'CN')
        self.assertFalse((self.data / 'regions' / 'EN').exists())
        self.check_unchanged()
        with self.assertRaises(ValueError):
            update.run(self.log.append, banners_only=True, region='../JP')

    def test_invalid_banner_keeps_existing_catalog(self):
        def broken(temp, script, region='JP'):
            (temp / 'data' / 'banners.json').write_text('{}')
        with patch.object(update, '_build', broken), self.assertRaises(ValueError):
            update.run(self.log.append, banners_only=True)
        self.check_unchanged()

    def test_late_build_failure(self):
        def failure(temp, script, region='JP'):
            if script == 'data/build_construction.py':
                raise RuntimeError('mock download failed')
            self.mock_build(temp, script)
        with patch.object(update, '_build', failure), self.assertRaisesRegex(RuntimeError, 'download'):
            update.run(self.log.append)
        self.check_unchanged()

    def test_bad_schema_and_missing_output(self):
        for key, bad, expected in [('combat', b'{"schema":2', ValueError),
                                   ('combat', self.before['combat.json'].replace(b'"schema":2', b'"schema":1'), ValueError),
                                   ('research', None, RuntimeError)]:
            def invalid(temp, script, region='JP'):
                if key in dict(update.JOBS)[script]:
                    if bad is not None:
                        (temp/'data'/(key+'.json')).write_bytes(bad + b'\n')
                else:
                    self.mock_build(temp, script)
            with self.subTest(key=key), patch.object(update, '_build', invalid), self.assertRaises(expected):
                update.run(self.log.append)
            self.check_unchanged()

    def test_install_failure_rolls_everything_back(self):
        (self.data / 'fuel.json').unlink()
        restore = update._replace
        def fail(src, dest):
            if src.name == 'cats.json':
                raise PermissionError('locked')
            restore(src, dest)
        with patch.object(update, '_build', self.mock_build), patch.object(update, '_replace', fail), \
                self.assertRaisesRegex(PermissionError, 'locked'):
            update.run(self.log.append)
        self.assertFalse((self.data / 'fuel.json').exists())
        (self.data / 'fuel.json').write_bytes(self.before['fuel.json'])
        self.check_unchanged()

    def test_rollback_failure_retains_recovery_files(self):
        restore = update._replace
        def fail(src, dest):
            if src.name == 'cats.json' or (src.parent.name == 'original' and src.name == 'catalog.json'):
                raise PermissionError('locked')
            restore(src, dest)
        with patch.object(update, '_build', self.mock_build), patch.object(update, '_replace', fail), \
                self.assertRaisesRegex(update.RecoveryNeeded, 'catalog.json'):
            update.run(self.log.append)
        folder, = self.root.glob('.harbor-update-*')
        self.assertTrue((folder / 'original/catalog.json').read_bytes() == self.before['catalog.json'])
        self.assertTrue((self.data / 'research.json').read_bytes() == self.before['research.json'])
        self.assertTrue((self.data / 'dict.json').read_bytes() == self.before['dict.json'])

    def test_cached_skill_names(self):
        with patch.object(update, '_build', self.mock_build):
            update.run(self.log.append)
        self.assertTrue((self.data / 'skills_en.json').read_bytes() == self.before['skills_en.json'])
        self.assertTrue((self.data / 'items.json').read_bytes() == self.before['items.json'] + b'\n')


if __name__ == '__main__':
    unittest.main()
