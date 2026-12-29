"""Build a revision-pinned enemy weapon index. Read public Lua literals as text only."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import NamedTuple
import math
import re
import tempfile

from build_catalog import PUBLIC, get
from build_combat import read
from build_region import REGION, OFFSETS

SHARDS = ("weapon_property", "barrage_template", "bullet_template")
TABLES = tuple(f"{table}_{n}" for table in SHARDS for n in (1, 2)) + ("aircraft_template",)


def _records(text, table):
    pattern = rf"(?ms)^(\t?)(?:_G\.)?pg\.base\.{table}\[(\d+)\] = \{{(.*?)^\1\}}"
    rows = {int(m[2]): m[3] for m in re.finditer(pattern, text)}
    if not rows:
        raise ValueError(f"Enemy reference format changed: {table}")
    return rows


def _load_tables(revision, region, cache_dir):
    if region not in OFFSETS or not re.fullmatch(r"[0-9a-f]{40}", revision):
        raise ValueError("Expected a supported region and a full public revision")
    folder = Path(cache_dir) / region / revision / "sharecfgdata" if cache_dir else None
    url = PUBLIC.replace("/main/", f"/{revision}/") + region + "/sharecfgdata/"

    def load(name):
        filename = name + ".lua"
        path = folder / filename if folder else None
        if path and path.is_file():
            return _records(path.read_text(encoding="utf8"), name)
        text = get(url + filename)
        rows = _records(text, name)
        if path:
            path.parent.mkdir(parents=True, exist_ok=True)
            with tempfile.NamedTemporaryFile(dir=folder, delete=False) as pending:
                pending.write(text.encode("utf8"))
            temporary = Path(pending.name)
            try:
                temporary.replace(path)
            finally:
                temporary.unlink(missing_ok=True)
        return rows

    with ThreadPoolExecutor(4) as workers:
        data = dict(zip(TABLES, workers.map(load, TABLES)))
    for name in SHARDS:
        table = data.pop(name + "_1")
        table.update(data.pop(name + "_2"))
        data[name] = table
    return data


def _lookup(rows):
    """Resolve overrides, including explicit empty tables. Reject missing or cyclic bases."""
    def lookup(key, field):
        seen = set()
        while key in rows and key not in seen:
            seen.add(key)
            row = rows[key]
            if field in ("precast_param", "attach_buff"):
                block = re.search(r"(?ms)^(\t+)" + field + r" = (\{\}|\{\n.*?^\1\})", row)
                if block:
                    return block[2]
            elif (value := read(row, field)) is not None:
                return value
            key = read(row, "base")
        return None
    return lookup


def _positive_integer(n):
    return type(n) is int and n > 0


def _nonnegative(n):
    return type(n) in (int, float) and n >= 0 and math.isfinite(n)


def _ignition(block):
    """Only buff 311 with a normal hit check and an explicit per-10,000 rate."""
    for entry in re.findall(r"\{([^{}]+)\}", block or ""):
        if re.search(r"\bbuff_id = 311\b", entry) and "hit_ignore" not in entry:
            match = re.search(r"\brant = (\d+)\b", entry)
            if match and int(match[1]) <= 10000:
                return int(match[1])
    return None


class Emission(NamedTuple):
    """Seconds after triggering, before travel. Serialized as a five-element array."""
    first: float
    step: float
    width: int
    period: float
    groups: int

    @property
    def count(self):
        return self.width * self.groups

    @property
    def end(self):
        return self.first + self.step * (self.width - 1) + self.period * (self.groups - 1)


def _emitter(barrage, key, wait=0):
    # A positive constant delay also precedes the first shot. Variable delays,
    # transforms and infinite repeats require a separate trajectory model.
    if barrage(key, "trans_ID") not in (-1, 0) or barrage(key, "delta_delay") != 0:
        return None
    inner, outer = barrage(key, "primal_repeat"), barrage(key, "senior_repeat")
    if not all(type(n) is int and n >= 0 for n in (inner, outer)):
        return None
    start, step, gap = (barrage(key, k) for k in ("first_delay", "delay", "senior_delay"))
    if not all(map(_nonnegative, (start, step, gap))):
        return None
    return Emission(round(wait + start + step, 6), step, inner + 1,
                    round(step * (inner + 1) + gap, 6), outer + 1)


def decode(weapon_ids, tables):
    """Only publish complete surface salvos. Never count an air launcher as a bomb."""
    weapon, barrage, bullet = (_lookup(tables[name]) for name in SHARDS)
    aircraft = _lookup(tables["aircraft_template"])

    def salvo(key, timing=None, launch=None):
        ids, arcs = weapon(key, "bullet_ID"), weapon(key, "barrage_ID")
        if not ids or not arcs or len(ids) != len(arcs):
            return None
        if timing is None:
            timing = [_emitter(barrage, k) for k in arcs]
        damage, corr, ratio = (weapon(key, k) for k in ("damage", "corrected", "attack_attribute_ratio"))
        if not all(map(_nonnegative, (damage, corr, ratio))) or not damage or not corr:
            return None
        shots, bullets = [], []
        for idx, arc, emitter in zip(ids, arcs, timing):
            kind = bullet(idx, "type")
            armor = bullet(idx, "damage_type")
            if (kind not in (1, 2, 3) or not emitter or not armor or len(armor) != 3
                    or not all(map(_nonnegative, armor))):
                return None
            count = emitter.count * (launch.count if launch else 1)
            shots.append([damage, count, corr, ratio, *armor])
            info = dict(id=idx, type=kind, ammo=bullet(idx, "ammo_type"),
                        random=bullet(idx, "random_damage_rate"), barrage=arc, emit=launch or emitter)
            if launch:
                info["payload"] = key
            rate = _ignition(bullet(idx, "attach_buff"))
            if rate is not None:
                info["ignite"] = rate
            bullets.append(info)
        return shots, bullets

    def strike(key, timing):
        ids = aircraft(key, "weapon_ID")
        if not ids:
            return None
        shots, bullets = [], []
        for payload in ids:
            kind = weapon(payload, "type")
            if kind == 4:  # Air-to-air weapons cannot hit surface ships.
                continue
            if kind not in (1, 2, 3) or weapon(payload, "attack_attribute") != 4:
                return None
            for launch in timing:
                part = salvo(payload, launch=launch)
                if not part:
                    return None
                shots.extend(part[0])
                bullets.extend(part[1])
        return (shots, bullets) if shots else None

    def resolve(key):
        kind, attr = weapon(key, "type"), weapon(key, "attack_attribute")
        reload = weapon(key, "reload_max")
        heat = weapon(key, "initial_over_heat")
        arcs = weapon(key, "barrage_ID")
        if not _positive_integer(reload) or heat not in (0, 1) or not arcs:
            return None
        pre = weapon(key, "precast_param") or ""
        wait = read(pre, "alertTime" if kind == 19 else "time", 0)
        if not _nonnegative(wait):
            return None
        timing = [_emitter(barrage, k, wait) for k in arcs]
        if not all(timing):
            return None
        # The next reload starts once all parallel emitters have stopped.
        row = dict(type=kind, attr=attr, reload=reload, preload=heat == 0,
                   first=min(t.first for t in timing),
                   delay=round(max(t.end for t in timing), 6))
        if kind in (1, 2, 3, 19) and attr in (1, 2, 4):
            parts = salvo(key, timing)
        elif kind in (10, 11) and attr == 4:
            parts = strike(key, timing)
            row["planes"] = [dict(id=key, count=t.count, crash=aircraft(key, "crash_DMG"), emit=t)
                             for t in timing]
        else:
            return None
        if not parts:
            return None
        row["shots"], row["bullets"] = parts
        return row

    return {key: row for key in sorted(set(weapon_ids)) if (row := resolve(key))}


def build_weapons(weapon_ids, revision, region=REGION, cache_dir=None):
    ids = {i for i in weapon_ids if _positive_integer(i)}
    if not ids:
        return {}
    return decode(ids, _load_tables(revision, region, cache_dir))
