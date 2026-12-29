"""Stage-local enemy refresh checks using only disposable synthetic tables."""
import json
from pathlib import Path
import shutil
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

import enemy_cache as cache

SOURCE = Path(__file__).resolve().parent / "data"
sys.path.insert(0, str(SOURCE))
from build_enemies import SOURCES
from build_enemy_weapons import TABLES
from test_enemies import dungeon, fixture, table

SHA = "a" * 40


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    text = value if isinstance(value, str) else json.dumps(value)
    path.write_text(text, encoding="utf8")


def synthetic_sources(root, region):
    folder = root / "build" / "enemy-samples" / region / SHA
    for key, text in fixture().items():
        write(folder / SOURCES[key], text)
    mob = dict(monsterTemplateID=1)
    for did in (112, 113, 114):
        ship = mob if did == 112 else dict(monsterTemplateID=2, bossData=dict(hpBarNum=2))
        write(folder / f"gamecfg/dungeon/{did}.lua", dungeon(ship))
    # Supply both shards and the aircraft table so the real worker never needs the network.
    records = {
        "weapon_property_1": {100: dict(type=2, attack_attribute=1, damage=12, corrected=125,
                                         attack_attribute_ratio=100, initial_over_heat=0,
                                         reload_max=750, bullet_ID=[8], barrage_ID=[3])},
        "barrage_template_1": {3: dict(primal_repeat=0, senior_repeat=0, delay=0, senior_delay=0,
                                        first_delay=0, delta_delay=0, trans_ID=-1)},
        "bullet_template_1": {8: dict(type=1, damage_type=[1, .6, .2], ammo_type=1, random_damage_rate=0)},
    }
    for name in TABLES:
        write(folder / f"sharecfgdata/{name}.lua", table(name, records.get(name, {999: dict(id=999)})))


class EnemyCache(unittest.TestCase):
    def setUp(self):
        self.root = Path(self.enterContext(TemporaryDirectory())).resolve()
        self.enterContext(patch.object(cache, "ROOT", self.root))
        for region in ("JP", "CN", "EN"):
            write(self.folder(region) / "campaign.json", dict(region=region, revision=SHA,
                  versionName="fixture", stages=[dict(id=101), dict(id=102)]))
        for script in cache.SCRIPTS:
            shutil.copy2(SOURCE / f"{script}.py", self.root / "data")
        with (self.root / "data" / "build_catalog.py").open("a", encoding="utf8") as file:
            file.write('\ndef get(url):\n    raise AssertionError("Unexpected download in offline test")\n')
        self.output = self.folder("JP") / "enemies_101.json"
        self.sample = dict(version=1, region="JP", revision=SHA, weapons={},
                           stages={"101": dict(id=101, mob=[dict(id=1)], boss=[dict(id=2)])})

    def folder(self, region):
        return cache.profiles.data_dir(region, self.root)

    def tearDown(self):
        self.assertFalse(list(self.root.glob(".harbor-enemies-*")))

    def test_stage_isolation_and_real_builder(self):
        self.assertEqual(cache.read_stage("JP", 101), {})
        for region in ("JP", "CN", "EN"):
            with self.subTest(region=region):
                synthetic_sources(self.root, region)
                self.assertEqual(cache.read_stage(region, 101), {})
                progress = []
                cache.refresh(region, 101, progress.append)
                self.assertTrue(progress)
                data = cache.read_stage(region, 101)
                self.assertEqual((data["region"], data["revision"], data["versionName"]), (region, SHA, "fixture"))
                self.assertEqual([r["battle"] for r in data["stages"]["101"]["boss"]], [1, 2])
                self.assertEqual(data["weapons"]["100"]["shots"][0][0], 12)
                self.assertEqual(cache.read_stage(region, 102), {})
                self.assertFalse((self.folder(region) / "enemies.json").exists())

    def test_refuse_unknown_or_inconsistent_stage(self):
        for stage in (True, "101", 103):
            with self.assertRaises(ValueError):
                cache.read_stage("JP", stage)
        for bad in ("{", dict(self.sample, version=2), dict(self.sample, region="EN"),
                    dict(self.sample, revision="b"*40), dict(self.sample, stages={}),
                    dict(self.sample, weapons=[]), dict(self.sample, stages={"101": dict(id=101, mob=[], boss=[])})):
            write(self.output, bad)
            with self.assertRaises(ValueError):
                cache.read_stage("JP", 101)
        write(self.folder("JP") / "campaign.json", dict(region="JP", revision="not-a-sha", stages=[dict(id=101)]))
        with self.assertRaises(ValueError):
            cache.refresh("JP", 101, self.fail)

    def test_worker_failure_preserves_previous_data(self):
        write(self.output, self.sample)
        # A broken synthetic dungeon forces the actual subprocess to fail.
        synthetic_sources(self.root, "JP")
        write(self.root / "build" / "enemy-samples" / "JP" / SHA / "gamecfg/dungeon/114.lua", "return {}")
        with self.assertRaisesRegex(RuntimeError, "bossData"):
            cache.refresh("JP", 101, lambda _: None)
        self.assertEqual(cache.read_stage("JP", 101), self.sample)

    def test_conflicting_writes_and_invalid_staging(self):
        for change in ("stage", "campaign", "invalid"):
            with self.subTest(change=change):
                config = self.folder("JP") / "campaign.json"
                write(config, dict(region="JP", revision=SHA, stages=[dict(id=101)]))
                write(self.output, self.sample)
                newer = dict(self.sample, marker="concurrent")

                def worker(temp, script, region, args):
                    data = dict(self.sample, version=2 if change == "invalid" else 1)
                    write(temp / "data" / "enemies.json", data)
                    if change == "stage":
                        write(self.output, newer)
                    elif change == "campaign":
                        write(config, dict(region="JP", revision="b"*40, stages=[dict(id=101)]))

                with patch.object(cache, "_build", side_effect=worker):
                    with self.assertRaises(ValueError if change == "invalid" else RuntimeError):
                        cache.refresh("JP", 101, lambda _: None)
                expected = newer if change == "stage" else self.sample
                self.assertEqual(json.loads(self.output.read_text("utf8")), expected)


if __name__ == "__main__":
    unittest.main()
