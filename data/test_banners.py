"""Offline banner tests. Run python -B data/test_banners.py from Harbor."""
import datetime as dt
import json
from pathlib import Path
import unittest

import build_banners as b

META = {"version": "9.3.535", "revision": "a" * 40, "date": "2026-12-29"}
NOW = dt.datetime(2026, 12, 30, 4, 15, tzinfo=b.JST)
TIMER = '{ "timer", { {2026,12,16}, {0,0,0} }, { {2027,1,7}, {16,0,0} } }'
EVENT = "私の主人公へ"
# Includes two reward ships sharing the same event tag.
SHIPS = {
    80504: ("ノルマンディー", 6), 80205: ("ジョルジュ・レイグ", 5),
    970511: ("クレマンソー(META)", 5), 90115: ("カサール", 4),
    80110: ("ル・ファンタスク", 6), 90116: ("シュヴァリエ・ポール", 4)
}
PAIRS = "{ {805041,10000}, {802051,200}, {9705111,50}, {901151,250} }"
RATES = [
    "Uレア：1.2%", "SSレア：7%", "Sレア：12%", "レア：51%", "ノーマル：28.8%",
    "<color=#ff5e39>ノルマンディー</color>：1.2%(<color=#92fc63>up!</color>)", " ",
    "ジョルジュ・レイグ：2.0%(up!)", "クレマンソー（META）：0.5%", "カサール：2.5%(up!)"
]


def table(name, records):
    ids = ",".join(map(str, records))
    head = f"pg.{name}.all = {{{ids}}}\n"
    return head + "".join(f"\tpg.base.{name}[{i}] = {{\n{body}\n\t}}\n" for i, body in records.items())


def activity(pairs=PAIRS, rates=RATES, timer=TIMER, kind=1, material=10):
    tips = ",\n".join("\t\t\t\t" + json.dumps(s, ensure_ascii=False) for s in rates)
    return (f"\t\ttype = {kind},\n\t\tconfig_id = {material},\n\t\tconfig_data = {pairs},\n"
            f"\t\ttime = {timer},\n\t\tconfig_client = {{\n\t\t\trate_tip = {{\n{tips}\n\t\t\t}}\n\t\t}}")


def build(activities, now=NOW):
    tables = {
        b.ACTIVITIES: table("activity_template", activities),
        b.MATERIALS: table("ship_data_create_material", {
            10: '\t\ttype = 2,\n\t\tname = "期間限定",\n\t\trate_tip = {"安土：1.2%"}',
            7: '\t\ttype = 2,\n\t\tname = "小型艦・特別建造",'
        }),
        b.GROUPS: table("ship_data_group", {
            group: f'\t\tgroup_type = {group},\n\t\tdescription = {{"イベント：{EVENT}"}}'
            for group in SHIPS
        }),
        b.STATS: "".join(
            f'_G.pg.base.ship_data_statistics[{group}1] = {{\n\tname = "{name}",\n'
            f'\trarity = {rarity},\n\tid = {group}1,\n}}\n'
            for group, (name, rarity) in SHIPS.items()
        )
    }
    return b.build(META, tables, now)


class BannerTests(unittest.TestCase):
    def test_notice_and_non_pickup(self):
        result = build({51214: activity()})
        self.assertEqual(result["status"], "verified")
        pool, = result["pools"]
        self.assertEqual(pool["sourceKind"], "official")
        self.assertEqual(pool["end"], "2027-01-07T00:00:00+09:00")
        self.assertEqual(pool["configEnd"], "2027-01-07T16:00:00+09:00")
        self.assertTrue(pool["maintenanceEnd"])
        self.assertEqual([s["group"] for s in pool["ships"]], [80504, 80205, 970511, 90115])
        self.assertEqual([s["rate"] for s in pool["ships"]], [1.2, 2, .5, 2.5])
        self.assertEqual([s["pickup"] for s in pool["ships"]], [True, True, False, True])

    def test_independent_pools_and_unsupported(self):
        data = build({51214: activity(), 60000: activity(), 60001: activity(pairs="{}"),
                      60002: activity(material=7), 60003: activity(kind=55), 60004: activity(timer='"stop"'),
                      1000147: activity()})
        self.assertEqual([p["id"] for p in data["pools"]], [51214, 60000])
        self.assertEqual(data["pools"][1]["sourceKind"], "jp_config")
        self.assertEqual(data["pools"][1]["name"], EVENT)
        self.assertEqual([u["id"] for u in data["uncertain"]], [60001, 60002, 1000147])

    def test_no_partial_or_invalid_roster(self):
        for bad in [
            activity(pairs=PAIRS.replace("9705111", "9900001")),
            activity(pairs=PAIRS.replace("9705111,50", "9705111,55")),
            activity(rates=RATES[:-1]), activity(rates=RATES + ["未知艦：1%"]),
            activity(rates=RATES + [RATES[-1]]), activity(rates=RATES + ["?"]),
            activity(rates=[s.replace("(up!)", "") for s in RATES]),
            activity(rates=[s.replace("1.2%", "1.4%") for s in RATES]),
            activity(timer='"always"'), activity(pairs="{}")
        ]:
            with self.subTest(data=bad):
                data = build({51214: bad})
                self.assertEqual(data["status"], "unknown")
                self.assertFalse(data["pools"])
                self.assertTrue(data["uncertain"])

    def test_boundaries_in_server_time(self):
        for clock, expected in [
            ("2026-12-15T23:59:59+09:00", False), ("2026-12-16T23:59:59+09:00", False),
            ("2026-12-17T00:00:00+09:00", True), ("2027-01-06T14:59:59+00:00", True),
            ("2027-01-06T15:00:00+00:00", False), ("2027-01-07T16:00:00+09:00", False),
            ("2027-02-01T00:00:00+09:00", False)
        ]:
            with self.subTest(clock=clock):
                data = build({51214: activity()}, dt.datetime.fromisoformat(clock))
                self.assertEqual(bool(data["pools"]), expected)
                self.assertEqual(data["status"] == "verified", expected)

    def test_published_output(self):
        doc = json.loads(Path(b.__file__).with_name("banners.json").read_text(encoding="utf8"))
        checked = dt.datetime.fromisoformat(doc["checkedAt"])
        self.assertEqual(checked.utcoffset(), dt.timedelta(hours=9))
        self.assertEqual(bool(doc["pools"]), doc["status"] == "verified")
        for pool in doc["pools"]:
            self.assertLessEqual(dt.datetime.fromisoformat(pool["start"]), checked)
            self.assertLess(checked, dt.datetime.fromisoformat(pool["end"]))
            self.assertTrue(pool["ships"])
            self.assertEqual(len(pool["ships"]), len({s["group"] for s in pool["ships"]}))
            for ship in pool["ships"]:
                self.assertEqual(ship["template"] // 10, ship["group"])
                self.assertTrue(ship["name"])
                self.assertIsInstance(ship["pickup"], bool)


if __name__ == "__main__":
    unittest.main()
