"""Scoped public data updates in a temporary tree. Never contact a live service."""
from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
from pathlib import Path
import shutil
import tempfile
import unittest
from unittest.mock import patch

import profiles
import update_static as update


def fixtures(region):
    """Small text-only public-table fixtures for the real schedule and cap parsers."""
    now = datetime.now(timezone.utc)
    def stamp(day):
        return '{{%d,%d,%d},{0,0,0}}' % (day.year,day.month,day.day)
    activity = (
        '\tpg.base.activity_template[58765] = {\n\t\tid = 58765,\n\t\ttype = 12,\n'
        '\t\tconfig_data = {\n\t\t\t9999901\n\t\t},\n\t\ttime = {\n\t\t\t"timer",\n\t\t\t'
        + stamp(now-timedelta(days=2)) + ',\n\t\t\t' + stamp(now+timedelta(days=5))
        + '\n\t\t}\n\t}\n')
    def chapter(key, label, event):
        return (f'_G.pg.base.chapter_template[{key}] = {{\n\tid = {key},\n\tname = "Test",\n'
                f'\tchapter_name = "{label}",\n\tact_id = {event},\n\tgroup_num = 2,\n'
                '\toil = 10,\n\tboss_refresh = 6,\n\tlimitation = {},\n\tproperty_limitation = {},\n'
                '\tuse_oil_limit = {\n\t\t34,\n\t\t47,\n\t\t16\n\t}\n}\n')
    chapters = ''.join(chapter(100*c+i, f'{c}-{i}',0) for c in range(9,14) for i in range(1,5))
    revision = 'a' * 40
    commit = {'sha': revision, 'commit': {'message': f'[{region}] 1.1 -> 1.2',
                                         'committer': {'date': now.isoformat()}}}
    base = f'https://fixtures/{revision}/{region}/'
    return {
        'https://api.github.com/repos/AzurLaneTools/AzurLaneLuaScripts/commits?path='
        + region + '&per_page=1': json.dumps([commit]),
        base+'sharecfg/activity_template.lua': activity,
        base+'sharecfgdata/chapter_template.lua': chapters+chapter(9999901,'D3',58765),
        base+'model/const/shiptype.lua': ('slot0.BB = 5\nslot0.CV = 7\nslot0.BundleList = {\n'
                                       '\tzhan = {slot0.BB},\n\thang = {slot0.CV}\n}\n'),
    }


