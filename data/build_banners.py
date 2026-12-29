"""Build limited construction banners from one regional revision.

No account or local catalog is read. Lua tables are parsed as text only.
Run python -B data/build_banners.py from Harbor or a staged update directory.
"""
import datetime as dt
import json
import re
import unicodedata
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
from pathlib import Path

from build_catalog import get
from build_region import REGION, SERVER_TIME
from build_construction import REPO, revision

HERE = Path(__file__).resolve().parent
JST = dt.timezone(dt.timedelta(hours=9))  # JP fixtures use this even in regional builds.
SERVER_TZ = SERVER_TIME
ACTIVITIES = "sharecfg/activity_template.lua"
MATERIALS = "sharecfg/ship_data_create_material.lua"
STATS = "sharecfgdata/ship_data_statistics.lua"
GROUPS = "sharecfg/ship_data_group.lua"
# The notice only confirms event dates, not exact maintenance boundaries.
NOTICE = {
    51214: {
        "title": {"cn": "致我的主角", "jp": "私の主人公へ", "en": "To You, My Hero"},
        "dates": ("2026-12-16", "2027-01-07"),
        "ships": {80504: (1.2, True), 80205: (2, True), 970511: (.5, False), 90115: (2.5, True)},
        "source": "https://azurlane.jp/news/777",
    }
}
LIMITED_NAMES = {"期間限定", "限时建造", "小型艦・期間限定", "Limited Build", "Limited Build – Light", "轻型限时建造"}
RARITIES = {"Uレア", "SSレア", "Sレア", "レア", "ノーマル", "海上传奇舰船", "超稀有舰船", "精锐舰船", "稀有舰船", "普通舰船", "UltraRare", "SuperRare", "Elite", "Rare", "Common"}
TRIPLE = r'\{\s*(\d+),\s*(\d+),\s*(\d+)\s*\}'
INSTANT = r'\{\s*' + TRIPLE + r',\s*' + TRIPLE + r'\s*\}'
TIMER = re.compile(r'^\t\ttime = \{\s*"timer",\s*' + INSTANT + r',\s*' + INSTANT + r'\s*\}', re.M)


def records(text, table):
    """Reject truncated/config-format changes instead of publishing half a pool."""
    header = re.search(r'pg\.' + table + r'\.all = \{([\d,\s]+)\}', text)
    rows = re.findall(r'^\tpg\.base\.' + table + r'\[(\d+)\] = \{(.*?)^\t\}$', text, re.S | re.M)
    declared = re.findall(r'\d+', header[1]) if header else []
    if not rows or len(set(declared)) != len(rows) or sorted(declared) != sorted(i for i, _ in rows):
        raise ValueError("Incomplete " + REGION + " " + table)
    return {int(i): body for i, body in rows}


def field(row, key):
    match = re.search(r'^\t{1,2}' + key + r' = (\d+),?$', row, re.M)
    if not match:
        raise ValueError("missing_" + key)
    return int(match[1])


def label(row):
    match = re.search(r'^\t{1,2}name = "([^"\n]+)",?$', row, re.M)
    if not match:
        raise ValueError("missing_name")
    return match[1]


def schedule(row):
    match = TIMER.search(row)
    if not match:
        raise ValueError("unknown_schedule")
    parts = tuple(map(int, match.groups()))
    start = dt.datetime(*parts[:6], tzinfo=SERVER_TZ)
    end = dt.datetime(*parts[6:], tzinfo=SERVER_TZ)
    if start >= end:
        raise ValueError("bad_schedule")
    return start, end


def interval(start, end):
    # Many client timers use midnight and 16:00, while maintenance closes
    # construction earlier. Avoid positive claims on uncertain boundary days.
    first = dt.datetime.combine(start.date() + dt.timedelta(days=1), dt.time(), SERVER_TZ)
    maintenance = dt.time() < end.time() < dt.time(23, 59)
    until = dt.datetime.combine(end.date(), dt.time(), SERVER_TZ) if maintenance else end
    return first, until, maintenance


def normalize(name):
    return re.sub(r'\s+', '', unicodedata.normalize("NFKC", name))


def advertised(row):
    """Read only the event-specific rate_tip, never the reusable material's old list."""
    match = re.search(r'^\t\t\trate_tip = \{(.*?)^\t\t\t\}', row, re.M | re.S)
    if not match:
        raise ValueError("missing_rates")
    names, rarities = {}, {}
    for raw in match[1].splitlines():
        if not raw.strip():
            continue
        text = json.loads(raw.strip().removesuffix(','))
        if not isinstance(text, str):
            raise ValueError("unrecognized_rate")
        text = normalize(re.sub(r'</?color(?:=#[0-9a-fA-F]+)?>', '', text))
        if not text:
            continue
        rate = re.fullmatch(r'([^:]+):(\d+(?:\.\d+)?)%(\(up!\))?', text, re.I)
        if not rate or not 0 < Decimal(rate[2]) <= 100:
            raise ValueError("unrecognized_rate")
        name, value, pickup = rate[1], Decimal(rate[2]), bool(rate[3])
        if name in names or name in rarities:
            raise ValueError("duplicate_rate")
        if name in RARITIES:
            rarities[name] = value
        else:
            names[name] = value, pickup
    if not names:
        raise ValueError("empty_rates")
    return names, rarities


def templates(row):
    match = re.search(r'^\t\tconfig_data = (\{[\d,\s{}]*\})[,]?$', row, re.M)
    if not match:
        raise ValueError("missing_templates")
    pairs = json.loads(match[1].replace('{', '[').replace('}', ']'))
    if not isinstance(pairs, list) or not pairs:
        raise ValueError("incomplete_templates")
    for pair in pairs:
        if not isinstance(pair, list) or len(pair) != 2 or not all(isinstance(n, int) and n > 0 for n in pair):
            raise ValueError("incomplete_templates")
    return pairs


