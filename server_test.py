"""Exercise the real loopback API with stubbed workers. No device or external requests."""
import json
import os
import threading
import unittest
from http.client import HTTPConnection
from unittest.mock import patch

from pathlib import Path
from tempfile import TemporaryDirectory

import profiles
import server


class LocalAPI(unittest.TestCase):
    def setUp(self):
        self.app = server.HarborServer(('127.0.0.1', 0), server.API)
        self.host, self.port = self.app.server_address
        self.origin = f'http://{self.host}:{self.port}'
        self.target = 'b' * 32
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.enterContext(patch.object(profiles, 'ROOT', self.root))
        self.enterContext(patch.dict(os.environ, {'HARBOR_TEST': ''}))
        self.enterContext(patch.multiple(server, HOST=f'{self.host}:{self.port}', URL=self.origin,
                                        state=dict(server.state), last_request=server.last_request))
        self.sync = self.enterContext(patch('sync.sync'))
        self.discover = self.enterContext(patch('sync.discover', return_value={'instances': []}))
        self.update = self.enterContext(patch('update_static.run'))
        self.addCleanup(self.app.server_close)
        thread = threading.Thread(target=self.app.serve_forever, kwargs={'poll_interval': .02}, daemon=True)
        thread.start()
        self.addCleanup(self.app.shutdown)

    def test_pilot_access(self):
        with patch('pilot_bridge.snapshot', return_value={'instances': []}) as read:
            self.assertEqual(403, self.request('GET', 'pilot', authorized=False)[0])
            read.assert_not_called()
            self.assertEqual((200, {'instances': []}), self.request('GET', 'pilot', key='new-CN'))
            read.assert_called_once_with('CN')

    def test_pilot_save(self):
        body = {'name': 'demo', 'revision': 'a' * 64, 'changes': []}
        with patch('pilot_bridge.apply', return_value={'instances': []}) as apply:
            self.assertEqual(403, self.request('POST', 'pilot', authorized=False, data=body)[0])
            with patch.dict(os.environ, {'HARBOR_TEST': '1'}):
                self.assertEqual(403, self.request('POST', 'pilot', data=body)[0])
            with patch.dict(server.state, {'running': True}):
                self.assertEqual(409, self.request('POST', 'pilot', data=body)[0])
            apply.assert_not_called()
            self.assertEqual(200, self.request('POST', 'pilot', data=body)[0])
            apply.assert_called_once_with('JP', body)
            for error, code in ((RuntimeError(), 409), (ValueError(), 400), (OSError(), 503)):
                apply.side_effect = error
                self.assertEqual(code, self.request('POST', 'pilot', data=body)[0])

    def request(self, method, name, target=None, authorized=True, key=None, data=None):
        headers = {'Origin': self.origin, 'Content-Type': 'application/json'}
        if authorized:
            headers['X-Harbor'] = server.TOKEN
        if target:
            headers['X-Harbor-Instance'] = target
        if key is not None:
            headers['X-Harbor-Profile'] = key
        con = HTTPConnection(self.host, self.port, timeout=3)
        try:
            con.request(method, '/api/' + name, body=json.dumps(data) if data is not None else None, headers=headers)
            response = con.getresponse()
            return response.status, json.loads(response.read())
        finally:
            con.close()

    def wait_for_job(self):
        for _ in range(30):
            _, state = self.request('GET', 'status')
            if not state['running']:
                self.assertTrue(state['ok'])
                return state['kind']
        self.fail('Worker did not complete')

    def test_discovery_needs_session_and_never_starts_game(self):
        self.assertEqual(self.request('GET', 'instances', authorized=False)[0], 403)
        self.discover.assert_not_called()
        self.assertEqual(self.request('GET', 'instances'), (200, {'instances': []}))
        self.discover.assert_called_once()
        self.sync.assert_not_called()

    def test_forward_selection(self):
        for bad in (None, 'path', '127.0.0.1:1234', 'a' * 33):
            self.assertEqual(self.request('POST', 'sync', bad)[0], 400)
        self.sync.assert_not_called()
        self.assertEqual(self.request('POST', 'sync', self.target)[0], 200)
        self.assertEqual(self.wait_for_job(), 'sync')
        self.assertEqual(self.sync.call_args.args[1], self.target)
        self.update.assert_not_called()

    def test_update_scopes(self):
        for name in ('banners', 'update'):
            self.assertEqual(self.request('POST', name)[0], 200)
            self.assertEqual(self.wait_for_job(), name)
            self.assertEqual(self.update.call_args.kwargs, {'banners_only': name == 'banners', 'region':'JP'})
        self.discover.assert_not_called()
        self.sync.assert_not_called()

    def test_region_scope(self):
        for region in profiles.REGIONS:
            folder = profiles.data_dir(region)
            folder.mkdir(parents=True, exist_ok=True)
            (folder / 'event_rules.json').write_text(json.dumps({'region': region}))
            key = 'new-' + region
            status, current = self.request('GET', 'session', key=key)
            self.assertEqual(status, 200)
            self.assertEqual(current['region'], region)
            self.assertEqual(current['profile'], key)
            self.assertFalse(current['hasSnapshot'])
            self.assertEqual(self.request('GET', 'dock', key=key)[0], 404)
            self.assertEqual(self.request('GET', 'event_rules', key=key), (200, {'region':region}))
            self.assertEqual(self.request('GET', 'instances', key=key)[0], 200)
            self.assertEqual(self.request('POST', 'update', key=key)[0], 200)
            self.assertEqual(self.wait_for_job(), 'update')
            self.assertEqual(self.update.call_args.kwargs['region'], region)
        self.assertEqual(self.request('GET', 'session', key='../data')[0], 404)
        self.assertEqual(self.request('POST', 'update', key='new-../../JP')[0], 404)
        (self.root / 'data' / 'economy.json').write_text('{"value":42}')
        self.assertEqual(self.request('GET', 'economy', key='new-CN'), (200, {'value':42}))

    def test_legacy_and_rename(self):
        original = self.root / 'account'
        original.mkdir()
        for name in profiles.CORE:
            (original / (name + '.json')).write_text('{"player":{"level":8},"capture_end_local":"now"}')
        data = {'id':profiles.LEGACY, 'name':'旧港'}
        self.assertEqual(self.request('POST','profiles', authorized=False, data=data)[0], 403)
        with patch.dict(os.environ, HARBOR_TEST='1'):
            self.assertEqual(self.request('POST','profiles',data=data)[0], 403)
        self.assertFalse((self.root / 'profiles').exists())
        self.assertEqual(self.request('POST','profiles',data={})[0], 400)
        status, result = self.request('POST','profiles',data=data)
        self.assertEqual(status, 200)
        self.assertEqual(result['profiles'][0]['name'], '旧港')
        self.assertEqual(self.request('GET','session')[1]['profile'], profiles.LEGACY)
        self.assertTrue(self.request('GET','session')[1]['hasSnapshot'])
        self.assertEqual(self.request('GET','dock', key='new-JP')[0], 404)
        self.assertEqual(self.request('GET','dock')[0], 200)

    def test_sync_returns_destination(self):
        self.sync.return_value = dict(profile='cn-' + '1'*20, region='CN')
        self.assertEqual(self.request('POST','sync', self.target, key='new-EN')[0], 200)
        self.assertEqual(self.wait_for_job(), 'sync')
        state = self.request('GET','status')[1]
        self.assertEqual((state['profile'], state['region']), ('cn-' + '1'*20, 'CN'))

    def test_public_update_endpoints(self):
        for name in ('events','ships','equipment'):
            self.assertEqual(self.request('POST',name,key='new-CN')[0],200)
            self.assertEqual(self.wait_for_job(),name)
            self.assertEqual(self.update.call_args.kwargs,dict(scope=name,region='CN'))
            self.assertEqual(self.request('POST',name,authorized=False)[0],403)
        with patch('update_static.check',return_value={'region':'EN'}) as check:
            self.assertEqual(self.request('GET','update_check',authorized=False)[0],403)
            with patch.dict(os.environ,HARBOR_TEST='1'):
                self.assertEqual(self.request('GET','update_check')[0],403)
                self.assertEqual(self.request('POST','events')[0],403)
            self.assertEqual(self.request('GET','update_check',key='new-EN'),(200,{'region':'EN'}))
            check.assert_called_once_with('EN')
        with patch('update_static.info',return_value={'region':'CN'}) as info:
            self.assertEqual(self.request('GET','updates',key='new-CN'),(200,{'region':'CN'}))
            info.assert_called_once_with('CN')
        self.sync.assert_not_called()
        self.discover.assert_not_called()

    def test_preview_and_busy(self):
        with patch.dict(os.environ, {'HARBOR_TEST': '1'}):
            self.assertEqual(self.request('POST', 'sync', self.target)[0], 403)
            self.assertEqual(self.request('POST', 'banners')[0], 403)
        server.state['running'] = True
        self.assertEqual(self.request('GET', 'instances')[0], 409)
        self.assertEqual(self.request('POST', 'update')[0], 409)
        self.sync.assert_not_called()
        self.update.assert_not_called()


if __name__ == '__main__':
    unittest.main()
