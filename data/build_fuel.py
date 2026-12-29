"""Build Harbor's JP surface-fleet fuel lookup. Python 3.10+, no player files."""
from concurrent.futures import ThreadPoolExecutor
import datetime as dt
import json
import re
from urllib.parse import quote

from build_region import REGION, SERVER_TIME, NEWS
from build_catalog import HERE, PUBLIC, get

ROOT = PUBLIC + REGION + "/"
SOURCES = {
    "templates": ROOT + "sharecfgdata/ship_data_template.lua",
    "ratios": ROOT + "sharecfg/ship_level.lua",
    "ship": ROOT + "model/vo/ship.lua",
    "fleet": ROOT + "model/vo/fleet.lua",
    "types": ROOT + "model/const/shiptype.lua",
    "chapters": ROOT + "sharecfgdata/chapter_template.lua",
    "activities": ROOT + "sharecfg/activity_template.lua",
    "limits": ROOT + "model/vo/chapter.lua",
    "announcement": "https://www.azurlane.jp/news/777" if REGION=="JP" else NEWS,
}
SURFACE = {1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 18, 19, 20, 21, 23, 24}
SUBMARINE = {8, 17, 22}
CHAPTER_TITLES = {9: "第九章", 10: "第十章", 11: "第十一章", 12: "第十二章", 13: "第十三章"}
EVENT_LABELS = ["致我的主角", "To You, My Hero", "私の主人公へ"]
JST = SERVER_TIME
PREVIEW = dt.timedelta(days=30)
# Frozen JP 9.3.535 examples stay usable when the live config removes these maps.
EXAMPLES = {
    2080024: ("D1", "運命の一線", 6, 29, 39),
    2080025: ("D2", "地獄のさらに奥へ", 7, 32, 43),
    2080026: ("D3", "名を探す者", 7, 35, 47),
}
EXAMPLE_PERIOD = (dt.datetime(2026, 12, 16, tzinfo=JST), dt.datetime(2027, 1, 7, 16, tzinfo=JST))
# A fixed timer must have exactly two complete { {Y,M,D}, {h,m,s} } values.
_STAMP = r"\{\{(\d{4}),(\d+),(\d+)\},\{(\d+),(\d+),(\d+)\}\}"
_TIMER = re.compile(r'\{"timer",' + _STAMP + "," + _STAMP + r"\}")


def map_timers(text, now):
    """Map (activity ID, chapter ID) to explicit JP schedules, excluding retired maps."""
    records = re.findall(r"(?ms)^\tpg\.base\.activity_template\[(\d+)\] = \{(.*?)^\t\}", text)
    if not records:
        raise ValueError("No JP activities parsed")
    timers = {}
    for key, body in records:
        # JP ACTIVITY_TYPE_ZPROJECT. Stop, remaster and user-relative windows
        # cannot establish access from public config alone.
        if "\n\t\ttype = 12," not in body or f"\n\t\tid = {key}," not in body:
            continue
        config = re.search(r"\n\t\tconfig_data = \{([\d,\s]+)\}", body)
        window = re.search(r'\n\t\ttime = (\{\s*"timer".*?\n\t\t\})', body, re.S)
        if not config or not window:
            continue
        stamps = _TIMER.fullmatch(re.sub(r"\s+", "", window[1]))
        if not stamps:
            continue
        values = tuple(map(int, stamps.groups()))
        try:
            start = dt.datetime(*values[:6], tzinfo=JST)
            end = dt.datetime(*values[6:], tzinfo=JST)
        except ValueError:
            continue
        if end <= start or end <= now or start > now + PREVIEW:
            continue
        for chapter in re.findall(r"\d+", config[1]):
            timers[int(key), int(chapter)] = start, end
    return timers


def event_stage(row, period, status):
    """Label config windows separately from actual server availability."""
    start, end = period
    ident, act_id = row["id"], row["act_id"]
    known = REGION == "JP" and act_id == 51212 and ident in EXAMPLES and row["name_jp"] == EXAMPLES[ident][1]
    if known:
        row["url"] = "https://azurlane.wikiru.jp/?" + quote("イベント555_私の主人公へ")
    else:
        row["url"] = SOURCES["chapters"]
    names = EVENT_LABELS if known else [row["name_jp"]] * 3
    prefixes = {"active": ["", "", ""], "upcoming": ["预告 · ", "Upcoming · ", "予告・"],
                "example": ["历史样例 · ", "Past example · ", "過去の例・"]}[status]
    titles = [f"{prefix}{row['stage']} · {name}" for prefix, name in zip(prefixes, names)]
    stamp = f"{start:%Y-%m-%d %H:%M} – {end:%Y-%m-%d %H:%M} UTC{start:%z}"
    ref = f"{row['name_jp']} · " if known else ""
    notes = [f"{ref}{REGION} 配置 {stamp}。仅周回模式，实际开放以维护公告为准。",
             f"{ref}{REGION} schedule {stamp}. Clearing Mode only. Maintenance can shorten this window.",
             f"{ref}{REGION} 設定 {stamp}。周回モード限定。実際の開放期間はメンテナンス告知を確認してください。"]
    return dict(row, event=True, title=titles, note=notes, start=start.isoformat(),
                end=end.isoformat(), status=status)


