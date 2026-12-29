"""Offline-only checks for the AzurPilot adapter, all in a synthetic installation."""
from concurrent.futures import ThreadPoolExecutor
import json
import os
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import threading
import unittest
from unittest.mock import patch

import pilot_bridge as bridge


CUBE = 'Research.Research.UseCube'
COIN = 'Research.Research.UseCoin'
FLEET = 'OpsiExplore.OpsiFleet.Fleet'
INITIAL = 'Fleet-4 > CallSubmarine > Fleet-2 > Fleet-3 > Fleet-1'
PRIVATE = 'not-for-the-ui'


def set_field(obj, key, value):
    task, group, arg = key.split('.')
    obj.setdefault(task, {}).setdefault(group, {})[arg] = value


def change(path, expected, value):
    return dict(path=path, expected=expected, value=value)


class PilotBridge(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.enterContext(patch.object(bridge, 'ROOT', self.root))
        self.folder = self.root / 'config'
        self.folder.mkdir()
        self.path = self.folder / '試験 1.json'
        self.args = self.root / 'module/config/argument/args.json'
        self.args.parent.mkdir(parents=True)
        self.schema = {}
        data = {'Alas': {'Emulator': {'PackageName':bridge.PACKAGES['JP'], 'Other':PRIVATE}}}
        for key in (*bridge.SWITCHES, *bridge.READ_ONLY):
            set_field(self.schema, key, {'value':False, 'type':'checkbox'})
            set_field(data, key, False)
        for key, options in bridge.CHOICES.items():
            set_field(self.schema, key, {'value':options[0], 'type':'select', 'option':options})
            set_field(data, key, options[0])
        presets = ['custom','series_8_blueprint_only','series_9_blueprint_ta152']
        set_field(self.schema, bridge.PRESET, {'value':presets[1], 'option':presets})
        set_field(data, bridge.PRESET, presets[1])
        set_field(self.schema, bridge.FILTER, {'value':INITIAL, 'type':'textarea'})
        set_field(data, bridge.FILTER, INITIAL)
        set_field(data, 'Research.Research.CustomFilter', PRIVATE)
        set_field(data, 'OpsiExplore.OpsiExplore.ExploreProgress', '已完成百分之12.50')
        set_field(data, 'OpsiCrossMonth.Scheduler.NextRun', '2026-05-31 22:50:00')
        set_field(data, 'OpsiExplore.OpsiExplore.MeowfficerCleanup', True)
        self.data = data
        self.write()

    def write(self):
        self.args.write_text(json.dumps(self.schema), encoding='utf8')
        self.path.write_text(json.dumps(self.data), encoding='utf8')

    def row(self):
        row, = bridge.snapshot('JP')['instances']
        return row

    def payload(self, *items):
        return dict(name=self.path.stem, revision=self.row()['revision'], changes=list(items))

    def test_installation_is_optional_and_never_guesses_between_matches(self):
        with TemporaryDirectory() as temp, patch.object(Path, 'home', return_value=Path(temp)), \
                patch.dict(os.environ, {'HARBOR_AZURPILOT_DIR': ''}):
            self.assertIsNone(bridge._installation())
            for n in (1, 2):
                folder = Path(temp) / 'Documents' / str(n) / 'plugins' / 'azurpilot'
                schema = folder / 'module/config/argument/args.json'
                schema.parent.mkdir(parents=True)
                schema.touch()
                self.assertEqual(bridge._installation(), folder if n == 1 else None)
            os.environ['HARBOR_AZURPILOT_DIR'] = str(folder)
            self.assertEqual(bridge._installation(), folder)
        with patch.object(bridge, 'ROOT', None):
            self.assertEqual(bridge.snapshot('JP'), {'instances': []})

    def test_summary_is_narrow_regional_and_read_only(self):
        before = self.path.read_bytes()
        for key in ('template','deploy','CON','backup','template.fpy','.hidden'):
            if key != 'CON':
                (self.folder / (key+'.json')).write_bytes(before)
        for code in ('CN','EN','auto','unknown'):
            self.data['Alas']['Emulator']['PackageName'] = bridge.PACKAGES.get(code, code)
            (self.folder / (code+'.json')).write_text(json.dumps(self.data))
        row = self.row()
        self.assertEqual(row['progress'],'已完成百分之12.50')
        self.assertEqual(row['crossNext'],'2026-05-31 22:50:00')
        self.assertEqual(set(row['values']),set(bridge.WRITABLE)|bridge.READ_ONLY)
        self.assertEqual(set(row['options']),set(bridge.WRITABLE))
        self.assertEqual(row['options'][bridge.FILTER],[])
        self.assertNotIn('custom',row['options'][bridge.PRESET])
        self.assertNotIn(PRIVATE,json.dumps(row))
        self.assertNotIn('CustomFilter',json.dumps(row))
        self.assertEqual(bridge.snapshot('CN')['instances'][0]['name'],'CN')
        self.assertEqual(bridge.snapshot('EN')['instances'][0]['name'],'EN')
        self.assertEqual(self.path.read_bytes(), before)
        self.assertFalse(list(self.folder.glob('*.lock')))

    def test_patch_and_reverse_preserve_unknown_settings(self):
        items = [change(CUBE, 'always_use', 'do_not_use'),
                 change(FLEET,1,3), change(bridge.EXPLORE,False,True),
                 change(bridge.FILTER, INITIAL, 'Fleet-1>Fleet-3>Fleet-4>Fleet-2')]
        original = self.payload(*items)
        result = bridge.apply('JP', original)['instances'][0]
        self.assertNotEqual(result['revision'],original['revision'])
        self.assertEqual(result['values'][FLEET],3)
        self.assertEqual(result['values'][CUBE],'do_not_use')
        self.assertNotIn(PRIVATE,json.dumps(result))
        saved = json.loads(self.path.read_bytes())
        self.assertEqual(saved['Research']['Research']['CustomFilter'], PRIVATE)
        self.assertEqual(saved['Alas'],self.data['Alas'])
        undo = [change(c['path'],c['value'],c['expected']) for c in items]
        bridge.apply('JP',self.payload(*undo))
        self.assertEqual(json.loads(self.path.read_bytes()),self.data)
        self.assertFalse(list(self.folder.glob('*.tmp')))

    def test_reject_nonwhitelisted_and_malformed_changes(self):
        good = change(FLEET,1,4)
        before = self.path.read_bytes()
        invalid = [
            [], [good,good], [{'path':FLEET,'value':1}], [dict(good,extra=True)],
            [change(CUBE,'always_use',True)], [change(FLEET,1,True)], [change(FLEET,1,5)],
            [change(bridge.EXPLORE,False,1)], [change('Research.Research.CustomFilter',PRIVATE,'x')],
            [change('OpsiExplore.OpsiExplore.MeowfficerCleanup',True,False)],
            [change('Alas.Emulator.PackageName',bridge.PACKAGES['JP'],bridge.PACKAGES['EN'])],
            [change(bridge.PRESET,'series_8_blueprint_only','custom')],
            [change(bridge.PRESET,'series_8_blueprint_only','series_7_blueprint_only')],
            [change(bridge.FILTER,INITIAL,'Fleet-1>Fleet-1>Fleet-3>Fleet-4')],
            [change(bridge.FILTER,INITIAL,'Fleet-1>Fleet-2')],
            [change(bridge.FILTER,INITIAL,INITIAL+' > CallSubmarine')],
            [change(bridge.FILTER,INITIAL,INITIAL+' > '+PRIVATE)],
            *[[change(key,False,True)] for key in bridge.READ_ONLY],
        ]
        for items in invalid:
            with self.subTest(items=items), self.assertRaises(ValueError):
                bridge.apply('JP',self.payload(*items))
            self.assertEqual(self.path.read_bytes(),before)

    def test_region_and_name_cannot_escape(self):
        payload = self.payload(change(FLEET,1,4))
        for key in ('template','CON','..','../name','bad\\path','test.','a:b','x/hi',None):
            with self.assertRaises(ValueError):
                bridge.apply('JP',dict(payload,name=key))
        for code in ('CN','EN','auto',''):
            with self.assertRaises(ValueError):
                bridge.apply(code,payload)
        self.assertFalse(list(self.folder.glob('*.lock')))
        self.data['Alas']['Emulator']['PackageName']='auto'
        self.data['Alas']['Emulator']['ServerName']='jp'
        self.write()
        self.assertEqual(bridge.snapshot('JP')['instances'],[])
        with self.assertRaises(ValueError):
            bridge.apply('JP',payload)

    def test_runtime_schema_and_smart_explore(self):
        self.schema['Research']['Research']['UseCube']['display']='hide'
        self.schema['Research']['Research']['UseCoin']['option']=['always_use','only_no_project']
        set_field(self.data,bridge.SMART,True)
        set_field(self.data,bridge.PRESET,'custom')
        set_field(self.data,'OpsiExplore.OpsiExplore.ExploreProgress',PRIVATE)
        set_field(self.data,'OpsiCrossMonth.Scheduler.NextRun',PRIVATE)
        self.write()
        row = self.row()
        self.assertNotIn(CUBE,row['options'])
        self.assertNotIn(bridge.PRESET,row['options'])
        self.assertNotIn(PRIVATE,json.dumps(row))
        self.assertEqual(row['options'][COIN],['always_use','only_no_project'])
        for item in [change(CUBE,'always_use','only_no_project'),change(COIN,'always_use','do_not_use'),
                     change(bridge.EXPLORE,False,True)]:
            with self.assertRaises(ValueError):
                bridge.apply('JP',self.payload(item))

    def test_stale_revision_or_expected_never_writes(self):
        before = self.path.read_bytes()
        for wrong in (True,1.0,2,None):
            with self.assertRaises(RuntimeError):
                bridge.apply('JP',self.payload(change(CUBE,'always_use','do_not_use'),change(FLEET,wrong,3)))
            self.assertEqual(self.path.read_bytes(),before)
        stale = self.payload(change(FLEET,1,2))
        self.path.write_bytes(before+b'\n')
        with self.assertRaises(RuntimeError):
            bridge.apply('JP',stale)
        self.assertEqual(self.path.read_bytes(),before+b'\n')

    def test_racing_writers_use_one_revision(self):
        gate = threading.Barrier(2)
        def submit(payload):
            gate.wait(timeout=5)
            try:
                bridge.apply('JP',payload)
                return 'saved'
            except RuntimeError:
                return 'conflict'
        attempts = [self.payload(change(FLEET,1,value)) for value in [2,4]]
        with ThreadPoolExecutor(2) as pool:
            self.assertEqual(sorted(pool.map(submit,attempts)),['conflict','saved'])
        self.assertIn(self.row()['values'][FLEET],[2,4])

    def test_preserves_unrelated_bytes_and_whitespace(self):
        self.data['Extra'] = {'Research':{'UseCube':'always_use'},'Quote':'"UseCube": "always_use"'}
        raw = json.dumps(self.data,ensure_ascii=True,indent=4).replace('\n','\r\n')
        raw = (' \r\n'+raw+'\r\n').encode('utf-8-sig')
        raw = raw.replace(b'"UseCube": "always_use"',b'"Use\\u0043ube" : "always_use"',1)
        self.path.write_bytes(raw)
        request = self.payload(change(CUBE,'always_use','only_no_project'))
        bridge.apply('JP',request)
        expected = raw.replace(b'"Use\\u0043ube" : "always_use"',b'"Use\\u0043ube" : "only_no_project"',1)
        self.assertEqual(self.path.read_bytes(), expected)
        bridge.apply('JP',self.payload(change(CUBE,'only_no_project','always_use')))
        self.assertEqual(self.path.read_bytes(), raw)

    def test_external_file_lock_blocks_replace(self):
        # Independent standard-library process holds the same lock as AzurPilot.
        code = """
import os, sys
with open(sys.argv[1], 'w+b') as f:
    f.write(b'0')
    f.flush()
    f.seek(0)
    if os.name == 'nt':
        import msvcrt
        msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
    else:
        import fcntl
        fcntl.flock(f.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    print('locked', flush=True)
    sys.stdin.readline()
"""
        before = self.path.read_bytes()
        request = self.payload(change(FLEET,1,3))
        command = [sys.executable,'-I','-B','-c',code,str(self.path.with_suffix('.json.lock'))]
        with subprocess.Popen(command,cwd=self.root,stdin=subprocess.PIPE,stdout=subprocess.PIPE,
                              text=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0)) as worker:
            try:
                self.assertEqual(worker.stdout.readline().strip(),'locked')
                with patch.object(bridge,'LOCK_TIMEOUT',.05), self.assertRaises(OSError):
                    bridge.apply('JP',request)
                self.assertEqual(self.path.read_bytes(),before)
            finally:
                worker.communicate('\n',timeout=5)
        bridge.apply('JP',request)
        self.assertEqual(self.row()['values'][FLEET],3)

    def test_link_and_duplicate_keys_refused(self):
        request = self.payload(change(FLEET,1,2))
        os.link(self.path,self.folder/'alias.json')
        with self.assertRaises(ValueError):
            bridge.apply('JP',request)
        self.assertEqual(bridge.snapshot('JP')['instances'],[])
        (self.folder/'alias.json').unlink()
        self.path.write_bytes(b'{"Alas":{},'+self.path.read_bytes()[1:])
        self.assertEqual(bridge.snapshot('JP')['instances'],[])
        with self.assertRaises(ValueError):
            bridge.apply('JP',request)

    def test_failed_replace_preserves_file(self):
        before = self.path.read_bytes()
        with patch.object(bridge.os, 'replace',side_effect=PermissionError()), self.assertRaises(OSError):
            bridge.apply('JP',self.payload(change(FLEET,1,2)))
        self.assertEqual(self.path.read_bytes(),before)
        self.assertFalse(list(self.folder.glob('*.tmp')))


if __name__ == '__main__':
    unittest.main()
