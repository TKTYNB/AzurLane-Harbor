"""Offline checks for the Windows event engine. Synthetic fleets only."""
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from trials import compile_engine, HIDDEN


def hit(t, damage, back=False, **options):
    return dict(t=t, back=back, targets=[dict(damage=damage, **options)] * 6)


def fight(*attacks, **options):
    ships = [dict(hp=100), None, None, dict(hp=100), None, None]
    return dict(dict(team=0, duration=12, boss=True, hp=100, ships=ships, incoming=attacks,
                     outgoing=[dict(t=10, ship=0, damage=100, kind="gun")]), **options)


@unittest.skipUnless(os.name == "nt", "Requires the Windows .NET Framework compiler")
class Trials(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.exe = Path(tmp.name) / "trials.exe"
        compile_engine(ROOT / "BattleTrials.cs", cls.exe)

    def run_model(self, *fights, invalid=False, **options):
        payload = dict(dict(seed=19, trials=10, fights=fights), **options)
        run = subprocess.run([self.exe], input=json.dumps(payload).encode(), capture_output=True,
                             timeout=30, creationflags=HIDDEN)
        report = json.loads(run.stdout.decode("utf-8-sig"))
        self.assertEqual(run.returncode, int(invalid), report)
        self.assertEqual("error" in report, invalid)
        for row in report.get("rows", []):
            self.assertEqual(row["reached"], sum(row[k] for k in ("cleared", "flagshipLost", "frontLost", "timeouts")))
        return report

    def test_persistent_hp_and_stop_after_loss(self):
        result = self.run_model(fight(hit(2, 65)), fight(hit(3, 45), team=1), fight(hit(4, 35)), fight())
        a, b, c, d = result["rows"]
        self.assertEqual((a["leadP10"], b["leadP10"], c["leadP10"]), (.35, .55, 0))
        self.assertEqual((c["frontLost"], c["meanTime"], d["reached"], d["meanTime"]), (10, 4, 0, None))
        self.assertEqual(result["clears"], 0)
        raid = self.run_model(fight(raidMax=.1))["rows"][0]
        self.assertTrue(0 < raid["meanTaken"] < 10)

    def test_hits_loss_and_deadline(self):
        for f in (fight(boss=False), fight(outgoing=[dict(ship=0, t=1, damage=190, kind="torpedo")]),
                  fight(outgoing=[dict(ship=3, t=12.1, damage=300)])):
            timed, later = self.run_model(f, fight())["rows"]
            self.assertEqual((timed["timeouts"], later["reached"]), (10, 0))
        exact = fight(hit(12, 100, True), hit(1, 0, True, hit=0), outgoing=[dict(ship=0, t=12, damage=100)])
        self.assertEqual(self.run_model(exact)["clears"], 10)
        self.assertEqual(self.run_model(fight(hit(3, 100, True)))["rows"][0]["flagshipLost"], 10)
        # Expected 60 from 100 on a hit at 50% hit / 40% crit, with a 1.5x crit.
        # Only critical hits exceed 125 HP, so about 20% should clear.
        f = fight(hp=125, outgoing=[dict(ship=0, t=0, damage=60, hit=.50, crit=.4)])
        one = self.run_model(f, trials=10000)
        two = self.run_model(f, trials=10000)
        self.assertEqual(one["rows"], two["rows"])
        self.assertTrue(1800 < one["clears"] < 2200)

    def test_first_aid_pearl_and_damage_control(self):
        f = fight(hit(1, 82), hit(2, 14))
        f["ships"][3]["firstAidSource"] = 0
        self.assertAlmostEqual(self.run_model(f)["rows"][0]["leadP10"], .19)
        f = fight(hit(2, 25, True), hit(4, 110))
        f["ships"][3]["emergency"] = "pearl"
        f["ships"][4] = dict(hp=100)
        self.assertEqual(self.run_model(f, frontWeights=[1, 0, 0])["rows"][0]["flagshipP10"], .85)
        f = fight(hit(1, 110), hit(5, 500))
        f["ships"][3]["emergency"] = "damageControl"
        self.assertEqual(self.run_model(f)["rows"][0]["meanTime"], 9)
        f["outgoing"][0]["t"] = 8.99
        self.assertEqual(self.run_model(f)["rows"][0]["leadP10"], .01)

    def test_heals_and_exposure(self):
        f = fight(hit(1, 80), heals=[dict(t=2, scope="lowest", ratio=.2, ship=0, sourceHp=True)])
        f["ships"][0]["hp"] = 200
        self.assertAlmostEqual(self.run_model(f)["rows"][0]["leadP10"], .60)
        f = fight(hit(1, 150, True), exposeStart=1, exposeEnd=2)
        f["ships"][1] = dict(hp=100)
        exposed = self.run_model(f, trials=4000)["rows"][0]
        f["exposeEnd"] = 1
        concealed = self.run_model(f, trials=4000)["rows"][0]
        self.assertGreater(exposed["flagshipLost"] - concealed["flagshipLost"], 450)

    def test_invalid_shapes(self):
        for f in [fight(ships=[None]), fight(dict(t=1, back=True, targets=[])),
                  fight(outgoing=[dict(t=1, ship=6, damage=12)]),
                  fight(heals=[dict(t=1, ship=0, scope="target", target=-1)])]:
            self.run_model(f, invalid=True)
        self.run_model(fight(), invalid=True, trials=10001)

    def test_benchmark(self):
        f = fight(*(hit(i/10, 1, i % 3 == 0, hit=.75, crit=.1) for i in range(600)),
                  duration=60, hp=100000,
                  outgoing=[dict(t=i/10, ship=i % 6, damage=100, hit=.8, crit=.2,
                                 kind="torpedo" if i % 5 == 0 else "gun") for i in range(600)],
                  ships=[dict(hp=10000) for _ in range(6)])
        result = self.run_model(f, trials=10000)
        self.assertEqual(result["rows"][0]["timeouts"], 10000)
        print("10,000 trials, 1,200 batches per fight, simulation only: %.1f ms" % result["elapsedMs"])


if __name__ == "__main__":
    unittest.main()
