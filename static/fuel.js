/* Regional surface fleet, per completed battle. Sources and field names in data/fuel.json. */
(function(root) {
  'use strict';
  let data = null;
  const dock = new Map();
  const positive = n => Number.isSafeInteger(n) && n > 0;
  const integer = v => typeof v === 'number' || (typeof v === 'string' && /^\d+$/.test(v))
    ? Number(v) : NaN;

  function init(table, roster) {
    const region = root.Profiles?.region() || roster?.region || table?.region;
    const valid = ['JP','CN','EN'].includes(region) && (!roster?.region || roster.region === region);
    data = valid && table?.version === 1 && table.region === region && table.scope === 'surface'
      && table.templates && Array.isArray(table.ratios) ? table : null;
    dock.clear();
    const ships = Array.isArray(roster) ? roster : roster?.ships;
    if (Array.isArray(ships)) {
      for (const s of ships) {
        if (positive(integer(s?.id))) dock.set(integer(s.id), s);
      }
    }
    return api;
  }

  function ship(slot) {
    if (!data || !slot || typeof slot !== 'object') return null;
    // An imported slot may refer to a different commander's ship ID. Cross-check
    // its group, and never infer break state from the group or retrofit flag.
    const s = dock.get(integer(slot.id)) || slot;
    if (s.npc || s.activity_npc) return null;
    const tid = integer(s.template_id);
    const lv = integer(s.level);
    if (!positive(tid) || !positive(lv)) return null;
    const row = data.templates[tid];
    const ratio = data.ratios[lv];
    if (!Array.isArray(row) || !positive(ratio) || ratio > 10000) return null;
    const [start, end, group] = row;
    if (!positive(group) || !Number.isSafeInteger(start) || start < 0 ||
        !Number.isSafeInteger(end) || end < 0 ||
        (s.group != null && integer(s.group) !== group) ||
        (slot.group != null && integer(slot.group) !== group)) return null;
    return start + Math.floor(end * ratio / 10000);
  }

  function fleet(slots, cap = null) {
    cap = positive(integer(cap)) ? integer(cap) : null;
    let known = 0, missing = 0, count = 0;
    for (const slot of Array.isArray(slots) ? slots : []) {
      if (!slot) continue;
      count++;
      const n = ship(slot);
      if (n === null) missing++;
      else known += n;
    }
    const base = !count || missing ? null : known;
    const cost = base === null || cap === null ? base : Math.min(base, cap);
    return {base, cost, known, missing, count, cap};
  }

  const api = {init, ship, fleet};
  root.HarborFuel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
