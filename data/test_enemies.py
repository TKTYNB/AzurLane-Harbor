"""Synthetic campaign tables only. No cache, account or network required."""
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_enemies as enemies


def lua(value, indent=""):
    if isinstance(value, (list, dict)):
        if not value:
            return "{}"
        rows = value.items() if isinstance(value, dict) else [(None, v) for v in value]
        body = [indent + "\t" + (f"{k} = " if k else "") + lua(v, indent + "\t") for k, v in rows]
        return "{\n" + ",\n".join(body) + "\n" + indent + "}"
    return '"' + value + '"' if isinstance(value, str) else str(value)


def table(name, data):
    return "\n".join(f"_G.pg.base.{name}[{i}] = " + lua(row) for i, row in data.items())


def fixture():
    base = dict(name="test", armor_type=2, armor=99, type=7, equipment_list=[100])
    for field in enemies.STATS.values():
        base[field], base[field + "_growth"] = 5, 10
    monsters = table("enemy_data_statistics", {
        1: base, 2: dict(base=1, durability=100, cannon=0, equipment_list=[10, 10]),
        3: dict(base=2, name="second", armor_type=3, equipment_list=[])})
    chapter = dict(type=1, act_id=0, map=1, id=101, chapter_name="1-1", name="sample",
                   expedition_id_weight_list=[[11, 0], [12, 5]], boss_expedition_id=[404])
    fights = {i: dict(dungeon_id=i+100, name="fleet", level=20) for i in (12, 13, 14)}
    return dict(templates=monsters, chapters=table("chapter_template", {101: chapter}),
                enemies=table("expedition_data_template", fights),
                multiBoss=table("chapter_model_multistageboss", {101: dict(boss_expedition_id=[13, 14])}))


def dungeon(*spawn):
    wave = dict(waveIndex=21, spawn=list(spawn), reinforcement=[dict(monsterTemplateID=101)])
    return "return " + lua(dict(stages=[dict(stageIndex=1, waves=[wave])]))


class Enemies(unittest.TestCase):
    def test_base_growth_and_armor(self):
        panel = enemies.panels(fixture()["templates"])
        fighter = panel(2, 20)
        self.assertEqual(fighter["hp"], 101)
        self.assertEqual(fighter["armor"], "medium")
        self.assertAlmostEqual(fighter["fp"], .19)
        self.assertAlmostEqual(fighter["hit"], 5.19)
        self.assertEqual(fighter["weapons"], [10, 10])
        self.assertEqual(panel(3, 20)["weapons"], [])
        self.assertEqual(panel(3, 20)["armor"], "heavy")
        bad = table("enemy_data_statistics", {5: dict(base=6), 6: dict(base=5)})
        with self.assertRaises(ValueError):
            enemies.panels(bad)(5, 20)

    def test_public_path_and_multiboss(self):
        from build_enemy_weapons import build_weapons
        data = fixture()
        raw = {enemies.SOURCES[k]: text for k, text in data.items()}
        escort = dict(monsterTemplateID=1)
        boss = dict(monsterTemplateID=2, bossData=dict(hpBarNum=5),
                    phase=[dict(index=1, addWeapon=[14, 13, 14], removeWeapon=[10])])
        raw["gamecfg/dungeon/112.lua"] = dungeon(escort, escort, dict(monsterTemplateID=1, level=50))
        raw["gamecfg/dungeon/113.lua"] = dungeon(escort, boss, escort)
        raw["gamecfg/dungeon/114.lua"] = dungeon(dict(monsterTemplateID=3, bossData={}), boss)
        sha = "a"*40
        def public(path):
            return raw[path.split(f"/{sha}/{enemies.REGION}/")[1]]
        with patch.object(enemies, "get", side_effect=public), patch.object(enemies, "revision", side_effect=AssertionError), \
                patch("build_enemy_weapons.build_weapons", autospec=build_weapons, return_value={}) as mock:
            result = enemies.build([101], sha)
        mock.assert_called_once_with({10, 13, 14, 100}, sha, region=enemies.REGION, cache_dir=None)
        stage = result["stages"][101]
        self.assertEqual([(r["expedition"], r["dungeon"], r["level"], r["count"]) for r in stage["mob"]],
                         [(12, 112, 20, 2), (12, 112, 50, 1)])
        self.assertEqual([(r["battle"], r["id"]) for r in stage["boss"]], [(1, 2), (2, 3), (2, 2)])
        first = stage["boss"][0]
        self.assertEqual(first["phaseWeapons"], [13, 14])
        self.assertEqual(first["phases"][0]["add"], [14, 13, 14])
        self.assertEqual(first["weapons"], [10, 10])

    def test_never_infer_boss_from_hp(self):
        data = fixture()
        with self.assertRaises(ValueError):
            enemies.encounters(data, [102])
        stage, fights = enemies.encounters(data, [101])[101]
        unmarked = list(enemies.spawns(dungeon(dict(monsterTemplateID=2))))
        with self.assertRaisesRegex(ValueError, "bossData"):
            enemies.resolve(stage, fights, {112: unmarked, 113: unmarked}, enemies.panels(data["templates"]))


if __name__ == "__main__":
    unittest.main()
