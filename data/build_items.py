"""Refresh JP item names from public tables. No account data is used or sent."""
import json
import re
import time
from build_region import REGION
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

PUBLIC = "https://raw.githubusercontent.com/AzurLaneTools/AzurLaneLuaScripts/main/"
DEST = Path(__file__).with_name("items.json")
NAME = re.compile(r'(?m)^\t{1,2}name = ("(?:[^"\\]|\\.)*"),?$')


def names(source):
    kind = source.split("/")[-1]
    for attempt in range(3):
        try:
            with urlopen(PUBLIC + source + ".lua", timeout=20) as response:
                text = response.read().decode("utf-8").replace("\r", "")
            break
        except OSError:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)
    # Read the table as text only. Never evaluate downloaded scripts.
    pieces = re.split(r"(?m)^\t?(?:_G\.)?pg\.base\." + kind + r"\[(\d+)\] = \{\n", text)
    result = {}
    for item_id, body in zip(pieces[1::2], pieces[2::2]):
        match = NAME.search(body)
        if match:
            try:
                result[item_id] = json.loads(match[1]).strip()
            except ValueError:
                result[item_id] = match[1][1:-1].strip()
    if len(result) < (100 if kind == "name_code" else 1000):
        raise ValueError("Unexpected public data in " + source)
    return result


def main():
    try:
        skillnames=names('EN/sharecfg/skill_data_template')
        target=DEST.with_name('skills_en.json')
        temp=target.with_suffix('.pending')
        temp.write_text(json.dumps(skillnames,ensure_ascii=False),encoding='utf-8')
        temp.replace(target)
    except (OSError,ValueError):
        print('Keeping previous English skill names')
    regions = ("cn", "jp", "en")
    sources = [r.upper() + "/sharecfgdata/item_data_statistics" for r in regions]
    with ThreadPoolExecutor(max_workers=4) as pool:
        cn, jp, en, codes = pool.map(names, sources + ["CN/sharecfg/name_code"])
    tables = dict(cn=cn, jp=jp, en=en)

    def localize(name):
        return re.sub(r"\{namecode:(\d+)\}", lambda m: codes.get(m[1], m[0]), name)

    output = {key: {r: localize(tables[r].get(key, "")) for r in regions}
              for key in sorted(tables[REGION.lower()], key=int)}
    # Editorial translations of JP-only names, applied only while missing.
    fallback = {
        "59841": {"cn": "四周年纪念币", "en": "4th Anniversary Coin"},
        "60264": {"en": "Baltimore’s Return Gift"},
        "60599": {"en": "9th Anniversary Invitation"},
    }
    for key, translations in (fallback if REGION=="JP" else {}).items():
        for lang, translation in translations.items():
            if key in output and not output[key][lang]:
                output[key][lang] = translation
    pending = DEST.with_suffix(".pending")
    try:
        pending.write_text(json.dumps(output, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        pending.replace(DEST)
    finally:
        pending.unlink(missing_ok=True)
    print("JP items:", len(output), "translations:", {r: sum(bool(x[r]) for x in output.values()) for r in regions})


if __name__ == "__main__":
    main()
