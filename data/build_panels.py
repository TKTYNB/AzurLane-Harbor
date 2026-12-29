"""Refresh the supplementary ship and equipment attributes without event schedules."""
import json

from build_event_rules import HERE, panel


if __name__ == '__main__':
    path = HERE / 'event_rules.json'
    data = json.loads(path.read_text(encoding='utf8'))
    data['stats'] = panel()
    pending = path.with_suffix('.pending')
    pending.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
    pending.replace(path)
