/* Harbor's deterministic PvE model. See data/COMBAT.md for formulas and scope.
 * All gun / torpedo / aircraft contributions use the same set of allocated copies.
 * No request, persistence, or dependency on a live game session. */
(function (root) {
  'use strict';
  const AIR = new Set([7, 8, 9, 12]);
  const GUN = new Set([1, 2, 3, 4, 11]);
  const UNSUPPORTED = new Set([13, 14, 15, 17, 20]);
  const finite = Number.isFinite;
  const plus = (a, b) => a.forEach((_, j) => { a[j] += b[j] || 0; });
  const zero = () => [0, 0, 0, 0, 0, 0];
  const empty = reason => ({dps:null, level:null, stats:null, weapons:[], reason});
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const affinity = s => {
    const n = s.affinity_display ?? Math.floor(s.intimacy / 100);
    return s.married ? (n >= 200 ? 1.12 : 1.09) :
           n >= 100 ? 1.06 : n >= 81 ? 1.03 : n >= 61 ? 1.01 : 1;
  };

  function panel(data, src, hull, bonuses, cats) {
    const strength = zero(), retrofit = zero(), eff = hull.eff.slice();
    let mounts = hull.mounts.slice(), preload = hull.preload.slice(), fateLuck = 0;
    const steps = data.blueprints[src.group];
    if (steps) {
      const stage = src.strength?.[0]?.id;
      if (!Number.isInteger(stage) || stage < 0 || stage > 35) return null;
      for (const [stats, prof, bases, charges, luck] of steps.slice(0, stage)) {
        plus(strength, stats);
        if (prof.length) eff[prof[0] - 1] += prof[1];
        // A change to the number of mounts is an absolute layout, not a delta.
        if (bases.length) mounts = bases.slice();
        if (charges.length) preload = charges.slice();
        fateLuck += luck;
      }
      // Fractional PR progress affects base attributes, never the next
      // node's extra mounts, proficiency, preload or Fate Simulation luck.
      const exp = src.strength[0].exp || 0, next = steps[stage];
      if (stage < 30 && exp > 0 && next?.[5]) {
        const requiredExp = next[5];
        if (exp > requiredExp) return null;
        next[0].forEach((gain, j) => { strength[j] += gain * exp / requiredExp; });
      }
      strength.forEach((x, j) => { strength[j] = Math.floor(x / 100 + 1e-9); });
    } else {
      for (const entry of src.strength || []) {
        const i = [2, 3, 5, 6].indexOf(entry.id);
        if (i < 0 || !entry.exp) continue;
        if (!hull.cost?.[i]) return null;
        strength[i] += Math.min(hull.maximum[i], Math.floor(entry.exp / hull.cost[i]));
      }
      if (src.meta_repair_ids?.length) {
        const milestones = data.metaMilestones?.[src.group];
        if (!milestones) return null;
        let repairPoints = 0;
        for (const id of new Set(src.meta_repair_ids)) {
          const node = data.meta[id];
          if (!node || !finite(node[2])) return null;
          const statIndex = node[0];
          if (statIndex >= 0) strength[statIndex] += node[1];
          repairPoints += node[2];
        }
        // Repair milestones stack with node stats before affinity is applied.
        for (const [required, bonus] of milestones) {
          if (repairPoints >= required) plus(strength, bonus);
        }
      }
    }
    for (const node of src.transform || []) {
      const selected = data.retro[node.id]?.slice(0, node.level) || [];
      for (const part of selected) {
        plus(retrofit, part);
        for (let n=0; n<3; n++) eff[n] += part[n+6] || 0;
      }
    }
    const level = src.level;
    const stats = hull.base.map((x,j) => {
      const gain = ((level-1)*hull.gain[j] + Math.max(0,level-100)*(hull.extra?.[j] || 0)) / 1000;
      const isLuck = j === 5;
      const trained = x + gain + strength[j] + (isLuck ? fateLuck : 0);
      const base = Math.floor(trained * (isLuck ? 1 : affinity(src)) + 1e-8) + retrofit[j];
      const catMultiplier = 1 + (cats?.ratio?.[j] || 0);
      return Math.floor(base * catMultiplier + 1e-8) + (cats?.flat?.[j] || 0) + bonuses[j];
    });
    if (!stats.every(finite)) return null;
    const [fp,trp,avi,rld,hit,luck] = stats;
    return {stats:{fp,trp,avi,rld,hit,luck}, mounts, eff, preload};
  }

  // The status check is conditional on physical contact. Resolve the critical
  // and noncritical branches separately, with an independent integer roll 0..2.
  const floor = n => Math.floor(n+1e-9);
  function projectile(power, multiplier, crit, critScale, special=1, final=1) {
    function settle(value) {
      const base = Math.max(1, floor(value));
      const amplified = floor(base * special);
      return floor(Math.max(0, amplified * final));
    }
    let normal = 0, critical = 0;
    for (let roll=0; roll<3; roll++) {
      const hit = (power + roll) * multiplier;
      normal += settle(hit);
      critical += settle(hit * critScale);
    }
    return {normal:normal/3, critical:critical/3, mean:(normal * (1-crit) + critical * crit) / 3};
  }

  function rates(stats, levelDelta, target) {
    const hit = Math.max(stats.hit, 0);
    const advantage = levelDelta + stats.luck - target.luck;
    if (target.ideal) return {hit:1, crit:0};
    return {
      hit:clamp(.1 + hit / (hit + target.evasion + 2) + advantage / 1000, .1, 1),
      crit:.05 + hit / (hit + target.evasion + 2000) + advantage / 5000
    };
  }

  function ship(data, catalog, index, s, allocation, armor, enemyLevel, includeSecondaries, settings, position, modifiers) {
    if (!s.id) return empty('ship');
    const src = index.get(+s.id);
    if (!src || +src.group !== +s.group || src.npc) return empty('ship');
    const hull = data.ships[src.template_id];
    if (!hull || hull.group !== +src.group || !finite(src.level) || src.level <= 0) return empty('data');
    const gear = [], bonuses = zero(), activeGear = new Set();
    let incomplete = false;
    for (let j=0; j<5; j++) {
      const id = +s.gear?.[j];
      if (!id) continue;
      const copy = allocation[j];
      const level = copy?.level ?? null;
      const type = +catalog.equips[id]?.type;
      const equip = data.equipment[id]?.[level];
      const reason = !copy || copy.status==='missing' || copy.status==='empty' ? 'missing'
        : !equip || !type ? 'data' : null;
      if (reason) {
        incomplete = true;
      } else {
        plus(bonuses, equip.stats);
        activeGear.add(id);
      }
      const kind = GUN.has(type) ? 'gun' : type === 5 ? 'torpedo' : AIR.has(type) ? 'air' :
                   UNSUPPORTED.has(type) ? 'unsupported' : null;
      if (!includeSecondaries && kind==='gun' && j>0 && [4,5,6,7,10,12,13,21,24].includes(hull.type)) continue;
      if (kind) gear.push({slot:j,id,level,kind,reason,equip});
    }
    const augment = allocation[5];
    if (s.sp && augment && !['missing','empty'].includes(augment.status)) {
      const fixed = data.augments[s.sp]?.[augment.level];
      if (fixed) {
        plus(bonuses, fixed[0]);
        fixed[1].forEach((statIndex, i) => {
          if (statIndex >= 0) bonuses[statIndex] += augment.instance?.['attr_' + (i+1)] || 0;
        });
      } else incomplete = true;
    }
    if (s.sp && (!augment || augment.status === 'missing')) incomplete = true;
    const cats = modifiers?.cats !== false && settings.cats?.status === 'match'
      ? root.HarborCats.bonus(settings.cats, catalog.ships[src.group].nation, hull.type)
      : null;
    const model = panel(data, src, hull, bonuses, cats);
    if (!model) return empty('data');
    const {stats,mounts,eff,preload} = model;
    const levelDelta = src.level - enemyLevel + settings.safe;
    const levelFactor = 1 + clamp(levelDelta, -25, 25)*.02;
    // In the attribution view a coalition explicitly owns every buff, including
    // skill 1034. In the standard weapon estimate keep the original aura.
    if (modifiers) {
      for (const key of ['fp','trp','avi','rld','hit']) stats[key] *= 1 + (modifiers[key] || 0)/100;
    }
    stats.hit *= 1 + settings.mapHit / 100;
    const chance = rates(stats, levelDelta, settings);
    const aura = !modifiers && position >= 3 ? settings.reloadAura : 0;
    if (aura) stats.rld *= 1 + aura;
    const perseus = src.skills?.find(skill=>skill.id===13410)?.level||0;
    const openingAir = perseus ? (perseus>=5?2:1) :
      Number(!!src.skills?.some(skill=>skill.id===15670&&skill.level>0));
    const divisor = 6 * Math.sqrt(3.14 * (100 + stats.rld));
    const planeSlots = hull.planeSlots || [];
    let flightCycle = null;
    if (planeSlots.length) {
      let weighted = 0, count = 0;
      for (const pos of planeSlots) {
        const plane = gear.find(g=>g.slot===pos && g.kind==='air');
        if (!plane || plane.reason || !plane.equip?.reload || !mounts[pos]) {
          count = 0;
          break;
        }
        weighted += plane.equip.reload * mounts[pos];
        count += mounts[pos];
      }
      if (count) {
        const baseCycle = 2.2 * weighted / (count * divisor);
        flightCycle = baseCycle * (activeGear.has(680) ? .96 : 1) * (perseus?1.9:1);
      }
    }
    const weapons = gear.map(({slot,id,level,kind,reason,equip}) => {
      const n = kind==='torpedo' ? 1 : kind==='gun' && slot===0 && hull.waves ?
                hull.waves : mounts[slot];
      const efficiency = eff[slot];
      const row = {slot,id,level,kind,dps:null,damage:null,cycle:null,mounts:n,efficiency};
      const skip = why => ({...row, reason:why});
      if (reason) return skip(reason);
      if (kind==='unsupported') return skip('unsupported');
      if (kind==='air' && (!flightCycle || !planeSlots.includes(slot))) return skip('air');
      if (!n || !efficiency || !equip.reload || !Array.isArray(equip.shots)) return skip('unsupported');
      const attr = kind==='gun' ? stats.fp : kind==='torpedo' ? stats.trp : stats.avi;
      const reload = kind === 'air' ? flightCycle : equip.reload / divisor;
      const cycle = reload + (kind === 'gun' ? settings.delay : 0);
      const mainGun = kind === 'gun' && slot === 0;
      const critBonus = !settings.ideal && mainGun && activeGear.has(620) ? .08 : 0;
      const crit = settings.ideal ? 0 : clamp(chance.crit + critBonus + (modifiers?.rate || 0)/100, 0, 1);
      let critDamageBonus = 0;
      if (mainGun && activeGear.has(600)) critDamageBonus = .25;
      else if (mainGun && activeGear.has(580)) critDamageBonus = .15;
      const critScale = 1.5 + critDamageBonus + (modifiers?.crit || 0)/100;
      const aa = kind === 'air' && !settings.ideal ? 150 / (150 + settings.aa) : 1;
      const contact = settings.ideal ? 1 : settings[kind] / 100;

      const parts = equip.shots.map(part => {
        const [base,count,corrected,ratio] = part;
        const power = base * corrected / 100 * (1 + attr * ratio / 10000) * efficiency;
        const armorFactor = part[4 + armor];
        const multiplier = aa * armorFactor * levelFactor *
          (1 - settings.defense / 100) * (1 + ((modifiers?.damage || 0)+settings.ammoBuff)/100) *
          (kind==='air' ? 1 + settings.airControl / 100 : 1) *
          (1 + settings.exposure / 100 + (modifiers?.radarExposure || 0));
        const result = projectile(power, multiplier, crit, critScale, 1 + settings.amp / 100);
        return {...result,armor:armorFactor,count:count*n,base,ratio,corrected};
      });
      const salvo = parts.reduce((sum, part) => sum + part.mean * part.count, 0);
      const damage = salvo * chance.hit * contact;
      if (!(cycle>0) || !finite(damage) || !finite(cycle)) return skip('data');

      const charges = kind === 'air' ? openingAir : preload[slot] || 0;
      const fastOpening = mainGun && hull.waves && activeGear.has(1260) && !charges;
      const firstAirReduction = kind==='air' && !charges ? modifiers?.firstAir || 0 : 0;
      const first = fastOpening ? cycle - .15 * reload : cycle * (1-firstAirReduction);
      const launches = settings.duration
        ? charges + Math.max(0, 1 + floor((settings.duration - first) / cycle))
        : null;
      return {...row,damage,cycle,first,charges,launches,hit:chance.hit,crit,critScale,aa,contact,parts,
        dps:settings.duration ? damage * launches / settings.duration : damage / cycle};
    });
    const included = weapons.filter(w=>finite(w.dps));
    return {level:src.level,stats,mounts,weapons,levelFactor,chance,cats,aura,incomplete,
            dps:included.length ? included.reduce((n,w)=>n+w.dps,0) : null,
            reason:included.length ? null : weapons[0]?.reason || 'empty'};
  }

  // Reuse the exact target and fleet context when comparing loadouts of the
  // same ship. The caller supplies the six allocated copies for that position.
  function evaluator(source, options={}) {
    const armor = ({light:0,medium:1,heavy:2})[options?.armor] ?? 1;
    const enemyLevel = Number.isFinite(+options?.enemyLevel) ?
                        clamp(Math.round(+options.enemyLevel),1,150) : 125;
    const numeric = (key, fallback, max, min=0) =>
      finite(options[key]) ? clamp(options[key], min, max) : fallback;
    const settings = {
      ideal:options.ideal === true,
      ammoBuff:numeric('ammoBuff',0,10,-50),
      airControl:numeric('airControl',0,20,-20),
      mapHit:numeric('mapHit',0,10,-8),
      evasion:numeric('evasion', 50, 9999),
      luck:numeric('luck', 0, 999, -999),
      aa:numeric('aa', 150, 9999),
      safe:numeric('safe', 0, 20),
      defense:numeric('defense', 0, 100),
      exposure:numeric('exposure', 0, 300),
      amp:numeric('amp', 0, 300),
      duration:numeric('duration', 0, 600),
      gun:numeric('gun', 100, 100),
      torpedo:numeric('torpedo', 100, 100),
      air:numeric('air', 100, 100),
      delay:numeric('delay', 0, 10),
      cats:root.HarborCats?.resolve(source, options.pair ?? 'auto')
    };
    const reloadByLevel = [0,.05,.061,.072,.083,.094,.105,.116,.127,.138,.15];
    settings.reloadAura = Math.max(0, ...source.map(s => {
      const match = byId.get(s?.id);
      if (!match || match.group !== s?.group || match.npc) return 0;
      const skill = match.skills?.find(k => k.id === 1034);
      return reloadByLevel[skill?.level] || 0;
    }));
    return (s,i,copies,modifiers) => {
      if (!s) return null;
      try { return ship(combatData,cat,byId,s,copies,armor,enemyLevel,options?.includeSecondaries===true,settings,i,modifiers); }
      catch { return empty('data'); }
    };
  }

  function total(ships) {
    const weapons = ships.flatMap(s=>s?.weapons || []);
    const valid = weapons.filter(w=>finite(w.dps));
    return {ships,count:valid.length,total:weapons.length,
            dps:valid.length ? valid.reduce((n,w)=>n+w.dps,0) : null};
  }

  function estimate(slots, options={}) {
    const source = Array.isArray(slots) ? slots.slice(0,6) : [];
    const failure = () => ({ships:source.map(s=>s ? empty('data') : null),
                            dps:null,count:0,total:0,reason:'data'});
    try {
      if (typeof combatData==='undefined' || combatData?.schema!==2 ||
          typeof byId==='undefined' || !byId?.get || typeof cat==='undefined' ||
          !cat?.equips || typeof Engine==='undefined' || !Engine?.allocate) return failure();
      const start = options.offset || 0;
      const allocation = Array.isArray(options.groupSlots)
        ? Engine.allocateMany(options.groupSlots).slice(start, start+6)
        : Engine.allocate(source);
      const evaluate = evaluator(source, options);
      return total(source.map((s,i) => evaluate(s,i,allocation[i])));
    } catch { return failure(); }
  }
  root.Combat = {estimate,projectile,rates,evaluator,total};
})(window);