def stages(text, activities, now=None):
    now = now or dt.datetime.now(JST)
    timers = map_timers(activities, now)
    normal = {100 * c + i: f"{c}-{i}" for c in CHAPTER_TITLES for i in range(1, 5)}
    campaign, events = {}, {}
    for key, body in re.findall(r"(?ms)^_G\.pg\.base\.chapter_template\[(\d+)\] = \{(.*?)^\}", text):
        ident = int(key)
        limits = re.search(r"\n\tuse_oil_limit = \{\s*(\d+),\s*(\d+),\s*\d+\s*\}", body)
        if not limits or min(map(int, limits.groups())) <= 0:
            continue
        attrs = dict(re.findall(r'\n\t(id|oil|boss_refresh|act_id) = (\d+)', body))
        if attrs.get("id") != key or len(attrs) != 4:
            continue
        act_id = int(attrs["act_id"])
        period = timers.get((act_id, ident))
        if ident not in normal and not period:
            continue
        label = re.search(r'\n\tchapter_name = "([^"]+)"', body)
        name = re.search(r'\n\tname = "([^"]+)"', body)
        if not label or not name:
            continue
        stage = label[1].replace("–", "-")
        row = dict(id=ident, stage=stage, name_jp=name[1], act_id=act_id, entry=int(attrs["oil"]),
                   battles=int(attrs["boss_refresh"]) + 1, mob=int(limits[1]), boss=int(limits[2]))
        if ident in normal:
            if act_id or stage != normal[ident]:
                raise ValueError("Recheck chapter identity for " + key)
            campaign[ident] = dict(row, event=False, title=[f"主线 {stage}", f"Campaign {stage}", f"通常海域 {stage}"],
                                   note=["普通难度，开启周回模式后生效。",
                                         "Normal difficulty with Clearing Mode enabled.",
                                         "ノーマルの周回モードで適用。"],
                                   url=("https://azurlane.wikiru.jp/?" + quote(CHAPTER_TITLES[ident // 100])
                                        if REGION == "JP" else SOURCES["chapters"]))
        else:
            events[ident] = event_stage(row, period, "active" if period[0] <= now else "upcoming")
    if set(normal) - campaign.keys():
        raise ValueError("Incomplete JP campaign caps")
    result = sorted(events.values(), key=lambda item: (item["start"], item["id"]))
    result.extend(campaign[i] for i in normal)
    if REGION != "JP":
        return result
    for ident, (stage, name, battles, mob, boss) in EXAMPLES.items():
        if ident not in events:
            row = dict(id=ident, stage=stage, name_jp=name, act_id=51212, entry=10, battles=battles, mob=mob, boss=boss)
            result.append(event_stage(row, EXAMPLE_PERIOD, "example"))
    return result


def parse(text, name, fields):
    """Read decimal scalar values only. Never execute remote Lua."""
    parts = re.split(r"(?m)^\t?(?:_G\.)?pg\.base\." + name + r"\[(\d+)\] = \{\n", text)
    values = re.compile(r"(?m)^\t{1,2}(" + "|".join(fields) + r") = (\d+),?$")
    result = {}
    for ident, block in zip(parts[1::2], parts[2::2]):
        data = dict(values.findall(block))
        if len(data) != len(fields) or ident in result:
            raise ValueError(f"Unexpected public record in {name}[{ident}]")
        result[ident] = [int(data[key]) for key in fields]
    if not result:
        raise ValueError("Empty source " + name)
    return result


def build():
    catalog = json.loads((HERE / "catalog.json").read_text(encoding="utf-8"))
    with ThreadPoolExecutor(4) as pool:
        keys = ("templates", "ratios", "chapters", "activities")
        templates, levels, chapters, activities = pool.map(get, [SOURCES[k] for k in keys])
    fields = ["oil_at_start", "oil_at_end", "group_type", "type"]
    raw = parse(templates, "ship_data_template", fields)
    rows = parse(levels, "ship_level", ["fight_oil_ratio"])
    # Ratios use 1-based indexing, just like pg.ship_level in the client.
    ratios = [None] + [rows[str(i)][0] for i in range(1, len(rows) + 1)]
    if len(rows) < 125 or any(not 0 < r <= 10000 for r in ratios[1:]):
        raise ValueError("Unexpected JP level table")
    surface = {}
    for tid, local in catalog["templates"].items():
        start, end, group, hull = raw[tid]
        if hull != local["type"] or str(group) not in catalog["ships"]:
            raise ValueError(f"Update catalog.json first, stale template {tid}")
        if hull in SUBMARINE:
            continue
        if hull not in SURFACE:
            raise ValueError(f"Check surface classification for type {hull}")
        surface[tid] = [start, end, group]
    if len(surface) < 3000:
        raise ValueError("Unexpected JP surface template count")
    return {"version": 1, "region": REGION, "scope": "surface",
            "updated": dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds"),
            "sources": SOURCES, "fields": fields[:3], "templates": surface, "ratios": ratios,
            "stages": stages(chapters, activities)}


def main():
    data = build()
    path = HERE / "fuel.json"
    tmp = path.with_suffix(".pending")
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    tmp.replace(path)
    print(f"JP surface templates: {len(data['templates'])}, levels: {len(data['ratios']) - 1}")


if __name__ == "__main__":
    main()
