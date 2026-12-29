"""Build local Meowfficer data from public text tables, with no account files."""
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
import json
import re

from build_region import REGION
from build_catalog import PUBLIC, HERE, get


LOCALIZED = ('commander_data_template', 'commander_ability_template', 'commander_skill_template')
COUNTRIES = ('JP', 'CN', 'EN')
URLS = {f'{lang}/{key}': f'{PUBLIC}{lang}/sharecfg/{key}.lua'
        for lang in COUNTRIES for key in LOCALIZED}
for name in ('commander_level', 'commander_attribute_template', 'gameset'):
    URLS[REGION+'/' + name] = f'{PUBLIC}{REGION}/sharecfg/{name}.lua'


def read_table(key):
    text = get(URLS[key])
    name = key.split('/')[1]
    if name == 'gameset':
        return {s: int(v) for s, v in re.findall(
            r'pg\.base\.gameset\.commander_((?:grow_)?form_[abcn]) = \{[^{}]+?key_value = (\d+)', text)}
    rows = {}
    for i, body in re.findall(r'(?ms)^\tpg\.base\.' + name + r'\[(\d+)\] = \{(.*?)^\t\}', text):
        row = {}
        for field, value in re.findall(r'(?m)^\t\t(\w+) = ("(?:[^"\\]|\\.)*"|-?\d+),?$', body):
            val = json.loads(value)
            if isinstance(val, str):
                val = re.sub(r'</?color(?:=[^>]*)?>', '', val, flags=re.I).strip()
            row[field] = val
        if key == REGION+'/commander_ability_template':
            values = re.search(r'\n\t\tadd = (\{[\d\s,{}-]*\})', body)
            if not values:
                raise ValueError(f'Unknown talent field {i}')
            row['add'] = json.loads(values[1].replace('{', '[').replace('}', ']'))
        rows[i] = row
    if not rows:
        raise ValueError('Unexpected table format: ' + key)
    return rows


def build():
    with ThreadPoolExecutor(5) as pool:
        tables = dict(zip(URLS, pool.map(read_table, URLS)))
    cats, talents, skills = {}, {}, {}
    for key, target, keep in (
        (LOCALIZED[0], cats, ('group_type', 'rarity', 'max_level', 'skill_id', 'command_value',
                               'tactic_value', 'support_value', 'nationality')),
        (LOCALIZED[1], talents, ('group_id', 'add')),
        (LOCALIZED[2], skills, ('lv', 'next_id', 'prev_id', 'exp')),
    ):
        for ident, jp in tables[REGION+'/' + key].items():
            rec = {s: jp[s] for s in keep}
            for attr in (('name',) if target is cats else ('name', 'desc')):
                rec[attr] = {lang.lower(): tables[lang+'/'+key].get(ident, {}).get(attr, '') for lang in COUNTRIES}
            target[ident] = rec
    rates = {ident: {k[5:]: v for k, v in row.items() if k.startswith('rate_')}
             for ident, row in tables[REGION+'/commander_attribute_template'].items()}
    levels = {k: [v['exp_3'], v['exp_4'], v['exp_5']] for k, v in tables[REGION+'/commander_level'].items()}
    formula = tables[REGION+'/gameset']
    if (len(cats) < 30 or len(talents) < 150 or len(skills) < 90 or len(levels) < 30 or
        set(rates) != {'101', '102', '103'} or
        set(formula) != {'grow_form_a','grow_form_b','form_a','form_b','form_c','form_n'}):
        raise ValueError('Incomplete commander tables')
    for cat in cats.values():
        if str(cat['skill_id']) not in skills:
            raise ValueError('Missing base skill')
    for skill in skills.values():
        for link in ('prev_id', 'next_id'):
            if skill[link] and str(skill[link]) not in skills:
                raise ValueError('Missing linked skill')
    for talent in talents.values():
        for kind, nations, types, prop, value in talent['add']:
            if kind not in (1,2,3) or not isinstance(nations,list) or not isinstance(types,list):
                raise ValueError('Unrecognized talent format')
    return dict(version=1, region=REGION, updated=datetime.now(timezone.utc).isoformat(timespec='seconds'),
                sources=URLS, cats=cats, talents=talents, skills=skills,
                levels=levels, rates=rates, formula=formula)


def main():
    data = build()
    path = HERE / 'cats.json'
    tmp = path.with_suffix('.pending')
    tmp.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    tmp.replace(path)
    for name in ('cats','talents','skills','levels'):
        print(name, len(data[name]))


if __name__ == '__main__':
    main()
