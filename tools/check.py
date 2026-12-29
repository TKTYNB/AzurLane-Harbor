"""Offline Harbor checks. The default suite works in a source-only checkout."""
import argparse
import os
from pathlib import Path
import shutil
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import update_static

# No generated tables or player files are needed by these cases.
QUICK = {
    'mumu_discovery_test.py': (),
    'pilot_bridge_test.py': (),
    'profiles_test.py': (),
    'server_test.py': (),
    'campaign_test.py': (
        'Campaign.test_campaign_update_boundaries',
        'Campaign.test_event_supply_and_invalid_maps',
        'Campaign.test_multistage_and_unknown_enemies',
    ),
    'updates_test.py': (
        'Scopes.test_check_is_region_scoped_cached_and_read_only',
        'Scopes.test_unknown_scopes_or_incomplete_data_do_not_build',
    ),
    'data/test_banners.py': (
        'BannerTests.test_notice_and_non_pickup',
        'BannerTests.test_independent_pools_and_unsupported',
        'BannerTests.test_no_partial_or_invalid_roster',
        'BannerTests.test_boundaries_in_server_time',
    ),
    'data/test_event_rules.py': ('EventRulesTest.test_windows', 'EventRulesTest.test_limits'),
    'banner_test.js': (),
    'art_viewer_test.js': (),
    'battle_view_test.js': (),
    'squad_test.js': (),
    'incoming_test.js': (),
    'heals_test.js': (),
    'incoming_test.py': (),
    'data/test_enemy_weapons.py': (),
    'data/test_enemies.py': (),
    'campaign_run_test.js': (),
    'enemy_cache_test.py': (),
    'dorm_test.js': (),
    'faction_planner_test.js': (),
    'fleet_mode_test.js': (),
    'planner_exp_test.js': (),
    'research_goal_test.js': (),
    'sync_guide_test.js': (),
    'updates_test.js': (),
}

if os.name == 'nt':
    QUICK['tools/test_trials.py'] = ()

# Only --local may inspect this directory. A packet replay separately requires
# HARBOR_RESEARCH_SAMPLE, which is never populated by the runner.
LOCAL = {
    'campaign_local_test.js': ('dock', 'warehouse', 'extra'),
    'planner_test.js': ('dock', 'warehouse', 'research'),
    'research_test.py': ('dock', 'warehouse', 'research', 'extra'),
}


def source_files():
    for folder in (ROOT, ROOT / 'static', ROOT / 'data', ROOT / 'tools'):
        for path in sorted(folder.iterdir()):
            if path.suffix in ('.py', '.pyw', '.js', '.cjs', '.mjs') and path.is_file():
                yield path.relative_to(ROOT).as_posix()


def syntax(files, node):
    python_count = 0
    for name in files:
        if name.endswith(('.py', '.pyw')):
            compile((ROOT / name).read_bytes(), name, 'exec')
            python_count += 1
        else:
            subprocess.run([node, '--check', name], cwd=ROOT, check=True)
    print(f'Syntax OK: {python_count} Python, {len(files) - python_count} JavaScript.', flush=True)


def select_tests(files, full, local):
    if full:
        missing = [f for f in update_static.OUTPUTS if not (ROOT / 'data' / f).is_file()]
        if missing:
            raise SystemExit('Missing JP data: ' + ', '.join(missing)
                             + '\nRun python -B tools/build_data.py JP first.')
        tests = {}
        for name in files:
            path = Path(name)
            if name not in LOCAL and (path.stem.endswith('_test') or path.stem.startswith('test_')):
                tests[name] = ()
    else:
        tests = QUICK.copy()
        print('SKIP generated-data cases (build JP and use --full).')

    for name, required in LOCAL.items():
        if not local:
            print(f'SKIP {name} (private samples require --local).')
            continue
        if not all((ROOT / 'account' / (key + '.json')).is_file() for key in required):
            print(f'SKIP {name} (local JP snapshot incomplete).')
            continue
        tests[name] = ()
    return tests


def run_tests(tests, node):
    env = dict(os.environ, HARBOR_REGION='JP', PYTHONDONTWRITEBYTECODE='1')
    sample = env.pop('HARBOR_RESEARCH_SAMPLE', None)
    failures = []
    for name, cases in tests.items():
        print(f'\nRunning {name}', flush=True)
        options = env
        if name == 'research_test.py' and sample:
            options = dict(env, HARBOR_RESEARCH_SAMPLE=sample)
        if name.endswith('.py'):
            command = [sys.executable, '-X', 'utf8', '-B', name, '-v', *cases]
        else:
            command = [node, name]
        result = subprocess.run(command, cwd=ROOT, env=options)
        if result.returncode:
            failures.append(name)
            print(f'FAIL {name} (exit {result.returncode})', file=sys.stderr)
    if failures:
        raise SystemExit(f'{len(failures)}/{len(tests)} test files failed: ' + ', '.join(failures))
    py = sum(name.endswith('.py') for name in tests)
    print(f'\nPassed: {py} Python and {len(tests) - py} Node test files ({len(tests)} total).')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--full', action='store_true', help='Run public data tests. Requires JP tables.')
    parser.add_argument('--local', action='store_true', help='Include private snapshot tests. Implies --full.')
    args = parser.parse_args()
    node = shutil.which('node')
    if not node:
        parser.error('Node.js 18+ is required.')
    files = list(source_files())
    syntax(files, node)
    run_tests(select_tests(files, args.full or args.local, args.local), node)


if __name__ == '__main__':
    main()