class Scopes(unittest.TestCase):
    def setUp(self):
        self.base = update.ROOT
        self.root = Path(self.enterContext(tempfile.TemporaryDirectory())).resolve()
        self.live = self.root / 'data'
        self.live.mkdir()
        self.enterContext(patch.object(update,'ROOT',self.root))
        self.enterContext(patch.object(profiles,'ROOT',self.root))
        for script in (*update.EVENT_SCRIPTS,update.PANEL_SCRIPT,*(item[0] for item in update.JOBS)):
            shutil.copyfile(self.base / script, self.root / script)
        self.notes = []

    def install(self, region='JP', names=update.OUTPUTS):
        dest = profiles.data_dir(region)
        dest.mkdir(parents=True, exist_ok=True)
        for name in names:
            shutil.copyfile(profiles.data_dir(region, self.base) / name, dest / name)
        return dest

    def test_real_event_builder_uses_only_three_pinned_files(self):
        for region in profiles.REGIONS:
            names = ('event_rules.json', 'fuel.json')
            source = profiles.data_dir(region, self.base)
            missing = [name for name in names if not (source / name).is_file()]
            if region != 'JP' and missing:
                print(f'SKIP {region} event update (missing {", ".join(missing)}).')
                continue
            dest = self.install(region, names)
            before = update._read(dest,'event_rules')
            before['regions'][region] = [dict(id=12345,activity=1000,stage='A1',name='Old',entry=10,
                                      mobs=4,caps=[0,0,0],props=[],limits=[[] for _ in range(12)],
                                      start='2019-01-01T00:00:00+08:00',end='2019-01-05T00:00:00+08:00')]
            before.pop('archive', None)
            update._write(dest,'event_rules',before)
            fuel = update._read(dest,'fuel')
            # Substitute only the transport. Any unplanned request raises KeyError.
            (self.live/'build_catalog.py').write_text(
                'from pathlib import Path\nHERE=Path(__file__).parent\nPUBLIC="https://fixtures/main/"\n'
                'assert not (HERE/"catalog.json").exists() and not (HERE.parent/"account").exists()\n'
                f'responses={fixtures(region)!r}\n'
                'def get(url):return responses[url]\n', encoding='utf8')
            update.run(self.notes.append,region=region,scope='events')
            result = update._read(dest,'event_rules')
            after = update._read(dest,'fuel')
            self.assertEqual(result['archive'][region][0]['id'],12345)
            self.assertEqual(result['regions'][region][0]['caps'],[34,47,16])
            self.assertEqual(result['stats'],before['stats'])
            self.assertEqual(result['versionName'],'1.2')
            self.assertEqual(result['checkedAt'],after['stagesCheckedAt'])
            self.assertEqual(after['templates'],fuel['templates'])
            self.assertEqual(after['ratios'],fuel['ratios'])
            self.assertEqual(after['stages'][0]['id'],9999901)
            self.assertEqual({p.name for p in dest.glob('*.json')},{'fuel.json','event_rules.json'})

    def test_bad_caps_abort_both_files(self):
        self.install()
        before = {name:(self.live/name).read_bytes() for name in update.OUTPUTS}
        def broken(temp, script, region):
            folder = temp/'data'
            self.assertEqual({p.name for p in folder.glob('*.json')},{'event_rules.json','fuel.json'})
            for name in ('fuel','event_rules'):
                data = update._read(folder,name)
                if name=='fuel':
                    data['stages'][0]['boss'] = 0
                data['fixture'] = True
                update._write(folder,name,data)
        with patch.object(update,'_build',broken),self.assertRaises(ValueError):
            update.run(self.notes.append,scope='events')
        self.assertTrue(all((self.live/k).read_bytes()==v for k,v in before.items()))

    def test_scoped_catalog_preserves_other_sections(self):
        for scope in ('ships','equipment'):
            self.install()
            before = {name:(self.live/name).read_bytes() for name in update.OUTPUTS}
            jobs = dict(update._plan(scope)[0])
            def mock_builder(temp,script,region):
                for name in jobs[script]:
                    path=temp/'data'/(name+'.json')
                    if name in ('catalog','event_rules'):
                        data = json.loads(path.read_bytes())
                        if name=='catalog':
                            for field in ('ships','equips'):
                                next(iter(data[field].values()))['fixture'] = True
                            data['updated'] = '2030-01-01T00:00:00Z'
                        else:
                            data['stats']['ships']['test'] = []
                            data['stats']['equipment']['test'] = {}
                            data['regions'][region] = []
                        update._write(temp/'data',name,data)
                    else:
                        path.write_bytes(path.read_bytes()+b'\n')
            with patch.object(update,'_build',mock_builder):
                update.run(self.notes.append,scope=scope)
            catalog = update._read(self.live,'catalog')
            events = update._read(self.live,'event_rules')
            self.assertEqual(events['regions'],json.loads(before['event_rules.json'])['regions'])
            for key, section in [('ships','ships'),('equipment','equips')]:
                self.assertEqual('fixture' in next(iter(catalog[section].values())),scope==key)
                self.assertEqual('test' in events['stats'][key],scope==key)
            for name in ('cats.json','banners.json','sources.json' if scope=='equipment' else 'gear_lab.json'):
                self.assertTrue((self.live/name).read_bytes()==before[name])
            self.assertEqual(update.info('JP')[scope]['date'],'2030-01-01T00:00:00Z')

    def test_check_is_region_scoped_cached_and_read_only(self):
        def mock_url(request,timeout):
            data = fixtures('EN')[request.full_url]
            return BytesIO(data.encode())
        with patch.object(update,'_checks',{}),patch.object(update,'urlopen',side_effect=mock_url) as remote:
            for _ in range(2):
                self.assertEqual(update.check('EN')['version'],'1.2')
            remote.assert_called_once()
            with self.assertRaises(ValueError):
                update.check('../CN')
        self.assertEqual(list(self.live.rglob('*.json')),[])

    def test_unknown_scopes_or_incomplete_data_do_not_build(self):
        with patch.object(update,'_build') as builder:
            for scope in ('../events','equipment','events','ships'):
                with self.assertRaises(ValueError):
                    update.run(self.notes.append,scope=scope)
            builder.assert_not_called()


if __name__ == '__main__':
    unittest.main()
