"""Build main campaign stages from one revision of the selected public region.

Lua is read as text. No account data or game service is needed.
"""
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import json
import re

from build_catalog import HERE, PUBLIC, get
from build_combat import read
from build_construction import revision
from build_event_rules import bundles, limits, literal
from build_region import REGION, SERVER_TIME

SOURCES = {
    "chapters": "sharecfgdata/chapter_template.lua",
    "enemies": "sharecfgdata/expedition_data_template.lua",
    "multiBoss": "sharecfg/chapter_model_multistageboss.lua",
    "types": "model/const/shiptype.lua",
}


def records(raw, table):
    pattern = rf"(?ms)^(\t?)(?:_G\.)?pg\.base\.{table}\[(\d+)\] = \{{(.*?)^\1\}}"
    for match in re.finditer(pattern, raw):
        yield int(match[2]), match[3]


def level_range(levels, ids):
    # Never display a partial range as the maximum if an expedition is unknown.
    values = [levels.get(key) for key in ids]
    if not values or any(type(v) is not int or v <= 0 for v in values):
        return None, []
    return max(values), [min(values), max(values)]


def main_stage(key, body):
    mode = read(body, "type")
    if mode not in (1, 2) or read(body, "act_id") != 0:
        return None
    hard = mode == 2
    chapter = read(body, "map") - (200 if hard else 0)
    if not 1 <= chapter < 100:
        return None  # Supply maps and special stages can also have act_id = 0.
    number = key - (10000 if hard else 0) - chapter * 100
    label = f"{chapter}-{number}"
    if (not 1 <= number <= 4 or read(body, "id") != key
            or read(body, "chapter_name").replace("–", "-") != label):
        raise ValueError(f"Unrecognized campaign map: {key}")
    return dict(id=key, chapter=chapter, hard=hard, stage=label, name=read(body, "name"))


def formations(body, groups):
    fleets = read(body, "group_num")
    layout = literal(body, "limitation")
    if fleets not in (1, 2) or (layout and len(layout) != fleets):
        raise ValueError("Unexpected number of surface fleets")
    if len(layout) == 1:
        layout.append([[0, 0, 0], [0, 0, 0]])
    support = read(body, "support_group_num")
    kind, types = None, []
    misc = dict(literal(body, "misc_arg"))
    if support:
        if "submarine_support" in misc:
            kind, types = "submarine", groups["qian"]
        else:
            kind, types = "carrier", groups["hang"]
    return dict(fleets=fleets, support=support, supportKind=kind, supportTypes=types,
                submarines=read(body, "submarine_num"), fog="fog" in misc,
                limits=limits(layout, groups), props=literal(body, "property_limitation"))


def battles(key, body, levels, multi):
    # Multi-stage bosses override the ordinary chapter's refresh counter.
    if key in multi:
        waves = literal(multi[key], "boss_refresh")
        bosses = literal(multi[key], "boss_expedition_id")
    else:
        waves = [read(body, "boss_refresh")]
        bosses = literal(body, "boss_expedition_id")
    if not waves or len(waves) != len(bosses) or any(type(w) is not int or w < 0 for w in waves):
        raise ValueError(f"Unrecognized boss sequence: {key}")
    weighted = literal(body, "expedition_id_weight_list")
    enemies = [row[0] for row in weighted if row[1] > 0]
    mob, mob_range = level_range(levels, enemies)
    boss, boss_range = level_range(levels, bosses)
    return dict(mobs=sum(waves), bossWaves=waves, bossCount=len(waves),
                battles=sum(waves) + len(waves), mobLevel=mob, bossLevel=boss,
                mobLevels=mob_range, bossLevels=boss_range)


def stages(data):
    groups = bundles(data["types"])
    levels = {key: read(body, "level") for key, body in
              records(data["enemies"], "expedition_data_template")}
    multi = dict(records(data["multiBoss"], "chapter_model_multistageboss"))
    rows = []
    for key, body in records(data["chapters"], "chapter_template"):
        row = main_stage(key, body)
        if not row:
            continue
        row.update(formations(body, groups))
        row.update(battles(key, body, levels, multi))
        row.update(recon=read(body,"avoid_require"), investigation=read(body,"investigation_ratio"),
                   avoid=read(body,"avoid_ratio"), ambush=bool(read(body,"is_ambush")),
                   airRaid=bool(read(body,"is_air_attack")))
        risk = literal(body, "risk_levels")
        if risk:
            row["risk"] = dict(max=risk[0][0], levels=risk, rate=read(body, "mitigation_rate"),
                               level=read(body, "mitigation_level"))
        row.update(entry=read(body, "oil"), caps=literal(body, "use_oil_limit") or [0, 0, 0],
                   unlockLevel=read(body, "unlocklevel"), air=read(body, "air_dominance"),
                   bestAir=read(body, "best_air_dominance"), ammo=read(body, "ammo_total"))
        rows.append(row)
    ids = {row["id"] for row in rows}
    if (len(rows) != len(ids) or len(rows) < 120 or not levels
            or not all(row["name"] and len(row["caps"]) == 3 for row in rows)):
        raise ValueError("Incomplete main campaign data")
    return sorted(rows, key=lambda row: row["id"])


def build():
    meta = revision(None)
    root = PUBLIC.replace("/main/", "/" + meta["revision"] + "/") + REGION + "/"
    sources = {key: root + path for key, path in SOURCES.items()}
    with ThreadPoolExecutor(4) as workers:
        data = dict(zip(sources, workers.map(get, sources.values())))
    sources["checks"] = root + "model/vo/chapter.lua"
    return dict(version=1, region=REGION, versionName=meta["version"], revision=meta["revision"],
                checkedAt=dt.datetime.now(SERVER_TIME).isoformat(timespec="seconds"),
                sources=sources, stages=stages(data))


if __name__ == "__main__":
    result = build()
    # update_static.py supplies an isolated data directory for each region.
    folder = HERE
    if REGION != "JP" and (HERE.parent / "profiles.py").is_file():
        folder = HERE / "regions" / REGION
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / "campaign.json"
    pending = target.with_suffix(".pending")
    try:
        pending.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf8")
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)
    print(REGION, result["versionName"], len(result["stages"]), "campaign stages")
