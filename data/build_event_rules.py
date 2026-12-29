"""Build two-fleet event rules for a single public region. Never evaluate Lua."""
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import json
import re

from build_catalog import HERE, PUBLIC, get
from build_combat import getter, read
from build_construction import revision

from build_region import REGION, SERVER_TIME

ROOT = PUBLIC + REGION + "/"
STATS = ("dodge", "antiaircraft", "durability", "antisub")
ATTR_IDS = (8, 3, 0, 11)
SOURCES = {
    "activities": "sharecfg/activity_template.lua",
    "chapters": "sharecfgdata/chapter_template.lua",
    "types": "model/const/shiptype.lua",
    "checks": "model/vo/chapter.lua",
    "operators": "model/const/attributetype.lua",
}
DATA = ("ship_data_statistics", "equip_data_statistics", "equip_data_template",
        "spweapon_data_statistics")
CONFIG = ("transform_data_template",)


def literal(body, key):
    """Top-level fields in activity and chapter rows have one or two indents."""
    match = re.search(r'(?m)^(\t{1,2})' + key + r' = (\{\}|\{\n[\s\S]*?\n\1\})', body)
    if not match:
        raise ValueError("Missing literal field " + key)
    return json.loads(match[2].replace("{", "[").replace("}", "]"))


def activity_windows(raw, now):
    timers = {}
    records = re.findall(r"(?ms)^\tpg\.base\.activity_template\[(\d+)\] = \{(.*?)^\t\}", raw)
    if not records:
        raise ValueError("Missing activity list")
    for key, body in records:
        if read(body, "type") != 12 or '\n\t\ttime = {\n\t\t\t"timer",' not in body:
            continue
        timer = literal(body, "time")
        if len(timer) != 3:
            continue
        start, end = (dt.datetime(*date, *time, tzinfo=now.tzinfo) for date, time in timer[1:])
        # Retain recent examples for planning. The UI independently marks closed stages.
        if end <= start or end < now - dt.timedelta(days=45) or start > now + dt.timedelta(days=30):
            continue
        for stage in literal(body, "config_data"):
            if isinstance(stage, int):
                timers[int(key), stage] = (start.isoformat(), end.isoformat())
    return timers


def bundles(raw):
    names = dict(re.findall(r"(?m)^slot0\.(\w+) = (\d+)$", raw))
    section = raw.partition("slot0.BundleList = {")[2].partition("\n}")[0]
    groups = {}
    for key, body in re.findall(r"(\w+) = \{([^}]+)\}", section):
        groups[key] = [int(names[name]) for name in re.findall(r"slot0\.(\w+)", body)]
    if not groups.get("zhan") or not groups.get("hang"):
        raise ValueError("Unrecognized ship classes")
    return groups


def limits(rows, groups):
    if not rows:
        return [[] for _ in range(12)]
    if len(rows) != 2 or any(len(f) != 2 or any(len(side) != 3 for side in f) for f in rows):
        raise ValueError("Unrecognized fleet layout")
    result = []
    for team in rows:
        for side in team:
            for item in side:
                if isinstance(item, str):
                    result.append(groups[item])
                else:
                    result.append([item] if item else [])
    return result


def chapters(raw, windows, types):
    result = []
    rows = re.finditer(r"(?ms)^_G\.pg\.base\.chapter_template\[(\d+)\] = \{(.*?)^\}", raw)
    count = 0
    for row in rows:
        count += 1
        key, body = int(row[1]), row[2]
        act = read(body, "act_id")
        period = windows.get((act, key))
        if not period or read(body, "group_num") != 2:
            continue
        props = literal(body, "property_limitation")
        caps = literal(body, "use_oil_limit") or [0, 0, 0]
        entry, mobs = read(body, "oil"), read(body, "boss_refresh")
        if (len(caps) != 3 or key != read(body, "id") or not isinstance(entry, int)
                or not isinstance(mobs, int) or any(len(p) < 3 for p in props)):
            raise ValueError(f"Invalid stage data {key}")
        result.append(dict(id=key, activity=act, stage=read(body, "chapter_name"),
                           name=read(body, "name"), start=period[0], end=period[1],
                           entry=entry, mobs=mobs, caps=caps, props=props,
                           limits=limits(literal(body, "limitation"), types)))
    if not count or (windows and not result):
        raise ValueError("Missing two-fleet chapter data")
    return sorted(result, key=lambda x: (x["start"], x["id"]))


