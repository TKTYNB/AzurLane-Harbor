/* Catalog-only surface DPS search. No dock edits, reservations or plan writes.
 * Reuse Combat's target, fleet auras, aircraft cycle and per-shot rounding. */
(function(root){
  'use strict';
  const guns=new Set([1,2,3,4,11]);
  const planes=new Set([7,8,9,12]);
  const passive=new Set([6,10,18,21]);
  const effects=new Map([580,600,620,680,1260].map((id,i)=>[id,1<<i]));
  const finite=Number.isFinite;
  const six=fn=>Array.from({length:6},(_,i)=>fn(i));
  const blank={id:0,level:null,status:'empty',stats:six(()=>0),limit:0,effect:0};
  const ids=s=>six(i=>+(i===5?s?.sp:s?.gear?.[i])||0);
  const equip=(s,items)=>({...s,gear:items.slice(0,5).map(x=>x.id),sp:items[5].id});

  // A known augment roll belongs to its allocated model. Never move it onto
  // another augment or assume a perfect roll for a hypothetical copy.
  function full(d,sp,instance){
    if(!d)return null;
    const level=d.max_level;
    if(!Number.isInteger(level)||level<0)return null;
    const model=(sp?combatData.augments:combatData.equipment)?.[d.id]?.[level];
    const stats=sp?model?.[0]:model?.stats;
    if(!Array.isArray(stats)||stats.length!==6||!stats.every(finite))return null;
    return {id:d.id,level,stats,instance,status:'theory',model,
      limit:sp?0:d.equip_limit||0,effect:sp?0:effects.get(d.id)||0};
  }

  function usable(d,item,hull,j){
    if(!item)return false;
    if(j===5)return true;
    const air=planes.has(d.type);
    // A missing aircraft breaks the shared airstrike timer. A BBV seaplane
    // or a missile is not a supported conventional attack.
    if(air!==!!hull.planeSlots?.includes(j))return false;
    if(passive.has(d.type))return true;
    if(!air&&!guns.has(d.type)&&d.type!==5)return false;
    const {reload,shots}=item.model;
    return finite(reload)&&reload>0&&Array.isArray(shots)&&shots.length>0&&
      shots.every(row=>Array.isArray(row)&&row.length===7&&row.every(finite)&&
        row[0]>0&&row[1]>0&&row[2]>0&&row[3]>=0&&row.slice(4).every(n=>n>=0));
  }

  function candidates(s,hull,original){
    // Ask Engine about the empty layout. The two equipment slots can trade
    // limits during the search, so the starting plan must not block a choice.
    const empty=equip(s,six(()=>blank));
    return six(j=>{
      const first=original[j],items=[];
      const defs=Engine.allowed(empty,j).sort((a,b)=>b.rarity-a.rarity||b.tech-a.tech||a.id-b.id);
      for(const d of defs){
        const item=first.id===d.id?first:full(d,j===5);
        if(usable(d,item,hull,j))items.push(item);
      }
      return items;
    });
  }

  function conflict(items){
    const limits=new Set();
    for(const item of items){
      if(!item.limit)continue;
      if(limits.has(item.limit))return true;
      limits.add(item.limit);
    }
    return false;
  }

  // Compare both auxiliary slots together. Equal modeled effects with no
  // lower stats always have at least as much expected conventional damage.
  function auxiliaryPairs(pool,items){
    const used=items.slice(0,3).map(v=>v.limit).filter(Boolean);
    const available=j=>pool[j].filter(v=>!used.includes(v.limit)).concat(blank);
    const left=available(3),right=available(4);
    const groups=new Map();
    const dominates=(a,b)=>a.every((x,k)=>x>=b[k]);
    for(const a of left)for(const b of right){
      if(a.limit&&a.limit===b.limit)continue;
      const key=a.effect|b.effect;
      const front=groups.get(key)||[];
      const stats=a.stats.map((v,k)=>v+b.stats[k]);
      if(front.some(p=>dominates(p.stats,stats)))continue;
      const kept=front.filter(p=>!dominates(stats,p.stats));
      kept.push({a,b,stats});
      groups.set(key,kept);
    }
    return [...groups.values()].flat();
  }

  function search(s,i,original,base,evaluate,options){
    const hull=combatData.ships[byId.get(s.id).template_id];
    const pool=candidates(s,hull,original);
    const armor=({light:0,medium:1,heavy:2})[options.armor]??1;
    const cache=new Map();
    const validOriginal=finite(base.dps)&&!base.incomplete&&
      base.weapons.every(w=>finite(w.dps))&&original.every((v,j)=>!v.id||pool[j].includes(v));
    let best=validOriginal?original:null,score=base.dps??-Infinity;
    const count=items=>items.filter(item=>item.id).length;
    function test(items){
      if(conflict(items))return -Infinity;
      const slot=equip(s,items),key=slot.gear.join(',')+','+slot.sp;
      if(cache.has(key))return cache.get(key);
      const row=evaluate(slot,i,items);
      const valid=finite(row.dps)&&!row.incomplete&&row.weapons.every(w=>finite(w.dps));
      const value=valid?row.dps:-Infinity;
      cache.set(key,value);
      if(valid&&(value>score||value===score&&(!best||count(items)>count(best)))){
        best=items.slice();
        score=value;
      }
      return value;
    }

    // Each trial includes a complete set of planes, even from an empty plan.
    // For timed battles, also try a fast start to cross launch-count thresholds.
    function seed(fast){
      const items=six(()=>blank);
      for(const j of [0,1,2,5]){
        let rank=-Infinity;
        for(const item of pool[j]){
          const {reload,shots}=item.model;
          let value=0;
          if(shots){
            const payload=shots.reduce((n,p)=>n+p[0]*p[1]*p[2]*p[4+armor],0);
            value=fast?-reload:payload/reload;
          }
          if(value<=rank||item.limit&&items.some(x=>x.limit===item.limit))continue;
          rank=value;
          items[j]=item;
        }
      }
      return items;
    }

    let previousLimits,pairs;
    function sweep(items){
      let current=test(items);
      for(let pass=0;pass<3;pass++){
        const start=current;
        for(const j of [0,1,2,5]){
          let chosen=items[j];
          for(const item of pool[j]){
            items[j]=item;
            const value=test(items);
            if(value>current){current=value;chosen=item}
          }
          items[j]=chosen;
        }
        const limits=items.slice(0,3).map(x=>x.limit).join(',');
        if(limits!==previousLimits){
          pairs=auxiliaryPairs(pool,items);
          previousLimits=limits;
        }
        let a=items[3],b=items[4];
        for(const pair of pairs){
          items[3]=pair.a;
          items[4]=pair.b;
          const value=test(items);
          if(value>current){current=value;a=pair.a;b=pair.b}
        }
        items[3]=a;
        items[4]=b;
        if(current<=start)break;
      }
    }
    sweep(seed(false));
    if(options.duration>0)sweep(seed(true));
    if(validOriginal)sweep(original.slice());
    return {items:best,trials:cache.size};
  }

  function start(slots,options={}){
    options={...options};
    const source=Array.isArray(slots)?structuredClone(slots.slice(0,6)):[];
    const actual=Combat.estimate(source,options);
    const ready=actual.reason!=='data';
    const evaluate=ready&&Combat.evaluator(source,options);
    const offset=options.offset||0;
    let copies=[];
    if(ready){
      copies=Array.isArray(options.groupSlots)
        ? Engine.allocateMany(options.groupSlots).slice(offset,offset+6)
        : Engine.allocate(source);
    }
    function state(s,i){
      if(!s)return 'empty';
      if(!ready)return 'data';
      const src=byId.get(s.id);
      if(!src||src.group!==s.group||src.npc||src.activity_npc)return 'ship';
      if(!actual.ships[i]?.stats)return 'data';
      const single=six(j=>i===j?s:null);
      if(!Engine.valid(single)||source.some((v,j)=>j!==i&&v?.group===s.group))return 'invalid';
      return 'pending';
    }
    const status=source.map(state);
    const fullItems=source.map((s,i)=>ids(s).map((id,j)=>{
      if(!id||status[i]!=='pending')return blank;
      const sp=j===5,d=(sp?cat.spweapons:cat.equips)[id];
      return full(d,sp,sp?copies[i]?.[j]?.instance:null)||{...blank,status:'missing'};
    }));
    const original=Combat.total(source.map((s,i)=>{
      if(status[i]==='pending')return evaluate(s,i,fullItems[i]);
      if(status[i]==='invalid'||status[i]==='ship'){
        return {reason:status[i],dps:null,level:null,stats:null,weapons:[]};
      }
      return actual.ships[i];
    }));
    const originalLevels=fullItems.map(row=>row.map(v=>v.level));
    const outcome=original.ships.slice();
    const job={
      actual,original,optimized:Combat.total(outcome.slice()),slots:source.slice(),
      originalLevels,levels:originalLevels.map(row=>row.slice()),status,
      actualLevels:source.map((s,i)=>ids(s).map((id,j)=>{
        const item=copies[i]?.[j];
        return id&&item&&!['missing','empty'].includes(item.status)?item.level:null;
      })),
      trials:source.map(()=>0),
      step(i){
        if(status[i]!=='pending')return job;
        const s=source[i];
        const {items,trials}=search(s,i,fullItems[i],original.ships[i],evaluate,options);
        job.trials[i]=trials;
        if(!items){status[i]='unsupported';return job}
        const selected=equip(s,items);
        const result=evaluate(selected,i,items);
        if(!finite(result.dps)){status[i]='unsupported';return job}
        job.slots[i]=selected;
        job.levels[i]=items.map(v=>v.level);
        outcome[i]=result;
        job.optimized=Combat.total(outcome.slice());
        status[i]='done';
        return job;
      }
    };
    return job;
  }
  function optimize(slots,options){
    const job=start(slots,options);
    job.slots.forEach((_,i)=>job.step(i));
    return job;
  }
  root.Theory={start,optimize};
})(window);
