"""Update schedules and stage caps from the same three pinned public files."""
import json

from build_event_rules import HERE, REGION, schedule
from build_fuel import stages


def build(current, fuel):
    if (current.get('version') != 1 or current.get('region') != REGION
            or fuel.get('region') != REGION or fuel.get('version') != 1):
        raise ValueError('Update all regional data first')
    fresh, data, now = schedule()
    maps = stages(data['chapters'], data['activities'], now)
    for stage in maps:
        if stage['url'].endswith('/sharecfgdata/chapter_template.lua'):
            stage['url'] = fresh['sources']['chapters']
    current.update(fresh)
    fuel.update(stages=maps, stagesCheckedAt=fresh['checkedAt'])
    for key in ('activities', 'chapters'):
        fuel['sources'][key] = fresh['sources'][key]


if __name__ == '__main__':
    paths = [HERE / 'event_rules.json', HERE / 'fuel.json']
    records = [json.loads(path.read_text(encoding='utf8')) for path in paths]
    build(*records)
    for path, record in zip(paths, records):
        pending = path.with_suffix('.pending')
        pending.write_text(json.dumps(record, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
        pending.replace(path)
