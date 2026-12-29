"""Offline only. Neither a real manager nor a device is opened by these tests."""
from ipaddress import ip_address
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

import mumu_discovery as discovery
import mumu_local as local
import sync


def instance(index, **extra):
    row = dict(index=str(index), name=f'日服 {index}', android_version='15.0',
               is_android_started=True, is_process_started=True, created_timestamp=12000,
               adb_host_ip='127.0.0.1', adb_port=27000 + index, error_code=0, pid=500 + index)
    row.update(extra)
    return row


class DiscoveryTest(unittest.TestCase):
    def setUp(self):
        env = patch.dict(os.environ, HARBOR_TEST='')
        env.start()
        self.addCleanup(env.stop)
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name) / 'Another MuMu folder'
        self.main = self.root / 'nx_main'
        self.main.mkdir(parents=True)
        self.manager = self.main / 'MuMuManager.exe'
        self.adb = self.main / 'adb.exe'
        self.vbox = self.root / 'nx_device/15.0/hypervisor/VBoxManage.exe'
        self.vbox.parent.mkdir(parents=True)
        for path in (self.manager, self.adb, self.vbox):
            path.touch()
        self.records = [instance(17)]
        self.connections = ''
        self.process = '123'
        self.packages = 'package:com.YoStarJP.AzurLane uid:12345'
        self.clients = {}
        self.trace = local.TRACE_FREE
        self.calls = []
        for owner, name, replacement in (
                (discovery, '_install_roots', lambda: [self.root]),
                (discovery, '_program_files', lambda: []),
                (discovery, '_registry_paths', lambda *args: []),
                (local, 'call', self.fake_call)):
            fake = patch.object(owner, name, replacement)
            fake.start()
            self.addCleanup(fake.stop)

    def fake_call(self, exe, *args):
        self.calls.append((exe, args))
        if exe == self.manager and args == ('info', '-v', 'all'):
            return json.dumps(self.records)
        if exe == self.vbox and args[0] == 'showvminfo':
            return f'Name: {args[1]}\nState: running\nNIC 1: {self.trace}'
        self.assertEqual(exe, self.adb)
        if args == ('devices',):
            return self.connections
        self.assertRegex(args[1], r'^127\.0\.0\.1:\d+$')
        if args[0] in ('connect', 'disconnect'):
            return ''
        self.assertEqual(args[0], '-s')
        if args[2:] == ('get-state',):
            return 'device'
        package = args[-1]
        self.assertIn(package, local.PACKAGES.values())
        if args[2:-1] == ('shell', 'pm', 'list', 'packages', '-U'):
            if package == local.PACKAGE:
                return self.packages
            return f'package:{package} uid:12346' if package in self.clients else ''
        if args[2:-1] == ('shell', 'pidof'):
            process = self.process if package == local.PACKAGE else self.clients[package]
            if not process:
                raise subprocess.CalledProcessError(1, 'pidof')
            return process
        if args[2:-1] == ('shell', 'cmd', 'package', 'resolve-activity', '--brief'):
            return package + '/.GameActivity'
        self.fail('Unexpected command during discovery or preflight')

    def test_single_ready_and_stopped(self):
        self.records.insert(0, instance(1, is_process_started=False, is_android_started=False))
        result = sync.discover()
        self.assertEqual(result['error'], '')
        stopped, ready = result['instances']
        self.assertEqual(stopped['status'], 'stopped')
        self.assertIsNone(stopped['port'])
        self.assertEqual(ready['status'], 'ready')
        self.assertEqual(ready['id'], result['selected'])
        self.assertRegex(result['selected'], '^[0-9a-f]{32}$')
        self.assertNotIn(str(self.root), json.dumps(result))
        self.assertIn((self.adb, ('disconnect', '127.0.0.1:27017')), self.calls)
        self.assertNotIn('127.0.0.1:27001', str(self.calls))
        target = discovery.resolve(result['selected'])
        self.assertEqual(target.vm, 'MuMuPlayer-15.0-17')
        self.assertEqual(target.serial, '127.0.0.1:27017')
        self.assertEqual(sync._ready(target), ('12345', local.PACKAGE + '/.GameActivity'))

    def test_multiple_clients_on_same_instance(self):
        self.clients = {local.PACKAGES['CN']: '456', local.PACKAGES['EN']: ''}
        result = sync.discover()
        self.assertIsNone(result['selected'])
        rows = {row['region']: row for row in result['instances']}
        self.assertEqual(len({row['id'] for row in rows.values()}), 3)
        self.assertEqual(rows['EN']['status'], 'installed')
        with self.assertRaises(RuntimeError):
            discovery.resolve(rows['EN']['id'])
        cn = discovery.resolve(rows['CN']['id'])
        self.assertEqual(cn.package, 'com.bilibili.azurlane')
        self.assertEqual(sync._ready(cn), ('12346', cn.package + '/.GameActivity'))
        del self.clients[cn.package]
        with self.assertRaises(RuntimeError):
            sync._ready(cn)
        self.packages = ''
        self.clients[local.PACKAGES['EN']] = '457'
        result = sync.discover()
        self.assertEqual(discovery.resolve(result['selected']).package, 'com.YoStarEN.AzurLane')

    def test_multiple_running_and_existing_adb(self):
        self.connections = 'List of devices attached\n127.0.0.1:27017\tdevice\n'
        self.records.append(instance(3, is_android_started=False))
        result = sync.discover()
        self.assertIsNone(result['selected'])
        self.assertEqual([item['status'] for item in result['instances']], ['booting', 'ready'])
        self.records[1]['is_android_started'] = True
        result = sync.discover()
        self.assertIsNone(result['selected'])
        self.assertEqual([item['index'] for item in result['instances']], [3, 17])
        self.assertNotIn((self.adb, ('disconnect', '127.0.0.1:27017')), self.calls)
        self.assertEqual(discovery.resolve(result['instances'][0]['id']).port, 27003)
        with self.assertRaises(RuntimeError):
            discovery.resolve(None)

    def test_stale_or_untrusted_selection(self):
        key = sync.discover()['selected']
        for change in (dict(adb_port=27147), dict(created_timestamp=12001), dict(name='Other'),
                       dict(pid=22), dict(is_android_started=False), dict(android_version='12.0')):
            self.records = [instance(17, **change)]
            with self.assertRaises(RuntimeError):
                discovery.resolve(key)
        self.records = [instance(17)]
        for value in ('127.0.0.1:27017', '17', str(self.manager), 'f'*32, [], {'id': key}, key + ' '):
            with self.assertRaises(RuntimeError):
                discovery.resolve(value)
        self.process = ''
        with self.assertRaises(RuntimeError):
            sync._ready(discovery.resolve(key))

    def test_exact_package_and_running_state(self):
        self.process = ''
        result = sync.discover()
        self.assertIsNone(result['selected'])
        self.assertEqual(result['instances'][0]['status'], 'installed')
        self.process = '12'
        with self.assertRaises(RuntimeError):
            discovery.resolve(result['instances'][0]['id'])
        self.packages = 'package:com.YoStarJP.AzurLane.clone uid:1'
        self.assertEqual(sync.discover()['instances'][0]['status'], 'no_app')
        self.trace = 'Trace: on'
        self.assertEqual(sync.discover()['instances'][0]['status'], 'busy')

    def test_unsupported_ports_never_probed(self):
        for override in (dict(adb_host_ip='192.0.2.9'), dict(adb_host_ip='0.0.0.0'),
                         dict(adb_port=0), dict(adb_port=-1), dict(adb_port=65536),
                         dict(adb_port='123 -s'), dict(adb_port=None), dict(android_version='../bin')):
            self.records = [instance(1, **override)]
            row = sync.discover()['instances'][0]
            self.assertFalse(row['selectable'])
        self.records = [instance(1), instance(3, adb_port=27001)]
        self.assertEqual(sync.discover()['error'], 'query_failed')
        self.assertTrue(all(exe == self.manager for exe, args in self.calls))

    def test_unsupported_or_missing_manager(self):
        self.records = [{'index': '../../'}]
        self.assertEqual(sync.discover()['error'], 'query_failed')
        self.records = instance(8)
        self.manager = self.manager.rename(self.main / 'mumu-cli.exe')
        self.assertEqual(sync.discover()['instances'][0]['index'], 8)
        self.manager.unlink()
        self.assertEqual(sync.discover()['error'], 'not_found')

    def test_android_12_and_alternate_install_location(self):
        self.vbox = self.root / 'nx_device/12.0/hypervisor/MuMuVMMManage.exe'
        self.vbox.parent.mkdir(parents=True)
        self.vbox.touch()
        self.records = [instance(6, android_version='12', adb_port='28006')]
        with patch.object(discovery, '_install_roots', lambda: [self.main, self.root]):
            result = sync.discover()
            self.assertEqual(len(result['instances']), 1)
            device = discovery.resolve(result['selected'])
        self.assertEqual(device.vm, 'MuMuPlayer-12.0-6')
        self.assertEqual(device.vbox, self.vbox)
        self.assertEqual(device.serial, '127.0.0.1:28006')

    def test_bad_vm_name_and_connection_failure(self):
        def wrong_name(exe, *args):
            if exe == self.vbox:
                return 'Name: Other VM\nNIC 1: ' + local.TRACE_FREE
            return self.fake_call(exe, *args)
        with patch.object(local, 'call', wrong_name):
            self.assertEqual(sync.discover()['instances'][0]['status'], 'unsupported')
        self.assertFalse(any(exe == self.adb for exe, _ in self.calls))
        with patch.object(local.Device, 'game_status', side_effect=subprocess.TimeoutExpired('pidof', 6)):
            self.assertEqual(sync.discover()['instances'][0]['status'], 'adb_error')
        self.assertEqual(self.calls[-1], (self.adb, ('disconnect', '127.0.0.1:27017')))

    def test_no_sync_after_selection_changes(self):
        key = sync.discover()['selected']
        self.records[0]['adb_port'] = 29000
        with patch.object(sync, 'database', return_value={}), patch.object(sync, '_capture') as capture:
            with self.assertRaises(RuntimeError):
                sync.sync(lambda _: None, key)
            capture.assert_not_called()

    def test_preview_opens_nothing(self):
        with patch.dict(os.environ, HARBOR_TEST='1'):
            self.assertEqual(sync.discover()['error'], 'preview')
            with self.assertRaises(RuntimeError):
                sync.sync(lambda _: None, '1'*32)
        self.assertFalse(self.calls)


class DownstreamTest(unittest.TestCase):
    def test_tcp_reply_for_selected_socket(self):
        # Synthetic Ethernet frames with a TCP reply from port 80 to port 50000.
        tcp = bytes.fromhex('0050 c350 0000002a 00000000 5018 0000 0000 0000')
        headers = [
            ('0800 4500 002c 0000 0000 4006 0000', '192.0.2.1', '192.0.2.2'),
            ('86dd 60000000 0018 0640', '2001:db8::1', '2001:db8::2'),
        ]
        for header, remote, local_ip in headers:
            with self.subTest(remote=remote):
                src, dst = ip_address(remote), ip_address(local_ip)
                frame = bytes(12) + bytes.fromhex(header) + src.packed + dst.packed + tcp + b'test'
                flow = (dst, 50000, src, 80)
                self.assertEqual(local.downstream(frame, {flow}), (flow, 42, b'test'))
                self.assertIsNone(local.downstream(frame, set()))
                self.assertIsNone(local.downstream(frame[:-5], {flow}))


if __name__ == '__main__':
    unittest.main()
