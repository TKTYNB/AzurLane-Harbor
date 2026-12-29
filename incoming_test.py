"""Offline fixture for the optional armor field in combat.json."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent / "data"))
from build_combat import ship_tables


class Armor(unittest.TestCase):
    def test_template_and_inherited_armor(self):
        stub = (
            "\tattrs = {1,2,3},\n\tattrs_growth = {0,0,0},\n"
            "\tbase_list = {1,1,1},\n\tequipment_proficiency = {1,1,1},\n\ttype = 1,\n"
        )
        data = {
            "ship_data_statistics": {
                1: stub + "\tarmor_type = 1,",
                2: "\tbase = 1,",
                3: "\tbase = 1,\n\tarmor_type = 3,",
                4: stub,
            },
            "ship_data_template": {},
            "ship_data_blueprint": {},
            "ship_data_strengthen": {},
            "transform_data_template": {},
            "ship_meta_repair": {},
            "ship_meta_repair_effect": {},
            "ship_strengthen_meta": {},
        }
        rows, *_ = ship_tables(data, {"templates": ["1", "2", "3", "4"]})
        self.assertEqual([rows[n]["armor"] for n in (1, 2, 3, 4)], [1, 1, 3, None])


if __name__ == "__main__":
    unittest.main()