def download(key, root=ROOT):
    if key in SOURCES:
        return key, get(root + SOURCES[key])
    directory = "sharecfg" if key in CONFIG else "sharecfgdata"
    raw = get(f"{root}{directory}/{key}.lua")
    pieces = re.split(r"(?m)^\t?(?:_G\.)?pg\.base\." + key + r"\[(\d+)\] = \{\n", raw)
    if len(pieces) < 3:
        raise ValueError("Missing table " + key)
    return key, {int(i): row for i, row in zip(pieces[1::2], pieces[2::2])}


def extras(data, catalog):
    """Only panel attributes missing from the existing combat database."""
    stats = getter(data["ship_data_statistics"])
    ships, retro = {}, {}
    for key in catalog["templates"]:
        values = [stats(int(key), attr) or [] for attr in ("attrs", "attrs_growth", "attrs_growth_extra")]
        if len(values[0]) < 12 or len(values[1]) < 12:
            continue
        ships[key] = [[v[i] if len(v) > i else 0 for v in values] for i in ATTR_IDS]
    for key, row in data["transform_data_template"].items():
        part = row.partition("\n\t\teffect = ")[2].partition("\n\t\tship_id =")[0]
        levels = []
        for block in re.findall(r"\{([^{}]*)\}", part):
            change = dict(re.findall(r"(\w+) = (-?[\d.]+)", block))
            levels.append([float(change.get(k, 0)) for k in STATS])
        if any(any(group) for group in levels):
            retro[key] = levels

    def equipment(augment):
        template = "spweapon" if augment else "equip"
        values = getter(data[template + "_data_statistics"])
        levels = values if augment else getter(data["equip_data_template"])
        table = {}
        for key, base in catalog[template + "_base"].items():
            i = int(key)
            level = levels(i, "level")
            if not level:
                continue
            points = [0] * len(STATS)
            indices = []
            for n in ("1", "2", "3"):
                attr = values(i, "attribute_" + n)
                index = STATS.index(attr) if attr in STATS else -1
                indices.append(index)
                if index >= 0:
                    points[index] += int(values(i, "value_" + n) or 0)
            if any(points) or (augment and max(indices) >= 0):
                table.setdefault(base, {})[level - 1] = points + (indices[:2] if augment else [])
        return table

    return dict(keys=STATS, ships=ships, retro=retro, equipment=equipment(False),
                augments=equipment(True))


def schedule():
    # Pin all inputs to one public revision, even if a release lands mid-download.
    meta = revision(None)
    root = ROOT.replace('/main/', '/' + meta['revision'] + '/')
    now = dt.datetime.now(SERVER_TIME)
    with ThreadPoolExecutor(3) as workers:
        data = dict(workers.map(lambda key: download(key, root), ('activities', 'chapters', 'types')))
    windows = activity_windows(data["activities"], now)
    rows = chapters(data["chapters"], windows, bundles(data["types"]))
    result = dict(version=1, region=REGION, built=now.date().isoformat(), regions={REGION: rows},
                  checkedAt=now.isoformat(timespec='seconds'), revision=meta['revision'],
                  versionName=meta['version'], sources={k: root + path for k, path in SOURCES.items()})
    return result, data, now


def panel():
    catalog = json.loads((HERE / "catalog.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(5) as workers:
        data = dict(workers.map(download, DATA + CONFIG))
    stats = extras(data, catalog)
    if len(stats["ships"]) < 3000 or not stats["equipment"]:
        raise ValueError("Incomplete event panel data")
    return stats


def build():
    result, _, _ = schedule()
    result["stats"] = panel()
    return result


if __name__ == "__main__":
    result = build()
    target = HERE / "event_rules.json"
    pending = target.with_suffix(".pending")
    try:
        pending.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)
    print(REGION, len(result["regions"][REGION]), "stages,", len(result["stats"]["ships"]), "templates")
