"""Public fixtures only. Run python -B data/test_event_rules.py."""
import datetime as dt
import json
import unittest

from build_event_rules import HERE, activity_windows, limits, literal


class EventRulesTest(unittest.TestCase):
    def test_windows(self):
        raw = """
\tpg.base.activity_template[12] = {
\t\ttype = 12,
\t\tconfig_data = {
\t\t\t1001,
\t\t\t1002
\t\t},
\t\ttime = {
\t\t\t"timer",
\t\t\t{{2026,12,16},{0,0,0}},
\t\t\t{{2027,1,7},{16,0,0}}
\t\t}
\t}
"""
        now = dt.datetime(2026, 12, 30, tzinfo=dt.timezone(dt.timedelta(hours=9)))
        window = activity_windows(raw, now)
        self.assertEqual(window[12, 1002][1], "2027-01-07T16:00:00+09:00")
        self.assertFalse(activity_windows(raw, now + dt.timedelta(days=90)))
        self.assertFalse(activity_windows(raw.replace('"timer"', '"stop"'), now))
        self.assertFalse(activity_windows(raw.replace("type = 12", "type = 2"), now))

    def test_limits(self):
        self.assertEqual(limits([], {}), [[] for _ in range(12)])
        row = [[["zhan", 0, 0], [3, 0, 0]], [[0, 0, 0], [2, "qianpaiquzhu", 0]]]
        parsed = limits(row, {"zhan": [4, 5], "qianpaiquzhu": [1, 20]})
        self.assertEqual(parsed[3], [3])
        self.assertEqual(parsed[10], [1, 20])
        with self.assertRaises(ValueError):
            limits(row[:1], {})
        with self.assertRaises(KeyError):
            limits(row, {})
        with self.assertRaises(ValueError):
            literal("\tlimitation = os.execute('never')", "limitation")

    def test_reference(self):
        data = json.loads((HERE / "event_rules.json").read_text("utf8"))
        self.assertEqual(data["version"], 1)
        rows = data["regions"][data["region"]]
        for stage in rows:
            self.assertEqual(len(stage["limits"]), 12)
            self.assertEqual(len(stage["caps"]), 3)
            self.assertTrue(stage["start"] < stage["end"])
            if stage["id"] == 2080026:
                self.assertEqual(stage["props"], [["level", 1, 100], ["cannon", 1, 1600], ["dodge", 1, 800]])
                self.assertEqual(stage["caps"], [35, 47, 16])
                self.assertEqual(stage["mobs"], 6)
                self.assertEqual(stage["entry"], 10)


if __name__ == "__main__":
    unittest.main()
