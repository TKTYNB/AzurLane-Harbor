"""Resolve campaign encounters from public Lua literals. Never execute the files."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
from functools import lru_cache
import json
import math
from pathlib import Path
import re

from build_campaign import SOURCES as MAP_SOURCES, main_stage, records
from build_catalog import HERE, PUBLIC, get
from build_combat import read
from build_construction import revision
from build_event_rules import literal
from build_region import REGION, SERVER_TIME

SOURCES = {key: MAP_SOURCES[key] for key in ("chapters", "enemies", "multiBoss")}
SOURCES["templates"] = "sharecfgdata/enemy_data_statistics.lua"
STATS = dict(hp="durability", eva="dodge", aa="antiaircraft", hit="hit", luck="luck",
             fp="cannon", trp="torpedo", avi="air", rld="reload", asw="antisub")
ARMOR = {1: "light", 2: "medium", 3: "heavy"}


def encounters(data, selected):
    """Keep the expedition and dungeon separate, including multi-boss ordering."""
    multi = dict(records(data["multiBoss"], "chapter_model_multistageboss"))
    expeditions = dict(records(data["enemies"], "expedition_data_template"))
    stages = {}
    for key, body in records(data["chapters"], "chapter_template"):
        if selected and key not in selected:
            continue
        stage = main_stage(key, body)
        if not stage:
            continue
        mobs = [(row[0], row[1], 0) for row in literal(body, "expedition_id_weight_list") if row[1] > 0]
        bosses = literal(multi.get(key, body), "boss_expedition_id")
        fights = []
        for eid, weight, battle in mobs + [(eid, None, i) for i, eid in enumerate(bosses, 1)]:
            info = expeditions.get(eid, "")
            dungeon, level = read(info, "dungeon_id"), read(info, "level")
            if not dungeon or not level:
                raise ValueError(f"Unknown expedition {eid} on stage {key}")
            fights.append(dict(expedition=eid, expeditionName=read(info, "name"), dungeon=dungeon,
                               weight=weight, battle=battle, level=level))
        stages[key] = (stage, fights)
    if not stages or (selected and set(selected) != set(stages)):
        raise ValueError("Unknown main campaign stage")
    return stages


def entries(text, field):
    """Only direct array children. In particular, never borrow a sibling's bossData."""
    table = re.search(r"(?ms)^(\t+)" + field + r" = \{\n(.*?)^\1\}", text)
    if not table:
        return
    indent = table[1] + "\t"
    for entry in re.finditer(r"(?ms)^" + indent + r"\{\n(.*?)^" + indent + r"\}", table[2]):
        # Normalize the direct fields to two tabs for build_combat.read.
        yield re.sub("(?m)^" + indent + "\t", "\t\t", entry[1])


def spawns(raw):
    """Static spawns only. Reinforcements and airFighter are separate mechanics."""
    for stage in entries(raw, "stages"):
        for wave in entries(stage, "waves"):
            for unit in entries(wave, "spawn"):
                enemy = read(unit, "monsterTemplateID")
                if not enemy:
                    continue
                phases = []
                for phase in entries(unit, "phase"):
                    fields = {k: read(phase, k) for k in ("index", "switchType", "switchTo", "switchParam")}
                    phases.append(dict(fields, add=read(phase, "addWeapon", []),
                                       remove=read(phase, "removeWeapon", [])))
                weapons = sorted({w for p in phases for w in p["add"]})
                yield dict(id=enemy, boss=bool(re.search(r"(?m)^\t\tbossData = \{", unit)),
                           wave=read(wave, "waveIndex"), stageIndex=read(stage, "stageIndex"),
                           override=read(unit, "level"), phases=phases, phaseWeapons=weapons)


def panels(raw):
    """Resolve overrides through base templates before applying SetEnemyAttr."""
    rows = dict(records(raw, "enemy_data_statistics"))

    @lru_cache(None)
    def panel(key, level):
        chain = {}
        current = key
        while current:
            if current in chain or current not in rows:
                raise ValueError(f"Invalid enemy template chain for {key}")
            chain[current] = rows[current]
            current = read(rows[current], "base")

        def value(field):
            for body in chain.values():
                result = read(body, field)
                if result is not None:
                    return result
            raise ValueError(f"Missing {field} for enemy {key}")

        result = dict(name=value("name"), type=value("type"), armor=ARMOR.get(value("armor_type")),
                      level=level, weapons=value("equipment_list"))
        for attr, field in STATS.items():
            amount = value(field) + value(field + "_growth") * (level - 1) / 1000
            result[attr] = math.ceil(amount) if attr == "hp" else round(amount, 6)
        return result

    return panel


