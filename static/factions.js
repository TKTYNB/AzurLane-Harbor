/* JP fleet effects with known starting conditions. See data/FACTIONS.md.
 * attrs carries the offensive percentages for the separate rDPS calculation. */
(function (root) {
  'use strict';

  // Exact entries from skill_data_template.desc_add, indexed by level - 1.
  const fiveToFifteen = [5,6.1,7.2,8.3,9.4,10.5,11.6,12.7,13.8,15];
  const fourPointFiveToTwelve = [4.5,5.2,6,7,7.7,8.5,9.5,10.2,11,12];
  const fourToTen = [4,4.6,5.2,6,6.6,7.2,8,8.6,9.2,10];
  const tenToTwenty = [10,11.1,12.2,13.3,14.4,15.5,16.6,17.7,18.8,20];
  const nagatoFire = [4,4.4,4.8,5.5,6.1,6.7,7.5,8.2,8.9,10];
  const nagatoReload = [5,6.2,7.4,9,10.5,12,14,15.8,17.6,20];
  const bismarckCrit = [4,5.6,7.2,8.8,10.4,12,14,16,18,20];
  const shinanoReduction = [8,9.2,10.4,12,13.2,14.4,16,17.2,18.4,20];
  const yatSenDamage = [1,1.4,1.8,2.2,2.6,3,3.5,4,4.5,5];
  const marseillaiseInterval = [40,38,36,34,32,30,28,26,23,20];
  const carrier = m => m.type === 6 || m.type === 7;
  const battleship = m => m.type === 4 || m.type === 5;
  const french = m => m.nation === 8 || m.nation === 9;
  const vanguard = m => m.pos >= 3;
  const main = m => m.pos < 3;
  const words = (cn, en, jp) => typeof tr === 'function' ? tr(cn, en, jp) : cn;

  // A rule has access to the actual skill level and the current six positions.
  // Split additional bonuses when they affect a narrower set of ships.
  const rules = {
    20501: {
      10300({allies, pct, add}) {
        add(allies, `同队皇家炮击、雷击、航空、防空、装填、机动 +${pct}%`,
          `Royal Navy allies gain ${pct}% FP, TRP, AVI, AA, RLD and EVA`,
          `同隊のロイヤル艦の火力・雷装・航空・対空・装填・回避 +${pct}%`, {fp:pct,trp:pct,avi:pct,rld:pct});
      }
    },
    30505: {
      11310({pos, allies, rank, add}) {
        const fire = nagatoFire[rank], reload = nagatoReload[rank];
        const targets = pos === 0 ? allies : [];
        add(targets, `任旗舰时，重樱炮击 +${fire}%，装填、命中 +${reload}%`,
          `As flagship, Sakura Empire ships gain ${fire}% FP and ${reload}% RLD and ACC`,
          `旗艦時、重桜艦の火力 +${fire}%、装填・命中 +${reload}%`, {fp:fire,rld:reload,hit:reload});
        add(targets.filter(carrier), `任旗舰时，重樱航母、轻航伤害 +${reload}%`,
          `As flagship, Sakura Empire CVs and CVLs deal ${reload}% more damage`,
          `旗艦時、重桜空母・軽空母の与ダメージ +${reload}%`, {damage:reload});
      }
    },
    40501: {
      12130({pos, allies, rank, add}) {
        const damage = tenToTwenty[rank];
        add(pos === 0 ? allies.filter(carrier) : [], `任旗舰时，铁血航母、轻航伤害 +${damage}%`,
          `As flagship, Iron Blood CVs and CVLs deal ${damage}% more damage`,
          `旗艦時、鉄血空母・軽空母の与ダメージ +${damage}%`, {damage});
      },
      12140({allies, rank, add}) {
        const crit = bismarckCrit[rank], reload = fourPointFiveToTwelve[rank];
        add(allies, `同队铁血炮击、鱼雷、航空暴击率 +${crit}%，装填 +${reload}%`,
          `Iron Blood allies gain ${crit}% gun, torpedo and air crit rate and ${reload}% RLD`,
          `同隊の鉄血艦の砲撃・雷撃・航空クリティカル率 +${crit}%、装填 +${reload}%`, {rate:crit,rld:reload});
      }
    },
    40505: {
      16770({allies, pct, add}) {
        add(allies, `同队铁血炮击、雷击、防空 +${pct}%`,
          `Iron Blood allies gain ${pct}% FP, TRP and AA`,
          `同隊の鉄血艦の火力・雷装・対空 +${pct}%`, {fp:pct,trp:pct});
      }
    },
    10517: {
      14530({allies, pct, rank, add}) {
        const targets = allies.length >= 2 ? allies : [];
        const fire = fourToTen[rank];
        add(targets, `白鹰至少 2 艘时，白鹰防空 +${pct}%，承伤 −5%`,
          `With 2+ Eagle Union ships, they gain ${pct}% AA and take 5% less damage`,
          `ユニオン2隻以上でユニオン艦の対空 +${pct}%、被ダメージ −5%`);
        add(targets.filter(battleship), `白鹰至少 2 艘时，白鹰战列、战巡炮击 +${fire}%`,
          `With 2+ Eagle Union ships, their BBs and BCs gain ${fire}% FP`,
          `ユニオン2隻以上でユニオン戦艦・巡戦の火力 +${fire}%`, {fp:fire});
      }
    },
    30708: {
      13600({member, allies, rank, pct, add}) {
        const ready = allies.length >= 3, reduction = shinanoReduction[rank];
        add(ready ? [member] : [], `重樱至少 3 艘时，自身受到的炮击、航空伤害 −${reduction}%`,
          `With 3+ Sakura Empire ships, self takes ${reduction}% less gun and air damage`,
          `重桜3隻以上で自身の受ける砲撃・航空ダメージ −${reduction}%`);
        add(ready ? allies.filter(carrier) : [], `重樱至少 3 艘时，重樱航母、轻航航空、命中 +${pct}%`,
          `With 3+ Sakura Empire ships, their CVs and CVLs gain ${pct}% AVI and ACC`,
          `重桜3隻以上で重桜空母・軽空母の航空・命中 +${pct}%`, {avi:pct,hit:pct});
      }
    },
    80501: {
      13240({pos, fleet, pct, rank, add}) {
        const targets = pos === 0 ? fleet.filter(french) : [];
        const bonus = 1.5 + rank * .5;
        add(targets, `任旗舰时，自由鸢尾、维希教廷炮击、雷击、命中、装填 +${pct}%`,
          `As flagship, Iris Libre and Vichya allies gain ${pct}% FP, TRP, ACC and RLD`,
          `旗艦時、アイリス・ヴィシア艦の火力・雷装・命中・装填 +${pct}%`, {fp:pct,trp:pct,hit:pct,rld:pct});
        add(targets.filter(m => m.nation === 8), `任旗舰时，自由鸢尾伤害 +${bonus}%`,
          `As flagship, Iris Libre ships deal ${bonus}% more damage`,
          `旗艦時、アイリス艦の与ダメージ +${bonus}%`, {damage:bonus});
        add(targets.filter(m => m.nation === 9), `任旗舰时，维希教廷承伤 −${bonus}%`,
          `As flagship, Vichya ships take ${bonus}% less damage`,
          `旗艦時、ヴィシア艦の被ダメージ −${bonus}%`);
      }
    },
    60501: {
      14320({allies, pct, rank, add}) {
        const bonus = fourPointFiveToTwelve[rank];
        add(allies.filter(main), `同队撒丁主力炮击、航空、命中 +${bonus}%`,
          `Sardegna main fleet gains ${bonus}% FP, AVI and ACC`,
          `同隊のサディア主力の火力・航空・命中 +${bonus}%`, {fp:bonus,avi:bonus,hit:bonus});
        add(allies.filter(vanguard), `同队撒丁先锋炮击、雷击、机动 +${pct}%`,
          `Sardegna vanguard gains ${pct}% FP, TRP and EVA`,
          `同隊のサディア前衛の火力・雷装・回避 +${pct}%`, {fp:pct,trp:pct});
      }
    },
    70502: {
      17600({allies, pct, add}) {
        add(allies, `同队北方联合炮击、雷击、航空 +${pct}%`,
          `Northern Parliament allies gain ${pct}% FP, TRP and AVI`,
          `同隊の北方連合艦の火力・雷装・航空 +${pct}%`, {fp:pct,trp:pct,avi:pct});
      }
    },
    20138: {
      151270({allies, level, add}) {
        add(allies, `同队皇家炮击、雷击、航空 +${level}%`,
          `Royal Navy allies gain ${level}% FP, TRP and AVI`,
          `同隊のロイヤル艦の火力・雷装・航空 +${level}%`, {fp:level,trp:level,avi:level});
      }
    },
    20513: {
      15700({allies, level, add}) {
        add(allies.length >= 2 ? allies : [], `皇家至少 2 艘时，皇家受到的航空伤害 −${level}%`,
          `With 2+ Royal Navy ships, they take ${level}% less air damage`,
          `ロイヤル2隻以上でロイヤル艦の被航空ダメージ −${level}%`);
      }
    },
    10205: {
      13380({pos, fleet, rank, add}) {
        const full = fleet.filter(vanguard).length === 3;
        const rear = fleet.filter(m => m.pos === 5 && m.nation === 1);
        const bonus = fourPointFiveToTwelve[rank];
        const inPosition = pos === 3 || pos === 4;
        add(full && inPosition ? rear : [], `先锋满 3 艘且尾舰为其他白鹰舰时，尾舰机动 +${bonus}%`,
          `With a full vanguard and another Eagle Union ship in the rear, it gains ${bonus}% EVA`,
          `前衛3隻で最後尾が自身以外のユニオン艦なら、最後尾の回避 +${bonus}%`);
      }
    },
    40701: {
      10680({allies, pct, add}) {
        add(allies, `同队铁血承伤 −${pct}%`, `Iron Blood allies take ${pct}% less damage`,
          `同隊の鉄血艦の被ダメージ −${pct}%`);
      }
    },
    40205: {
      13980({allies, pct, add}) {
        add(allies, `同队铁血防空 +${pct}%`, `Iron Blood allies gain ${pct}% AA`,
          `同隊の鉄血艦の対空 +${pct}%`);
      }
    },
    10316: {
      12490({fleet, allies, pct, rank, add}) {
        const carriers = allies.filter(carrier);
        const aa = 2.5 + rank * .5;
        add(carriers.length ? fleet : [], `有白鹰航母或轻航时，全队防空 +${aa}%`,
          `With an Eagle Union CV or CVL, all allies gain ${aa}% AA`,
          `ユニオン空母・軽空母がいれば、味方全員の対空 +${aa}%`);
        add(carriers, `同队白鹰航母、轻航航空 +${pct}%`,
          `Eagle Union CVs and CVLs gain ${pct}% AVI`, `同隊のユニオン空母・軽空母の航空 +${pct}%`, {avi:pct});
      }
    },
    50201: {
      16430({allies, rank, add}) {
        const bonus = yatSenDamage[rank];
        add(allies.length >= 2 ? allies : [], `东煌至少 2 艘时，东煌伤害 +${bonus}%`,
          `With 2+ Dragon Empery ships, they deal ${bonus}% more damage`,
          `東煌2隻以上で東煌艦の与ダメージ +${bonus}%`, {damage:bonus});
      }
    },
    90202: {
      16880({fleet, rank, add}) {
        const interval = marseillaiseInterval[rank], bonus = 3.5 + rank * .5;
        add(fleet.filter(french), `自身在场时，自由鸢尾、维希教廷炮击、雷击、航空、装填 +${bonus}%，每 ${interval} 秒回复 1% 耐久`,
          `While afloat, Iris Libre and Vichya ships gain ${bonus}% FP, TRP, AVI and RLD and heal 1% HP every ${interval}s`,
          `自身健在時、アイリス・ヴィシア艦の火力・雷装・航空・装填 +${bonus}%、${interval}秒ごとに耐久1%回復`,
          {fp:bonus,trp:bonus,avi:bonus,rld:bonus});
      }
    }
  };

  function roster(list) {
    const fleet = [];
    for (let pos=0; pos<6; pos++) {
      const slot = list[pos];
      if (!slot?.id || !slot.group) continue;
      const source = typeof byId !== 'undefined' && byId?.get
        ? byId.get(slot.id) : slot;
      const hull = cat.ships[slot.group];
      if (!source || source.group !== slot.group || source.npc || source.activity_npc || !hull) continue;
      if (fleet.some(m => m.group === slot.group || m.id === slot.id)) continue;
      const type = cat.templates?.[source.template_id]?.type ||
        (source.modernized && hull.retro_type) || hull.type;
      fleet.push({pos, id:slot.id, group:slot.group, nation:hull.nation, type, skills:source.skills});
    }
    return fleet;
  }

  function evaluate(list) {
    const effects = [];
    if (!Array.isArray(list) || typeof cat === 'undefined' || !cat?.ships ||
        !list.some(s => rules[s?.group])) return {score:0, effects};
    const fleet = roster(list);
    let points = 0;
    for (const member of fleet) {
      const skills = rules[member.group];
      if (!skills || !Array.isArray(member.skills)) continue;
      const allies = fleet.filter(m => m.nation === member.nation);
      // One contribution per ordered pair, even if several effects apply.
      const coverage = [0,0,0,0,0,0];
      for (const skill of member.skills) {
        if (!skill) continue;
        const apply = skills[skill.id], level = skill.level;
        if (!apply || !Number.isInteger(level) || level < 1 || level > 10) continue;
        const rank = level - 1;
        function add(recipients, cn, en, jp, attrs=null) {
          const targets = recipients.map(m => m.pos);
          const label=words(cn,en,jp);
          effects.push({provider:member.pos, targets, active:targets.length > 0, skill:skill.id, level, attrs,
            label, text:`Lv.${level} · ${label}`});
          for (const pos of targets) {
            if (pos !== member.pos) coverage[pos] = Math.max(coverage[pos], 1 + rank / 9);
          }
        }
        apply({member, pos:member.pos, fleet, allies, level, rank, pct:fiveToFifteen[rank], add});
      }
      for (const value of coverage) points += value;
    }
    return {score:Math.min(10, Math.round(points * 10) / 10), effects};
  }

  function summary(list) {
    const {score, effects} = evaluate(list);
    if (!effects.length) return '';
    const active = effects.filter(e => e.active).length;
    const label = words('阵营技能', 'Faction effects', '陣営スキル');
    const rating = words('配队分', 'Team fit', '編成点');
    const name = pos => esc(shipName(list[pos]));
    const lines = effects.map(e => {
      const recipients = e.active ? e.targets.map(name).join(' · ')
        : words('条件未满足或无目标', 'Condition unmet or no target', '条件未達または対象なし');
      return `<p data-active="${e.active}"><b>${name(e.provider)}</b> ${esc(e.text)} <span>→ ${recipients}</span></p>`;
    }).join('');
    return `<details class="fac-summary"><summary>${label} ${active}/${effects.length} · ${rating} +${score}/10</summary>${lines}<small>${words(
      '仅统计已核实的同队效果。自身不加分，同一提供者对同一队友只计一次。未计入 DPS。',
      'Verified fleet effects only. Self excluded from scoring. Each teammate counts once per provider. Excluded from DPS.',
      '確認済みの同隊効果のみ。自己効果は加点せず、提供艦ごとに味方1隻につき1回集計。DPSには未反映。'
    )}</small></details>`;
  }

  root.HarborFactions = {evaluate, summary};
})(window);