def ship_list(row, statistics, groups):
    named, rarities = advertised(row)
    ships, seen = [], set()
    for template, weight in templates(row):
        body = statistics.get(template)
        group = template // 10
        if not body or field(body, "id") != template or template % 10 != 1 or group not in groups:
            raise ValueError("unmapped_template")
        name, rarity = label(body), field(body, "rarity")
        if group in seen or normalize(name) not in named:
            raise ValueError("roster_mismatch")
        seen.add(group)
        rate, pickup = named.pop(normalize(name))
        # 10000 is the UR slot's internal share, not a 100% per-build rate.
        if weight == 10000:
            if rarity != 6 or rate != rarities.get({"JP":"Uレア","CN":"海上传奇舰船","EN":"UltraRare"}[REGION]):
                raise ValueError("unknown_ur_share")
        elif rate * 100 != weight:
            raise ValueError("rate_mismatch")
        ships.append(dict(group=group, template=template, name=name, rarity=rarity,
                          pickup=pickup, rate=float(rate)))
    if named:
        raise ValueError("unmapped_rate")
    return ships


def pool_for(activity, row, start, end, materials, statistics, groups, config_url):
    material_id = field(row, "config_id")
    material = materials.get(material_id)
    if (not material or field(material, "type") != 2 or label(material) not in LIMITED_NAMES
            or activity >= 1_000_000 or 'pickup_list =' in row or 'pickup_num =' in row):
        raise ValueError("conditional_or_other_pool")
    ships = ship_list(row, statistics, groups)
    notice = NOTICE.get(activity) if REGION=="JP" else None
    if notice:
        roster = {s["group"]: (s["rate"], s["pickup"]) for s in ships}
        dates = (start.date().isoformat(), end.date().isoformat())
        if roster != notice["ships"] or dates != notice["dates"]:
            raise ValueError("notice_mismatch")
        title, source = notice["title"], notice["source"]
    else:
        # Event metadata is useful for labels only. It can also list reward-only ships.
        events = [re.findall(r'"イベント：([^"\n]+)"', groups[s["group"]]) for s in ships]
        if events[0] and all(names == events[0] and len(names) == 1 for names in events):
            title = dict.fromkeys(("cn", "jp", "en"), events[0][0])
        else:
            title = {"cn": f"限时建造 #{activity}", "jp": f"期間限定建造 #{activity}",
                     "en": f"Limited build #{activity}"}
        if activity in NOTICE and set(NOTICE[activity]["ships"]) == {s["group"] for s in ships}:
            title = NOTICE[activity]["title"]
        source = config_url
    first, until, maintenance = interval(start, end)
    return dict(id=activity, name=title["jp"], title=title, start=first.isoformat(),
                end=until.isoformat(), configStart=start.isoformat(), configEnd=end.isoformat(),
                maintenanceEnd=maintenance, verified=True, source=source,
                sourceKind="official" if notice else REGION.lower()+"_config", ships=ships)


def build(meta, tables, now):
    now = now.astimezone(SERVER_TZ)
    url = f"https://github.com/{REPO}/blob/{meta['revision']}/{REGION}/{ACTIVITIES}"
    activities = records(tables[ACTIVITIES], "activity_template")
    materials = records(tables[MATERIALS], "ship_data_create_material")
    groups = {field(row, "group_type"): row
              for row in records(tables[GROUPS], "ship_data_group").values()}
    statistics = {int(i): row for i, row in re.findall(
        r'^(?:_G\.)?pg\.base\.ship_data_statistics\[(\d+)\] = \{(.*?)^\}$',
        tables[STATS], re.S | re.M)}
    if not statistics:
        raise ValueError("Missing ship statistics")

    pools, uncertain = [], []
    for activity, row in activities.items():
        if '\n\t\ttime = "stop"' in row:
            continue
        try:
            if field(row, "type") != 1:
                continue
            start, end = schedule(row)
            if not start <= now < end:
                continue
            first, until, _ = interval(start, end)
            if not first <= now < until:
                raise ValueError("maintenance_boundary")
            pools.append(pool_for(activity, row, start, end, materials, statistics, groups, url))
        except ValueError as error:
            # Isolate unusable rows. Never turn a partially parsed list into a
            # shorter list that could incorrectly earn a collection checkmark.
            reason = str(error) if re.fullmatch("[a-z_]+", str(error)) else "invalid_record"
            uncertain.append({"id": activity, "reason": reason})
    return dict(schema=1, region=REGION, **meta, checkedAt=now.isoformat(timespec="seconds"),
                status="verified" if pools else "unknown", pools=pools,
                uncertain=uncertain, configUrl=url)


def main():
    meta = revision(None)
    root = f"https://raw.githubusercontent.com/{REPO}/{meta['revision']}/{REGION}/"
    paths = [ACTIVITIES, MATERIALS, STATS, GROUPS]
    with ThreadPoolExecutor(max_workers=len(paths)) as pool:
        tables = dict(zip(paths, pool.map(lambda path: get(root + path), paths)))
    data = build(meta, tables, dt.datetime.now(SERVER_TZ))
    target = HERE / "banners.json"
    pending = target.with_suffix(".json.pending")
    try:
        pending.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
        pending.replace(target)
    finally:
        pending.unlink(missing_ok=True)
    print(REGION, data["version"], data["status"], "pools", len(data["pools"]),
          "uncertain", len(data["uncertain"]))


if __name__ == "__main__":
    main()