def resolve(stage, fights, dungeons, panel):
    mobs, bosses = [], []
    for fight in fights:
        is_boss = bool(fight["battle"])
        seen = {}
        for enemy in dungeons[fight["dungeon"]]:
            if is_boss and not enemy["boss"]:
                continue
            level = enemy["override"] if enemy["override"] is not None else fight["level"]
            key = (enemy["id"], level, enemy["stageIndex"], enemy["wave"], json.dumps(enemy["phases"]))
            if key in seen:
                seen[key]["count"] += 1
                continue
            ship = panel(enemy["id"], level)
            seen[key] = {**fight, **enemy, **ship, "count": 1}
        if is_boss and not seen:
            raise ValueError(f"No explicit bossData in dungeon {fight['dungeon']}")
        (bosses if is_boss else mobs).extend(seen.values())
    if not mobs or not bosses:
        raise ValueError(f"Incomplete campaign enemies for {stage['id']}")
    return dict(stage, mob=mobs, boss=bosses)


def build(selected=None, sha=None, version_name=None, cache_dir=None):
    from build_enemy_weapons import build_weapons
    if not sha:
        meta = revision(None)
        sha, version_name = meta["revision"], meta["version"]
    if not re.fullmatch("[0-9a-f]{40}", sha):
        raise ValueError("Expected a full public data revision")
    root = PUBLIC.replace("/main/", f"/{sha}/") + REGION + "/"

    def fetch(path):
        if not cache_dir:
            return get(root + path)
        file = Path(cache_dir) / REGION / sha / path
        if file.is_file():
            return file.read_text(encoding="utf8")
        text = get(root + path)
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text(text, encoding="utf8", newline="\n")
        return text

    with ThreadPoolExecutor(8) as workers:
        data = dict(zip(SOURCES, workers.map(fetch, SOURCES.values())))
        maps = encounters(data, selected)
        ids = sorted({row["dungeon"] for _, fights in maps.values() for row in fights})
        paths = [f"gamecfg/dungeon/{key}.lua" for key in ids]
        panel = panels(data["templates"])
        dungeons = {i: list(spawns(raw)) for i, raw in zip(ids, workers.map(fetch, paths))}
    stages = {k: resolve(stage, fights, dungeons, panel) for k, (stage, fights) in maps.items()}
    weapon_ids = {w for stage in stages.values() for group in ("mob", "boss")
                  for enemy in stage[group] for w in enemy["weapons"] + enemy["phaseWeapons"]}
    weapons = build_weapons(weapon_ids, sha, region=REGION, cache_dir=cache_dir)
    sources = {k: root + path for k, path in SOURCES.items()}
    sources.update(dungeons=root + "gamecfg/dungeon/{id}.lua",
                   attributes=root + "mod/battle/data/battleattr.lua")
    return dict(version=1, region=REGION, revision=sha, versionName=version_name or sha[:12],
                checkedAt=dt.datetime.now(SERVER_TIME).isoformat(timespec="seconds"),
                sources=sources, stages=stages, weapons=weapons)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--stage", type=int, action="extend", nargs="+", help="Campaign id(s), default all")
    parser.add_argument("--cache-dir", type=Path, help="Cache public files by region and revision")
    parser.add_argument("--revision", help="Pinned public Lua commit, skips the GitHub API")
    parser.add_argument("--version-name", help="Version label for a pinned commit")
    args = parser.parse_args()
    folder = HERE
    if REGION != "JP" and (HERE.parent / "profiles.py").is_file():
        folder = HERE / "regions" / REGION
    campaign = folder / "campaign.json"
    if args.revision and not args.version_name and campaign.is_file():
        meta = json.loads(campaign.read_text(encoding="utf8"))
        if meta.get("revision") == args.revision and meta.get("region") == REGION:
            args.version_name = meta.get("versionName")
    result = build(args.stage, args.revision, args.version_name, args.cache_dir)
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / "enemies.json"
    pending = target.with_suffix(".pending")
    try:
        pending.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)
    print(REGION, result["versionName"], len(result["stages"]), "stages,", len(result["weapons"]), "weapons")


if __name__ == "__main__":
    main()
