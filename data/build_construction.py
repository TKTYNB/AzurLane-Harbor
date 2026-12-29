"""Build the standard JP construction pools from one public config revision.

Python 3.10+. Reads only the public catalog. Lua is parsed as text, never run.
"""
import argparse
import datetime as dt
import json
import re
from pathlib import Path

from build_catalog import get
from build_region import REGION, SERVER_TIME

HERE = Path(__file__).resolve().parent
REPO = "AzurLaneTools/AzurLaneLuaScripts"
API = f"https://api.github.com/repos/{REPO}/commits"
POOLS = {"小型艦建造": ("light", 2), "大型艦建造": ("heavy", 3), "特型艦建造": ("special", 1)}


def revision(sha):
    if sha:
        commit = json.loads(get(f"{API}/{sha}"))
    else:
        commit = json.loads(get(f"{API}?path={REGION}&per_page=1"))[0]
    version = re.search(rf"\[{REGION}\].*?->\s*([\d.]+)", commit["commit"]["message"])
    if not version or not re.fullmatch(r"[0-9a-f]{40}", commit["sha"]):
        raise ValueError("Expected a versioned JP update. Check its commit before publishing.")
    instant = dt.datetime.fromisoformat(commit["commit"]["committer"]["date"].replace("Z", "+00:00"))
    return {"version": version[1], "revision": commit["sha"],
            "date": instant.astimezone(SERVER_TIME).date().isoformat()}


def field(block, key):
    return int(re.search(rf"^\s*{key}\s*=\s*(\d+),", block, re.M)[1])


def pool_labels(title):
    if REGION == 'JP':
        return re.split("[、・]", title)
    if REGION == 'CN':
        if not title.startswith("进行") or not title.endswith("舰建造"):
            return []
        return [{"轻型":"小型艦建造","重型":"大型艦建造","特型":"特型艦建造"}.get(s,"") for s in title[2:-3].split("、")]
    if not title.lower().endswith(' construction'):
        return []
    labels = {'light':'小型艦建造', 'heavy':'大型艦建造', 'special':'特型艦建造'}
    return [labels.get(s.split()[0].lower(), '') for s in title.split('/')]


def parse_routes(text):
    groups = {pool: set() for pool, _ in POOLS.values()}
    for record in text.split("pg.base.ship_data_group[")[1:]:
        desc = record.partition("description = ")[2]
        if field(record, "hide") != 0:
            continue
        group = field(record, "group_type")
        for title, route in re.findall(r'^\t{4}"([^"\n]+)",\n(.*?)\n\t{3}\}', desc, re.M | re.S):
            labels = pool_labels(title)
            # projectName is a single navigation shortcut even for dual-pool ships.
            # Only the complete, visible pool label is authoritative for membership.
            if not labels or not all(label in POOLS for label in labels):
                continue
            if ('"GETBOAT"' not in route or not re.search(r"page = 1\b", route)
                    or not re.search(r"\n\s*0\s*$", route)):
                raise ValueError(f"Check conditions for {group} / {title}")
            for label in labels:
                groups[POOLS[label][0]].add(group)
    return groups


def build(meta, ships, costs, catalog):
    groups = parse_routes(ships)
    pools = {}
    for label, (key, idx) in POOLS.items():
        block = costs.split(f"pg.base.ship_data_create_material[{idx}] = {{", 1)[1].split("\n\t}", 1)[0]
        expected = {"JP":label[:-2],"CN":("特型舰","轻型舰","重型舰")[idx-1],
                    "EN":("Special Ship","Light Ship","Heavy Ship")[idx-1]}[REGION]
        if (f'name = "{expected}"' not in block or field(block, "type") != 1
                or field(block, "use_item") != 20001):
            raise ValueError(f"Unknown standard build cost for {key}")
        ids = groups[key]
        missing = ids.difference(map(int, catalog))
        if missing or len(ids) < 50:
            raise ValueError(f"Check {key} pool ({len(ids)}) and refresh catalog for {sorted(missing)}")
        pools[key] = {"groups": sorted(ids), "cubes": field(block, "number_1"),
                      "coins": field(block, "use_gold")}
    return {**meta, "region":REGION, "pools": pools}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--revision", help="Rebuild from a specific JP update commit")
    meta = revision(parser.parse_args().revision)
    root = f"https://raw.githubusercontent.com/{REPO}/{meta['revision']}/{REGION}/sharecfg/"
    data = build(meta, get(root + "ship_data_group.lua"), get(root + "ship_data_create_material.lua"),
                 json.loads((HERE / "catalog.json").read_text("utf8"))["ships"])
    (HERE / "construction.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", "utf8")
    print("JP", data["version"], data["date"], {k: len(p["groups"]) for k, p in data["pools"].items()})


if __name__ == "__main__":
    main()
