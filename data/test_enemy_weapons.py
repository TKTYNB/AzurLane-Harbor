"""Synthetic, offline weapon tests. No account data or cached public files needed."""
import json
import tempfile
import unittest
from unittest.mock import patch

import build_enemy_weapons as ew


def row(**fields):
    def value(v):
        if isinstance(v, list):
            return "{" + ", ".join(map(str, v)) + "}"
        return str(v)
    return "".join(f"\t{k} = {value(v)},\n" for k, v in fields.items())


class EnemyWeapons(unittest.TestCase):
    def setUp(self):
        self.weapons = {
            1: row(type=2, attack_attribute=1, damage=12, corrected=125, attack_attribute_ratio=100,
                   initial_over_heat=0, reload_max=750, bullet_ID=[8], barrage_ID=[3]),
            2: row(base=1, type=3, initial_over_heat=1, damage=24),
        }
        self.arcs = {
            3: row(primal_repeat=0, senior_repeat=14, delay=0, senior_delay=0.1, first_delay=0,
                   delta_delay=0, trans_ID=-1),
            4: row(base=3, primal_repeat=1, senior_repeat=99, delay=1, senior_delay=3, first_delay=0.3),
        }
        self.bullets = {8: row(type=1, damage_type=[1, 0.6, 0.2], ammo_type=1, random_damage_rate=0)}
        self.planes = {}
        self.tables = dict(weapon_property=self.weapons, barrage_template=self.arcs,
                           bullet_template=self.bullets, aircraft_template=self.planes)

    def decode(self, *keys):
        return ew.decode(keys, self.tables)

    def test_salvo_and_attribute_override(self):
        a = self.decode(1, 2, 2, 99)
        self.assertEqual(set(a), {1, 2})
        self.assertEqual(a[1]["shots"], [[12, 15, 125, 100, 1, 0.6, 0.2]])
        self.assertEqual(a[1]["delay"], 1.4)
        self.assertTrue(a[1]["preload"])
        self.assertFalse(a[2]["preload"])
        self.assertEqual(a[2]["attr"], 1)  # Torpedo using a cannon scaling attribute.
        self.assertEqual(a[2]["shots"][0][0], 24)

    def test_parallel_and_delayed_emission(self):
        self.weapons[5] = row(base=1, bullet_ID=[8, 8], barrage_ID=[3, 4])
        entry = self.decode(5)[5]
        self.assertEqual((entry["first"], entry["delay"]), (0, 497.3))
        self.assertEqual(entry["bullets"][1]["emit"], (1.3, 1, 2, 5, 100))
        self.assertEqual(entry["shots"][1][1], 200)

    def test_fire_requires_explicit_attachment(self):
        self.weapons[5] = row(base=1, type=19, bullet_ID=[9],
                              precast_param="{\n\t\ttime = 1,\n\t\talertTime = 2\n\t}")
        self.bullets[9] = row(base=8, type=2, attach_buff=(
            "{\n\t\t{\n\t\t\trant = 5000,\n\t\t\tbuff_id = 311\n\t\t}\n\t}"))
        entry = self.decode(5)[5]
        self.assertEqual(entry["first"], 2)
        self.assertEqual(entry["bullets"][0]["ignite"], 5000)
        self.bullets[9] = self.bullets[9].replace("311", "310")
        self.assertNotIn("ignite", self.decode(5)[5]["bullets"][0])

    def test_aircraft_payload_once_per_launch(self):
        self.weapons[5] = row(base=1, type=11, attack_attribute=4, bullet_ID=[], barrage_ID=[4])
        self.weapons[6] = row(base=1, attack_attribute=4)
        self.weapons[7] = row(type=4)
        self.planes[5] = row(weapon_ID=[6, 7], crash_DMG=308)
        result = json.loads(json.dumps(self.decode(5)[5]))
        self.assertEqual(result["planes"][0]["emit"], [1.3, 1, 2, 5, 100])
        self.assertEqual(result["planes"][0]["count"], 200)
        self.assertEqual(result["bullets"][0]["payload"], 6)
        self.assertEqual(result["shots"], [[12, 3000, 125, 100, 1, 0.6, 0.2]])
        self.planes[5] = row(weapon_ID=[6, 7, 99])
        self.assertEqual(self.decode(5), {})

    def test_reject_incomplete_or_unsupported(self):
        self.weapons[5] = row(base=1, type=4)
        self.weapons[6] = row(base=1, bullet_ID=[8, 9])
        self.weapons[7] = row(base=7)
        self.weapons[9] = row(base=1, barrage_ID=[])
        self.assertEqual(self.decode(5, 6, 7, 9), {})
        self.arcs[3] = self.arcs[3].replace("delta_delay = 0", "delta_delay = 0.1")
        self.assertEqual(self.decode(1), {})
        self.arcs[3] = self.arcs[3].replace("delta_delay = 0.1", "delta_delay = 0")
        self.bullets[8] = self.bullets[8].replace("type = 1,", "type = 5,")
        self.assertEqual(self.decode(1), {})

    def test_cache_isolation(self):
        def public(url):
            table = url.split("/")[-1][:-4]
            values = self.tables[table.removesuffix("_1").removesuffix("_2")]
            key = next(iter(values), 9)
            return f"_G.pg.base.{table}[{key}] = {{\n{values.get(key, '')}}}\n"

        with tempfile.TemporaryDirectory() as folder, patch.object(ew, "get", side_effect=public) as get:
            for region, rev in (("JP", "a"), ("JP", "a"), ("CN", "a"), ("CN", "b"), ("EN", "b")):
                self.assertIn(1, ew.build_weapons([1], rev * 40, region, folder))
            self.assertEqual(get.call_count, 4 * len(ew.TABLES))
            with self.assertRaises(ValueError):
                ew.build_weapons([1], "main", "JP", folder)
            with self.assertRaises(ValueError):
                ew.build_weapons([1], "a" * 40, "../", folder)


if __name__ == "__main__":
    unittest.main()
